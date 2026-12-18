"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { Button, Field, Segmented } from "@/design/components";
import { textLimits } from "@/lib/config/limits";
import { Page, useApp } from "../shell";
import { useI18n } from "../i18n";
import { api, supabase, logout } from "../client";
import { AgeConfirm } from "../legal";

export function Auth() {
  const { config, me, busy, run } = useApp();
  const { m } = useI18n();
  const [mode, setMode] = useState<"Sign in" | "Sign up">(
    me?.guest ? "Sign up" : "Sign in",
  );
  const [message, setMessage] = useState("");
  const [needsPassword, setNeedsPassword] = useState(false);
  const signup = mode === "Sign up";
  const claim = signup && me?.guest;
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.has("error") || location.hash.includes("error="))
      setMessage(m.auth.interrupted);
    if (me && !me.guest && params.has("finish")) setNeedsPassword(true);
  }, [me, m.auth.interrupted]);
  function memoryParam() {
    const id = new URLSearchParams(location.search).get("memory");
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
      if (needsPassword) {
        const { error } = await auth.updateUser({ password });
        if (error) throw error;
      } else if (claim) {
        // A guest must verify the address before setting a password on the same identity.
        const id = memoryParam();
        const { error } = await auth.updateUser(
          { email },
          {
            emailRedirectTo:
              origin() +
              "/auth?finish=1" +
              (id ? "&memory=" + encodeURIComponent(id) : ""),
          },
        );
        if (error) throw error;
        setMessage(m.auth.confirmEmail);
        return;
      } else {
        const result = signup
          ? await auth.signUp({
              email,
              password,
              options: {
                data: { display_name: name },
                emailRedirectTo: origin() + destination(),
              },
            })
          : await auth.signInWithPassword({ email, password });
        if (result.error) throw result.error;
        if (!result.data.session) {
          setMessage(m.auth.checkEmail);
          return;
        }
      }
    }
    location.assign(destination());
  }

  if (me && !me.guest && !needsPassword)
    return (
      <Page title={m.auth.welcome(me.name)}>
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
      title={
        needsPassword
          ? m.auth.setPassword
          : claim
            ? m.auth.claimSession
            : signup
              ? m.auth.createAccount
              : m.auth.signIn
      }
    >
      {!needsPassword && (
        <div>
          <Segmented
            label={m.auth.accountAction}
            value={mode}
            options={[
              { value: "Sign in", label: m.auth.signIn },
              { value: "Sign up", label: m.auth.signUp },
            ]}
            onChange={(v) => {
              setMode(v);
              setMessage("");
            }}
          />
        </div>
      )}
      {claim && <p>{m.auth.claimHint}</p>}
      {me?.guest && !signup && <p>{m.auth.guestSignInWarn}</p>}
      {!config.cloud && <p className="small">{m.auth.localHint}</p>}
      {config.cloud && !needsPassword && (
        <Button variant="secondary" onClick={() => run(signInWithGoogle)}>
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
        {message && <p role="status">{message}</p>}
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
    </Page>
  );
}
