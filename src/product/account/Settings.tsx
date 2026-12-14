"use client";
import Link from "next/link";
import { useState } from "react";
import { Button, Field, Toggle, Dialog } from "@/design/components";
import { useAppearance } from "@/design/appearance";
import { textLimits } from "@/lib/config/limits";
import { Page, useApp, Claim } from "../shell";
import { api, logout } from "../client";

export function Settings() {
  const { me, run, busy, notify, setMe } = useApp();
  const { prefs, update } = useAppearance();
  const [consent, setConsent] = useState(me?.consent ?? false);
  const [dialog, setDialogOpen] = useState(false);
  if (!me || me.guest)
    return (
      <Page title="Settings">
        <p>Manage your profile and privacy preferences.</p>
        <div>
          {me ? (
            <Claim />
          ) : (
            <Link className="cl-button cl-primary" href="/auth">
              Sign in
            </Link>
          )}
        </div>
      </Page>
    );
  return (
    <Page title="Settings">
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          void run(async () => {
            const payload = {
              name: String(form.get("name") ?? "").trim(),
              university: String(form.get("university") ?? "").trim(),
              consent,
            };
            await api("account", payload);
            setMe({ ...me, ...payload });
            notify("Settings saved");
          });
        }}
      >
        <div className="form-section stack">
          <Field
            name="name"
            label="Display name"
            defaultValue={me.name}
            required
            maxLength={textLimits.displayName}
          />
          <Field
            name="university"
            label="University (optional)"
            defaultValue={me.university}
            maxLength={textLimits.university}
          />
        </div>
        <section className="pref-group">
          <h2>Appearance</h2>
          <Toggle
            label="Reduce motion"
            checked={prefs.still}
            onChange={(still) => update({ still })}
          />
          <Toggle
            label="Reduce transparency"
            checked={prefs.solid}
            onChange={(solid) => update({ solid })}
          />
        </section>
        <section className="pref-group">
          <h2>Privacy</h2>
          <Toggle
            label="Allow use for AI training"
            checked={consent}
            onChange={setConsent}
          />
          <p className="small">
            Only sessions where everyone agrees are eligible. Exports replace
            identities with temporary labels and omit free text. Memory works
            either way.
          </p>
        </section>
        <div>
          <Button type="submit" disabled={busy}>
            Save settings
          </Button>
        </div>
      </form>
      <div className="between ruled">
        <Button variant="secondary" onClick={() => run(logout)}>
          Sign out
        </Button>
        <Button variant="danger" onClick={() => setDialogOpen(true)}>
          Delete account
        </Button>
      </div>
      {dialog && (
        <Dialog
          title="Delete your account?"
          onDismiss={() => setDialogOpen(false)}
        >
          <p>
            This permanently removes your account, contributions and all rooms
            you host, including their Memories for other participants.
          </p>
          <div className="cl-row">
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => {
                setDialogOpen(false);
                void run(async () => {
                  await api("account", {}, "DELETE");
                  await logout();
                });
              }}
            >
              Delete account and data
            </Button>
            <Button variant="secondary" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
          </div>
        </Dialog>
      )}
    </Page>
  );
}
