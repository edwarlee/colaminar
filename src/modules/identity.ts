import { createClient } from "@supabase/supabase-js";
import {
  randomBytes,
  createHash,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { eq, and, gt, lt } from "drizzle-orm";
import { z } from "zod";
import { Problem, type Profile, nameSchema } from "@/lib/contracts";
import { cloud } from "@/lib/config/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import type { DB } from "@/db";
import { profiles, sessions } from "@/db/schema";

const scryptAsync = promisify(scryptCallback) as (
  password: string,
  salt: string,
  keylen: number,
) => Promise<Buffer>;
const dummySalt = "00000000000000000000000000000000";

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

function isHttps(req?: Request) {
  if (!req) return false;
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (proto) return proto === "https";
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return false;
  }
}

// Do not return local account columns when projecting a database row.
function profile({ id, name, guest, university, consent }: Profile) {
  return { id, name, guest, university, consent };
}
export async function identity(db: DB, req: Request): Promise<Profile | null> {
  return cloud ? supabaseIdentity(db, req) : localIdentity(db);
}

async function supabaseIdentity(db: DB, req: Request) {
  const authHeader = req.headers.get("authorization");
  const token = authHeader?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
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
      user.user_metadata?.display_name ?? user.user_metadata?.full_name,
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

function isUniqueError(error: unknown) {
  const code =
    (error as { code?: string; cause?: { code?: string } })?.code ??
    (error as { cause?: { code?: string } })?.cause?.code;
  return code === "23505";
}

export async function localAuth(
  db: DB,
  me: Profile | null,
  body: unknown,
  req?: Request,
) {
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
    if (action === "signin" && req)
      rateLimit("signin:" + clientIp(req) + ":" + address, 15, 5 * 60_000);
    const [row] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, address));
    if (action === "signin") {
      const [salt, value] = row?.password?.split(":") ?? [];
      const derived = await scryptAsync(pass, salt || dummySalt, 64);
      const expected = value ? Buffer.from(value, "hex") : null;
      if (
        !row ||
        !salt ||
        !expected ||
        expected.length !== derived.length ||
        !timingSafeEqual(derived, expected)
      )
        throw new Problem("Check your email and password.");
      id = row.id;
    } else {
      if (row)
        throw new Problem(
          "This address already has an account. Sign in instead.",
        );
      const salt = randomBytes(16).toString("hex");
      const hash = (await scryptAsync(pass, salt, 64)).toString("hex");
      const data = {
        email: address,
        password: salt + ":" + hash,
        guest: false,
      };
      try {
        // Keep the guest UUID so existing submissions and Memory links still belong to them.
        if (me?.guest) {
          id = me.id;
          await db
            .update(profiles)
            .set(name ? { ...data, name } : data)
            .where(eq(profiles.id, id));
        } else {
          const [created] = await db
            .insert(profiles)
            .values({ ...data, name: name ?? "Student" })
            .returning();
          id = created.id;
        }
      } catch (error) {
        if (isUniqueError(error))
          throw new Problem(
            "This address already has an account. Sign in instead.",
          );
        throw error;
      }
    }
  }
  const token = randomBytes(32).toString("hex");
  await db.insert(sessions).values({ user: id, hash: digest(token) });
  if (old) await db.delete(sessions).where(eq(sessions.hash, digest(old)));
  await db
    .delete(sessions)
    .where(
      lt(
        sessions.created,
        new Date(Date.now() - sessionLifetimeSeconds * 1000),
      ),
    );
  jar.set(cookie, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps(req),
    path: "/",
    maxAge: sessionLifetimeSeconds,
  });
  return { id };
}
