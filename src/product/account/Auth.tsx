"use client";
import { useState, useEffect } from "react";
import { Mail, CircleCheck, TriangleAlert, Info } from "lucide-react";
import Link from "next/link";
import { Button, Field, Segmented } from "@/design/components";
import { textLimits } from "@/lib/config/limits";
import { Page, useApp } from "../shell";
import { useI18n } from "../i18n";
import { api, supabase, logout } from "../client";
import { OpenBook } from "./StudyInvitation";
import { AgeConfirm } from "../legal";

type PendingEmail = {
  email: string;
  type: "signup" | "email_change";
  emailRedirectTo: string;
};

function Inbox({
  pending,
  onChange,
}: {
  pending: PendingEmail;
  onChange: () => void;
}) {
  const { m } = useI18n();
  const { busy, run } = useApp();
  const [sentAt, setSentAt] = useState(() => Date.now());
  const [seconds, setSeconds] = useState(60);
  const [resent, setResent] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const remaining = Math.max(
        0,
        Math.ceil((sentAt + 60000 - Date.now()) / 1000),
      );
      setSeconds(remaining);
      if (!remaining) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [sentAt]);

  async function resend() {
    const { email, type, emailRedirectTo } = pending;
    const { error } = await supabase().auth.resend({
      type,
      email,
      options: { emailRedirectTo },
    });
    if (error) throw error;
    setSeconds(60);
    setSentAt(Date.now());
    setResent(true);
  }

  return (
    <Page className="auth-status" title={m.auth.inbox}>
      <div className="group email-status" role="status">
        <Mail aria-hidden size={32} strokeWidth={1.6} />
        <p>{m.auth.sentTo}</p>
        <strong dir="ltr">{pending.email}</strong>
        <p>
          {pending.type === "signup"
            ? m.auth.signupInstructions
            : m.auth.guestInstructions}
        </p>
        {resent && <p>{m.auth.sentAgain}</p>}
      </div>
      <div className="group">
        <Button disabled={busy || seconds > 0} onClick={() => run(resend)}>
          {seconds ? m.auth.resendIn(seconds) : m.auth.resend}
        </Button>
        <Button variant="ghost" disabled={busy} onClick={onChange}>
          {m.auth.changeEmail}
        </Button>
      </div>
    </Page>
  );
}

