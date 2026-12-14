"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { Button, Field, Segmented } from "@/design/components";
import { textLimits } from "@/lib/config/limits";
import { Page, useApp } from "../shell";
import { api, supabase, logout } from "../client";

export function Auth() {
  const { config, me, busy, run } = useApp();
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
      setMessage("Sign-in was interrupted. Try again.");
    if (me && !me.guest && params.has("finish")) setNeedsPassword(true);
  }, [me]);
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
        setMessage(
          "Open the confirmation email in this browser to finish setting your password.",
        );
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
          setMessage("Check your email to confirm the account.");
          return;
        }
      }
    }
    location.assign(destination());
  }

  if (me && !me.guest && !needsPassword)
    return (
      <Page title={"Welcome, " + me.name}>
        <div className="cl-row">
          <Link className="cl-button cl-primary" href={destination()}>
            Open Memory
          </Link>
          <Button variant="secondary" onClick={() => run(logout)}>
            Sign out
          </Button>
        </div>
      </Page>
    );
  return (
    <Page
      title={
        needsPassword
          ? "Set a password"
          : claim
            ? "Claim your session"
            : signup
              ? "Create an account"
              : "Sign in"
      }
    >
      {!needsPassword && (
        <div>
          <Segmented
            label="Account action"
            value={mode}
            options={[{ value: "Sign in" }, { value: "Sign up" }]}
            onChange={(v) => {
              setMode(v);
              setMessage("");
            }}
          />
        </div>
      )}
      {claim && (
        <p>Keep this guest profile and its study history when you sign up.</p>
      )}
      {me?.guest && !signup && (
        <p>
          Signing in to an existing account leaves your guest history behind.
          Choose Sign up to keep it.
        </p>
      )}
      {!config.cloud && (
        <p className="small">
          Local account on this computer. Use a test email and password. Google
          sign-in requires Supabase.
        </p>
      )}
      {config.cloud && !needsPassword && (
        <Button variant="secondary" onClick={() => run(signInWithGoogle)}>
          Continue with Google
        </Button>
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
            label="Display name"
            required
            maxLength={textLimits.displayName}
          />
        )}
        {!needsPassword && (
          <Field
            name="email"
            label="Email"
            type="email"
            autoComplete="email"
            required
          />
        )}
        {(!claim || !config.cloud || needsPassword) && (
          <Field
            name="password"
            label="Password"
            type="password"
            autoComplete={
              signup || needsPassword ? "new-password" : "current-password"
            }
            minLength={8}
            required
            hint="At least 8 characters."
          />
        )}
        {message && <p role="status">{message}</p>}
        <Button disabled={busy} type="submit">
          {needsPassword ? "Save password" : claim ? "Claim account" : mode}
        </Button>
      </form>
    </Page>
  );
}
