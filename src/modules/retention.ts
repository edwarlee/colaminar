import {
  and,
  eq,
  exists,
  gte,
  inArray,
  lt,
  ne,
  not,
  notExists,
  sql,
} from "drizzle-orm";
import type { DB } from "@/db";
import {
  events,
  participants,
  profiles,
  rateLimits,
  rooms,
  utterances,
} from "@/db/schema";
import { retention } from "@/lib/config/limits";
import { cloud } from "@/lib/config/server";
import { eraseAccount } from "./account";
import { admin } from "./identity";

export type RetentionReport = {
  utterances: number;
  rooms: number;
  events: number;
  guests: number;
  guestFailures: number;
  rateLimits: number;
};

// Deletes personal data past the periods in limits.ts. Safe to run more than once a day.
export async function runRetention(
  db: DB,
  now = new Date(),
): Promise<RetentionReport> {
  const before = (ms: number) => new Date(now.getTime() - ms);

  // Raw transcripts normally go when the Memory is created. Rooms that stall keep none for long.
  const lines = await db
    .delete(utterances)
    .where(lt(utterances.ended, before(retention.utteranceMs)))
    .returning({ id: utterances.id });

  // Rooms that never completed, with no activity from anyone since the cutoff.
  const stale = before(retention.unfinishedRoomMs);
  const recentMember = db
    .select({ one: sql`1` })
    .from(participants)
    .where(and(eq(participants.room, rooms.id), gte(participants.seen, stale)));
  const abandoned = await db
    .delete(rooms)
    .where(
      and(
        ne(rooms.phase, "COMPLETED"),
        lt(rooms.created, stale),
        lt(rooms.changed, stale),
        notExists(recentMember),
      ),
    )
    .returning({ id: rooms.id, pdf: rooms.pdf });
  const files = abandoned.flatMap((r) => (r.pdf ? [r.pdf] : []));
  if (cloud && files.length) {
    const { error } = await admin().storage.from("study-pdfs").remove(files);
    if (error) console.warn("Could not remove legacy documents in retention");
  }

  // Action logs stay only while the room can still feed the consented training export.
  const withholding = db
    .select({ one: sql`1` })
    .from(participants)
    .innerJoin(profiles, eq(profiles.id, participants.user))
    .where(and(eq(participants.room, rooms.id), not(profiles.consent)));
  const eligible = db
    .select({ id: rooms.id })
    .from(rooms)
    .where(
      and(
        eq(rooms.phase, "COMPLETED"),
        eq(rooms.excluded, false),
        exists(
          db
            .select({ one: sql`1` })
            .from(participants)
            .where(eq(participants.room, rooms.id)),
        ),
        notExists(withholding),
      ),
    );
  const logs = await db
    .delete(events)
    .where(
      and(
        lt(events.created, before(retention.eventMs)),
        not(inArray(events.room, eligible)),
      ),
    )
    .returning({ id: events.id });

  // Guests who have not been seen in any room since the cutoff, and joined before it.
  const idle = before(retention.guestInactiveMs);
  const guests = await db
    .select()
    .from(profiles)
    .where(
      and(
        eq(profiles.guest, true),
        lt(profiles.created, idle),
        notExists(
          db
            .select({ one: sql`1` })
            .from(participants)
            .where(
              and(
                eq(participants.user, profiles.id),
                gte(participants.seen, idle),
              ),
            ),
        ),
      ),
    )
    .limit(retention.guestBatch);
  let erased = 0,
    failed = 0;
  for (const { id, name, guest, university, consent } of guests) {
    try {
      // The same path as self-service erasure, so the Supabase user goes too.
      await eraseAccount(db, { id, name, guest, university, consent });
      erased++;
    } catch {
      failed++;
    }
  }

  const counters = await db
    .delete(rateLimits)
    .where(lt(rateLimits.reset, now))
    .returning({ key: rateLimits.key });

  return {
    utterances: lines.length,
    rooms: abandoned.length,
    events: logs.length,
    guests: erased,
    guestFailures: failed,
    rateLimits: counters.length,
  };
}
