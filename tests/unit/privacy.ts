import { strict as assert } from "node:assert";
import test from "node:test";

// An in-memory database with every migration applied. No providers are configured.
process.env.COLAMINAR_TEST = "1";
process.env.COLAMINAR_MODE = "local";

import type { DB } from "@/db";
import { and, eq } from "drizzle-orm";
import {
  answers,
  events,
  links,
  memories,
  messages,
  participants,
  profiles,
  rooms,
  utterances,
} from "@/db/schema";
import type { Memory, Profile } from "@/lib/contracts";
import { PRIVACY_VERSION, retention } from "@/lib/config/limits";
import { clientIp, hashIp } from "@/lib/rate-limit";
import { eraseAccount, exportAccount, updateAccount } from "@/modules/account";
import { runRetention } from "@/modules/retention";
import { createRoom, joinRoom } from "@/modules/session-engine/rooms";
import { database } from "@/db";

let db: DB;
test.before(async () => {
  db = await database();
});

async function student(name: string, guest = true): Promise<Profile> {
  const [row] = await db.insert(profiles).values({ name, guest }).returning();
  return { id: row.id, name, guest, university: "", consent: false };
}
async function room(host: Profile, ...members: Profile[]) {
  const form = new FormData();
  form.set("topic", "Vectors");
  const { code } = await createRoom(db, host, form);
  for (const member of members) await joinRoom(db, code, member);
  const [row] = await db.select().from(rooms).where(eq(rooms.code, code));
  return row;
}
function memory(...people: Profile[]): Memory {
  return {
    schema_version: "v1",
    subject: "Vectors",
    subject_tags: [],
    session_title: "Vectors",
    concepts_covered: [],
    qa_pairs: [],
    peer_explanations: [],
    participant_profiles: people.map((p) => ({
      user_id: p.id,
      strengths: ["Explains " + p.name + "'s idea"],
      weaknesses: [],
      recommended_next_topics: [],
    })),
  } as unknown as Memory;
}
async function complete(study: typeof rooms.$inferSelect, people: Profile[]) {
  const summary = memory(...people);
  await db
    .update(rooms)
    .set({ phase: "COMPLETED", ended: new Date() })
    .where(eq(rooms.id, study.id));
  const [saved] = await db
    .insert(memories)
    .values({ room: study.id, summary })
    .returning();
  await db.insert(links).values(
    summary.participant_profiles.map((personal) => ({
      user: personal.user_id,
      memory: saved.id,
      personal,
    })),
  );
  return saved;
}
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);

test("guests can erase their own data", async () => {
  const guest = await student("Guest");
  const study = await room(guest);
  await db
    .insert(messages)
    .values({ room: study.id, author: guest.id, kind: "human", text: "hi" });
  await eraseAccount(db, guest);
  assert.equal(await db.$count(profiles, eq(profiles.id, guest.id)), 0);
  assert.equal(await db.$count(messages, eq(messages.author, guest.id)), 0);
  // The guest studied alone, so the room goes with them.
  assert.equal(await db.$count(rooms, eq(rooms.id, study.id)), 0);
});

test("erasing a host keeps the other students' room and Memories", async () => {
  const host = await student("Hostina", false),
    peer = await student("Peer");
  const study = await room(host, peer);
  const saved = await complete(study, [host, peer]);
  await eraseAccount(db, host);
  const [kept] = await db.select().from(rooms).where(eq(rooms.id, study.id));
  assert.equal(kept.host, peer.id);
  const [left] = await db
    .select()
    .from(memories)
    .where(eq(memories.id, saved.id));
  assert.deepEqual(
    left.summary.participant_profiles.map((p) => p.user_id),
    [peer.id],
  );
  assert.ok(!JSON.stringify(left.summary).includes("Hostina"));
  assert.equal(
    await db.$count(
      links,
      and(eq(links.memory, saved.id), eq(links.user, peer.id)),
    ),
    1,
  );
});

test("erased students leave no id in a room's removed list", async () => {
  const host = await student("Host"),
    gone = await student("Gone");
  const study = await room(host);
  await db
    .update(rooms)
    .set({ removed: [gone.id] })
    .where(eq(rooms.id, study.id));
  await eraseAccount(db, gone);
  const [row] = await db.select().from(rooms).where(eq(rooms.id, study.id));
  assert.deepEqual(row.removed, []);
});

