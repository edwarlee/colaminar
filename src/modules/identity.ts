import { createClient } from "@supabase/supabase-js";
import {
  randomBytes,
  createHash,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { cookies } from "next/headers";
import { eq, and, gt } from "drizzle-orm";
import { z } from "zod";
import { Problem, type Profile, nameSchema } from "@/lib/contracts";
import { cloud } from "@/lib/config/server";
import type { DB } from "@/db";
import { profiles, sessions } from "@/db/schema";
export function admin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

const sessionLifetimeSeconds = 30 * 24 * 60 * 60;
const cookie = "colaminar_local";
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");

// Do not return local account columns when projecting a database row.
function profile({ id, name, guest, university, consent }: Profile) {
  return { id, name, guest, university, consent };
}
export async function identity(db: DB, req: Request): Promise<Profile | null> {
  return cloud ? supabaseIdentity(db, req) : localIdentity(db);
}

async function supabaseIdentity(db: DB, req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) return null;
  const {
    data: { user },
    error,
  } = await admin().auth.getUser(token);
  if (error || !user) throw new Problem("Please sign in again.", 401);
  const guest = !!user.is_anonymous;
  const [current] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.id, user.id));
  if (current && current.guest === guest) return profile(current);
  const name =
    nameSchema.safeParse(
      user.user_metadata.display_name ?? user.user_metadata.full_name,
    ).data ?? "Student";
  const [row] = await db
    .insert(profiles)
    .values({ id: user.id, name, guest })
    .onConflictDoUpdate({ target: profiles.id, set: { guest } })
    .returning();
  return profile(row);
}

async function localIdentity(db: DB) {
  const token = (await cookies()).get(cookie)?.value;
  if (!token) return null;
  const [row] = await db
    .select({ profile: profiles })
    .from(profiles)
    .innerJoin(sessions, eq(profiles.id, sessions.user))
    .where(
      and(
        eq(sessions.hash, digest(token)),
        gt(
          sessions.created,
          new Date(Date.now() - sessionLifetimeSeconds * 1000),
        ),
      ),
    );
  return row ? profile(row.profile) : null;
}
export async function localAuth(db: DB, me: Profile | null, body: unknown) {
  if (cloud) throw new Problem("Use Supabase sign-in.", 403);
  const { action, email, password, name } = z
    .object({
      action: z.enum(["signin", "signup", "guest", "logout"]),
      email: z.string().optional(),
      password: z.string().optional(),
      name: nameSchema.optional(),
    })
    .parse(body);
  const jar = await cookies(),
    old = jar.get(cookie)?.value;
  if (action === "logout") {
    if (old) await db.delete(sessions).where(eq(sessions.hash, digest(old)));
    jar.delete(cookie);
    return {};
  }
  let id: string;
  if (action === "guest") {
    if (me) return me;
    const [created] = await db
      .insert(profiles)
      .values({ name: nameSchema.parse(name) })
      .returning();
    id = created.id;
  } else {
    const address = z.email().max(254).parse(email?.trim().toLowerCase()),
      pass = z.string().min(8).max(256).parse(password);
    const [row] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, address));
    if (action === "signin") {
      const [salt, value] = row?.password?.split(":") ?? [];
      if (
        !value ||
        !timingSafeEqual(scryptSync(pass, salt, 64), Buffer.from(value, "hex"))
      )
        throw new Problem("Check your email and password.");
      id = row.id;
    } else {
      if (row)
        throw new Problem(
          "This address already has an account. Sign in instead.",
        );
      const salt = randomBytes(16).toString("hex");
      const data = {
        email: address,
        password: salt + ":" + scryptSync(pass, salt, 64).toString("hex"),
        guest: false,
      };
      // Keep the guest UUID so existing submissions and Memory links still belong to them.
      if (me?.guest) {
        id = me.id;
        await db.update(profiles).set(data).where(eq(profiles.id, id));
      } else {
        const [created] = await db
          .insert(profiles)
          .values({ ...data, name: name ?? "Student" })
          .returning();
        id = created.id;
      }
    }
  }
  const token = randomBytes(32).toString("hex");
  await db.insert(sessions).values({ user: id, hash: digest(token) });
  if (old) await db.delete(sessions).where(eq(sessions.hash, digest(old)));
  jar.set(cookie, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: sessionLifetimeSeconds,
  });
  return { id };
}
