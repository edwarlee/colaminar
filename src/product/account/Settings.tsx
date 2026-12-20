"use client";
import {
  Languages,
  Eye,
  ShieldCheck,
  LogOut,
  Download,
  Trash2,
} from "lucide-react";
import { StudyInvitation } from "./StudyInvitation";
import { useState } from "react";
import { Button, Field, Toggle, Dialog } from "@/design/components";
import { useAppearance } from "@/design/appearance";
import { textLimits } from "@/lib/config/limits";
import { localeNames, locales, type Locale } from "@/lib/i18n";
import { Page, useApp } from "../shell";
import { useI18n } from "../i18n";
import { api, logout } from "../client";

// Saves the server's export as a file. Nothing is kept in the browser afterwards.
async function downloadData() {
  const data = await api<Record<string, unknown>>("account/export");
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `colaminar-data-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

function DeleteDialog({
  title,
  description,
  confirm,
  onDismiss,
}: {
  title: string;
  description: string;
  confirm: string;
  onDismiss: () => void;
}) {
  const { run, busy } = useApp();
  const { m } = useI18n();
  return (
    <Dialog title={title} onDismiss={onDismiss}>
      <p>{description}</p>
      <div className="cl-row">
        <Button
          variant="danger"
          disabled={busy}
          onClick={() => {
            onDismiss();
            void run(async () => {
              await api("account", {}, "DELETE");
              await logout();
            });
          }}
        >
          {confirm}
        </Button>
        <Button variant="secondary" onClick={onDismiss}>
          {m.settings.cancel}
        </Button>
      </div>
    </Dialog>
  );
}

function YourData() {
  const { run, busy } = useApp();
  const { m } = useI18n();
  return (
    <div className="pref-group">
      <div>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => run(downloadData)}
        >
          <Download size={16} aria-hidden />
          {m.settings.exportData}
        </Button>
      </div>
      <p className="small">{m.settings.exportDesc}</p>
    </div>
  );
}

function Preferences() {
  const { prefs, update } = useAppearance();
  const { locale, setLocale, m } = useI18n();
  return (
    <>
      <section className="pref-group">
        <h2>
          <Languages size={18} aria-hidden />
          {m.settings.languageSection}
        </h2>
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
        <h2>
          <Eye size={18} aria-hidden />
          {m.settings.appearanceSection}
        </h2>
        <div>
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
        </div>
      </section>
    </>
  );
}

export function Settings() {
  const { me, run, busy, notify, setMe } = useApp();
  const { m } = useI18n();
  const [consent, setConsent] = useState(me?.consent ?? false);
  const [dialog, setDialogOpen] = useState(false);
  if (!me || me.guest)
    return (
      <Page title={m.settings.title} wide className="settings-page">
        <StudyInvitation>
          <p>{m.settings.guestLead}</p>
        </StudyInvitation>
        <Preferences />
        {me && (
          <>
            <YourData />
            <div className="ruled">
              <Button variant="danger" onClick={() => setDialogOpen(true)}>
                {m.settings.guestDelete}
              </Button>
            </div>
            {dialog && (
              <DeleteDialog
                title={m.settings.guestDeleteTitle}
                description={m.settings.guestDeleteDesc}
                confirm={m.settings.deleteConfirm}
                onDismiss={() => setDialogOpen(false)}
              />
            )}
          </>
        )}
      </Page>
    );
  return (
    <Page title={m.settings.title} wide className="settings-page">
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
        <div className="split">
          <Field
            name="name"
            label={m.settings.displayName}
            defaultValue={me.name}
            autoComplete="nickname"
            pattern=".*\S.*"
            required
            maxLength={textLimits.displayName}
          />
          <Field
            name="university"
            label={m.settings.university}
            defaultValue={me.university}
            autoComplete="organization"
            maxLength={textLimits.university}
          />
        </div>
        <Preferences />
        <section className="pref-group">
          <h2>
            <ShieldCheck size={18} aria-hidden />
            {m.settings.privacySection}
          </h2>
          <div>
            <Toggle
              label={m.settings.aiTraining}
              checked={consent}
              onChange={setConsent}
            />
            <p className="small">{m.settings.aiTrainingDesc}</p>
          </div>
        </section>
        <div className="settings-save">
          <Button type="submit" disabled={busy}>
            {m.settings.saveSettings}
          </Button>
        </div>
      </form>
      <YourData />
      <div className="between ruled">
        <Button variant="secondary" onClick={() => run(logout)}>
          <LogOut size={16} aria-hidden />
          {m.settings.signOut}
        </Button>
        <Button variant="danger" onClick={() => setDialogOpen(true)}>
          <Trash2 size={16} aria-hidden />
          {m.settings.deleteAccount}
        </Button>
      </div>
      {dialog && (
        <DeleteDialog
          title={m.settings.deleteTitle}
          description={m.settings.deleteDesc}
          confirm={m.settings.deleteConfirm}
          onDismiss={() => setDialogOpen(false)}
        />
      )}
    </Page>
  );
}