test("the export holds the student's own data and no one else's answers", async () => {
  const me = await student("Exporter"),
    other = await student("Other");
  const study = await room(me, other);
  await db.insert(answers).values([
    { room: study.id, user: me.id, idx: 0, answer: "mine" },
    { room: study.id, user: other.id, idx: 0, answer: "theirs" },
  ]);
  await db.insert(messages).values([
    { room: study.id, author: me.id, kind: "human", text: "my message" },
    { room: study.id, author: other.id, kind: "human", text: "their message" },
  ]);
  await complete(study, [me, other]);
  const data = await exportAccount(db, me);
  const text = JSON.stringify(data);
  assert.equal(data.profile.id, me.id);
  assert.deepEqual(
    data.submissions.map((s) => s.answer),
    ["mine"],
  );
  assert.deepEqual(
    data.messages.map((m) => m.text),
    ["my message"],
  );
  assert.equal(data.rooms[0].code, study.code);
  assert.equal(data.memories.length, 1);
  assert.deepEqual(
    data.memories[0].summary.participant_profiles.map((p) => p.user_id),
    [me.id],
  );
  assert.ok(!text.includes("theirs"));
  assert.ok(!text.includes("their message"));
  assert.ok(!text.includes(other.id));
});

test("consent changes record when and which text", async () => {
  const me = await student("Consenting", false);
  await updateAccount(db, me, { name: me.name, university: "", consent: true });
  const [row] = await db.select().from(profiles).where(eq(profiles.id, me.id));
  assert.equal(row.consent, true);
  assert.equal(row.consentVersion, PRIVACY_VERSION);
  assert.ok(row.consentAt);
  const first = row.consentAt!.getTime();
  // Saving other settings keeps the original timestamp.
  await updateAccount(db, me, {
    name: "Renamed",
    university: "",
    consent: true,
  });
  const [same] = await db.select().from(profiles).where(eq(profiles.id, me.id));
  assert.equal(same.consentAt!.getTime(), first);
});

test("stored rate-limit keys never contain the raw address", () => {
  const req = new Request("http://localhost", {
    headers: { "x-forwarded-for": "203.0.113.7, 10.0.0.1" },
  });
  const key = clientIp(req);
  assert.equal(key, hashIp("203.0.113.7"));
  assert.ok(!key.includes("203.0.113"));
  assert.notEqual(hashIp("203.0.113.7"), hashIp("203.0.113.8"));
});

test("the retention job deletes data past each period", async () => {
  const now = new Date();
  // An idle guest goes, an active one stays.
  const idle = await student("Idle");
  const active = await student("Active");
  await db
    .update(profiles)
    .set({ created: daysAgo(40) })
    .where(eq(profiles.id, idle.id));
  await db
    .update(profiles)
    .set({ created: daysAgo(40) })
    .where(eq(profiles.id, active.id));
  const activeRoom = await room(active);

  // An unfinished room with no recent activity goes.
  const host = await student("Owner", false);
  const stale = await room(host);
  await db
    .update(rooms)
    .set({ created: daysAgo(40), changed: daysAgo(40) })
    .where(eq(rooms.id, stale.id));
  await db
    .update(participants)
    .set({ seen: daysAgo(40) })
    .where(eq(participants.room, stale.id));

  // An old transcript line and old events in a room that is not training-eligible go.
  const live = await room(host);
  await db.insert(utterances).values({
    room: live.id,
    user: host.id,
    idx: 0,
    text: "old line",
    started: daysAgo(2),
    ended: daysAgo(2),
    level: 0.5,
  });
  await db.insert(events).values({
    room: live.id,
    author: host.id,
    type: "human",
    phase: "LOBBY",
    idx: 0,
    payload: {},
    created: daysAgo(100),
  });

  // Old events in a training-eligible room stay.
  const fan = await student("Fan", false);
  await db
    .update(profiles)
    .set({ consent: true })
    .where(eq(profiles.id, fan.id));
  const eligible = await room({ ...fan, consent: true });
  await complete(eligible, [fan]);
  await db.insert(events).values({
    room: eligible.id,
    author: fan.id,
    type: "human",
    phase: "LOBBY",
    idx: 0,
    payload: {},
    created: daysAgo(100),
  });

  const report = await runRetention(db, now);
  assert.equal(await db.$count(profiles, eq(profiles.id, idle.id)), 0);
  assert.equal(await db.$count(profiles, eq(profiles.id, active.id)), 1);
  assert.equal(await db.$count(rooms, eq(rooms.id, activeRoom.id)), 1);
  assert.equal(await db.$count(rooms, eq(rooms.id, stale.id)), 0);
  assert.equal(await db.$count(rooms, eq(rooms.id, live.id)), 1);
  assert.equal(await db.$count(utterances, eq(utterances.room, live.id)), 0);
  assert.equal(
    await db.$count(
      events,
      and(eq(events.room, live.id), eq(events.type, "human")),
    ),
    0,
  );
  assert.equal(
    await db.$count(
      events,
      and(eq(events.room, eligible.id), eq(events.type, "human")),
    ),
    1,
  );
  assert.ok(report.guests >= 1 && report.rooms >= 1);
  assert.equal(report.guestFailures, 0);
  assert.ok(retention.guestInactiveMs > 0);
});
