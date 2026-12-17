"use client";
import Link from "next/link";
import { useState } from "react";
import { Button, Field, Toggle, Dialog } from "@/design/components";
import { useAppearance } from "@/design/appearance";
import { textLimits } from "@/lib/config/limits";
import { localeNames, locales, type Locale } from "@/lib/i18n";
import { Page, useApp, Claim } from "../shell";
import { useI18n } from "../i18n";
import { api, logout } from "../client";

export function Settings() {
  const { me, run, busy, notify, setMe } = useApp();
  const { prefs, update } = useAppearance();
  const { locale, setLocale, m } = useI18n();
  const [consent, setConsent] = useState(me?.consent ?? false);
  const [dialog, setDialogOpen] = useState(false);
  if (!me || me.guest)
    return (
      <Page title={m.settings.title}>
        <p>{m.settings.guestLead}</p>
        <div>
          {me ? (
            <Claim />
          ) : (
            <Link className="cl-button cl-primary" href="/auth">
              {m.nav.signIn}
            </Link>
          )}
        </div>
      </Page>
    );
  return (
    <Page title={m.settings.title}>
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
            notify(m.settings.saved);
          });
        }}
      >
        <div className="form-section stack">
          <Field
            name="name"
            label={m.settings.displayName}
            defaultValue={me.name}
            required
            maxLength={textLimits.displayName}
          />
          <Field
            name="university"
            label={m.settings.university}
            defaultValue={me.university}
            maxLength={textLimits.university}
          />
        </div>
        <section className="pref-group">
          <h2>{m.settings.languageSection}</h2>
          <label className="cl-field">
            {m.settings.languageLabel}
            <select
              className="cl-input"
              value={locale}
              onChange={(e) => setLocale(e.target.value as Locale)}
            >
              {locales.map((code) => (
                <option key={code} value={code}>
                  {localeNames[code]}
                </option>
              ))}
            </select>
          </label>
        </section>
        <section className="pref-group">
          <h2>{m.settings.appearanceSection}</h2>
          <Toggle
            label={m.settings.reduceMotion}
            checked={prefs.still}
            onChange={(still) => update({ still })}
          />
          <Toggle
            label={m.settings.reduceTransparency}
            checked={prefs.solid}
            onChange={(solid) => update({ solid })}
          />
        </section>
        <section className="pref-group">
          <h2>{m.settings.privacySection}</h2>
          <Toggle
            label={m.settings.aiTraining}
            checked={consent}
            onChange={setConsent}
          />
          <p className="small">{m.settings.aiTrainingDesc}</p>
        </section>
        <div>
          <Button type="submit" disabled={busy}>
            {m.settings.saveSettings}
          </Button>
        </div>
      </form>
      <div className="between ruled">
        <Button variant="secondary" onClick={() => run(logout)}>
          {m.settings.signOut}
        </Button>
        <Button variant="danger" onClick={() => setDialogOpen(true)}>
          {m.settings.deleteAccount}
        </Button>
      </div>
      {dialog && (
        <Dialog
          title={m.settings.deleteTitle}
          onDismiss={() => setDialogOpen(false)}
        >
          <p>{m.settings.deleteDesc}</p>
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
              {m.settings.deleteConfirm}
            </Button>
            <Button variant="secondary" onClick={() => setDialogOpen(false)}>
              {m.settings.cancel}
            </Button>
          </div>
        </Dialog>
      )}
    </Page>
  );
}