export function Auth() {
  const { config, me, busy, run } = useApp();
  const { m } = useI18n();
  const [mode, setMode] = useState<"Sign in" | "Sign up">(
    me?.guest ? "Sign up" : "Sign in",
  );
  const [pending, setPending] = useState<PendingEmail>();
  const params = new URLSearchParams(location.search);
  const failed = params.has("error") || location.hash.includes("error=");
  const finishing = config.cloud && params.get("finish") === "1";
  const confirmed = finishing && !failed && me && !me.guest;
  const needsPassword = confirmed && !params.has("signup");
  const signup = mode === "Sign up";
  const claim = signup && me?.guest;
  function memoryParam() {
    const id = params.get("memory");
    return id && /^[a-f0-9-]{36}$/i.test(id) ? id : null;
  }
  function destination() {
    const id = memoryParam();
    return id ? "/memory/" + id : "/memory";
  }
  const origin = () => process.env.NEXT_PUBLIC_APP_URL || location.origin;
  async function signInWithGoogle() {
    const options = {
      provider: "google" as const,
      options: { redirectTo: origin() + destination() },
    };
    const { error } = claim
      ? await supabase().auth.linkIdentity(options)
      : await supabase().auth.signInWithOAuth(options);
    if (error) throw error;
  }

  async function submitEmail(form: FormData) {
    const email = String(form.get("email")).trim(),
      password = String(form.get("password")),
      name = form.get("name") ?? undefined;
    if (!config.cloud)
      await api("auth", {
        email,
        password,
        name,
        action: signup ? "signup" : "signin",
      });
    else {
      const auth = supabase().auth;
      const redirect = new URL("/auth?finish=1", origin());
      if (!claim) redirect.searchParams.set("signup", "1");
      const id = memoryParam();
      if (id) redirect.searchParams.set("memory", id);
      const emailRedirectTo = redirect.href;
      if (needsPassword) {
        const { error } = await auth.updateUser({ password });
        if (error) throw error;
      } else if (claim) {
        // A guest must verify the address before setting a password on the same identity.
        const { error } = await auth.updateUser({ email }, { emailRedirectTo });
        if (error) throw error;
        setPending({ email, type: "email_change", emailRedirectTo });
        return;
      } else {
        const result = signup
          ? await auth.signUp({
              email,
              password,
              options: {
                data: { display_name: name },
                emailRedirectTo,
              },
            })
          : await auth.signInWithPassword({ email, password });
        if (result.error) throw result.error;
        if (!result.data.session) {
          setPending({ email, type: "signup", emailRedirectTo });
          return;
        }
      }
    }
    location.assign(destination());
  }

  if (pending)
    return <Inbox pending={pending} onChange={() => setPending(undefined)} />;
  if (confirmed && !needsPassword)
    return (
      <Page className="auth-status" title={m.auth.confirmed}>
        <div className="group email-status">
          <CircleCheck aria-hidden size={32} strokeWidth={1.6} />
          <p>{m.auth.ready}</p>
        </div>
        <Link className="cl-button cl-primary" href={destination()}>
          {m.auth.continueMemory}
        </Link>
      </Page>
    );
  if (me && !me.guest && !needsPassword)
    return (
      <Page className="auth-status" title={m.auth.welcome(me.name)}>
        {failed && <p role="alert">{m.auth.verificationFailed}</p>}
        <div className="cl-row">
          <Link className="cl-button cl-primary" href={destination()}>
            {m.auth.openMemory}
          </Link>
          <Button variant="secondary" onClick={() => run(logout)}>
            {m.auth.signOut}
          </Button>
        </div>
      </Page>
    );
  return (
    <Page
      wide
      className="auth-page"
      title={
        needsPassword
          ? m.auth.confirmed
          : claim
            ? m.auth.claimSession
            : signup
              ? m.auth.createAccount
              : m.auth.signIn
      }
    >
      <div className="auth-intro">
        {needsPassword ? (
          <div className="group email-status">
            <CircleCheck aria-hidden size={28} />
            <p>{m.auth.passwordInstructions}</p>
          </div>
        ) : (
          <p>{claim ? m.auth.claimHint : m.memory.guestLead}</p>
        )}
        <OpenBook />
      </div>
      <div className="auth-controls stack">
        {!needsPassword && (
          <div>
            <Segmented
              label={m.auth.accountAction}
              value={mode}
              options={[
                { value: "Sign in", label: m.auth.signIn },
                { value: "Sign up", label: m.auth.signUp },
              ]}
              onChange={setMode}
            />
          </div>
        )}
        {me?.guest && !signup && (
          <p className="auth-warning" role="status">
            <TriangleAlert size={17} aria-hidden />
            {m.auth.guestSignInWarn}
          </p>
        )}
        {!config.cloud && (
          <p className="small auth-local">
            <Info size={16} aria-hidden />
            {m.auth.localHint}
          </p>
        )}
        {config.cloud && !needsPassword && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => run(signInWithGoogle)}
          >
            {m.auth.continueGoogle}
          </Button>
        )}
        {config.cloud && !needsPassword && !claim && (
          <p className="small">{m.legal.googleNotice}</p>
        )}
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            void run(() => submitEmail(form));
          }}
        >
          {signup && !claim && !needsPassword && (
            <Field
              name="name"
              label={m.auth.displayName}
              autoComplete="nickname"
              pattern=".*\S.*"
              required
              maxLength={textLimits.displayName}
            />
          )}
          {!needsPassword && (
            <Field
              name="email"
              label={m.auth.email}
              type="email"
              autoComplete="email"
              required
            />
          )}
          {(!claim || !config.cloud || needsPassword) && (
            <Field
              name="password"
              label={m.auth.password}
              type="password"
              autoComplete={
                signup || needsPassword ? "new-password" : "current-password"
              }
              minLength={8}
              required
              hint={m.auth.passwordHint}
            />
          )}
          {signup && !claim && !needsPassword && <AgeConfirm />}
          {(failed || (finishing && !confirmed)) && (
            <p role="alert">
              {finishing ? m.auth.verificationFailed : m.auth.interrupted}
            </p>
          )}
          <Button disabled={busy} type="submit">
            {needsPassword
              ? m.auth.savePassword
              : claim
                ? m.auth.claimAccount
                : signup
                  ? m.auth.signUp
                  : m.auth.signIn}
          </Button>
        </form>
      </div>
    </Page>
  );
}
