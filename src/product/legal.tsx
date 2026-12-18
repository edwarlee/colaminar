"use client";
import Link from "next/link";
import { useId } from "react";
import { PRIVACY_VERSION, retention } from "@/lib/config/limits";
import { Page } from "./shell";
import { useI18n } from "./i18n";

// Fill these in once the controller and contact address are decided (GDPR plan step 1).
// While either is empty the pages show a draft notice.
export const controller = {
  name: "",
  contact: "",
};
const draft = !controller.name || !controller.contact;
const days = (ms: number) => Math.round(ms / 86_400_000);

// Required before a guest profile or account is created. The form will not submit without it.
export function AgeConfirm() {
  const { m } = useI18n();
  const id = useId();
  return (
    <label className="choice-check legal-confirm" htmlFor={id}>
      <input id={id} type="checkbox" name="age" required />
      <span>
        {m.legal.ageConfirm}{" "}
        <Link href="/terms" target="_blank">
          {m.legal.terms}
        </Link>
        {" · "}
        <Link href="/privacy" target="_blank">
          {m.legal.privacy}
        </Link>
      </span>
    </label>
  );
}

export function LegalLinks() {
  const { m } = useI18n();
  return (
    <>
      <Link href="/privacy">{m.legal.privacy}</Link>
      <Link href="/terms">{m.legal.terms}</Link>
    </>
  );
}

function Status() {
  const { m } = useI18n();
  return (
    <>
      {draft && (
        <p className="small" role="note">
          <strong>Draft.</strong> This notice is pending legal review and does
          not yet name the controller.
        </p>
      )}
      {m.legal.englishOnly && <p className="small">{m.legal.englishOnly}</p>}
      <p className="small">Version {PRIVACY_VERSION}</p>
    </>
  );
}

// Locations still to confirm are marked so. Update once regions and DPAs are checked (plan steps 3 to 5).
const processors: [string, string, string][] = [
  ["Supabase", "Database, sign-in, realtime notifications", "Frankfurt, EU"],
  ["Vercel", "Hosting and request logs", "Frankfurt, EU (global edge network)"],
  [
    "Nebius Token Factory",
    "AI facilitation, feedback and Memories. Students are sent as labels, not names",
    "To be confirmed",
  ],
  ["LiveKit Cloud", "Relaying live audio, never recorded", "To be confirmed"],
  ["Resend", "Sign-in emails", "To be confirmed"],
  ["Google", "Optional sign-in with Google", "Independent controller"],
  [
    "Page reading (OCR), if enabled",
    "Images of selected pages",
    "To be confirmed",
  ],
  [
    "Speech model host",
    "Your network address when the model downloads",
    "To be confirmed",
  ],
];

export function Privacy() {
  return (
    <Page title="Privacy notice">
      <Status />
      <p>
        Colaminar is a peer study tool. This notice explains what we store, why,
        for how long and what you can do about it.
      </p>
      <h2>Who is responsible</h2>
      <p>
        Controller: {controller.name || "to be confirmed"}. Privacy contact:{" "}
        {controller.contact || "to be confirmed"}.
      </p>
      <h2>What we store and why</h2>
      <ul>
        <li>
          <strong>Account or guest profile</strong>: display name, optional
          university, email if you create an account, and your consent choices.
          Needed to provide the service (Art. 6(1)(b) GDPR).
        </li>
        <li>
          <strong>Study activity</strong>: chat messages, answers, confidence,
          check-ins, AI feedback and the session Memory. Needed to provide the
          service (Art. 6(1)(b)).
        </li>
        <li>
          <strong>Voice</strong>: audio is relayed live and never recorded. If
          you turn on transcription, speech is transcribed on your device and
          the text is condensed by our AI provider into a private evaluation
          only you see. Based on your consent (Art. 6(1)(a)), which you can stop
          at any time by muting or leaving voice.
        </li>
        <li>
          <strong>Speaking time</strong>: counted for everyone in voice and
          shown only to you. Based on our legitimate interest in giving you
          feedback on participation (Art. 6(1)(f)).
        </li>
        <li>
          <strong>AI training export</strong>: only with your opt-in consent in
          Settings, only for sessions where everyone agreed, and without names,
          ids or free text (Art. 6(1)(a)).
        </li>
        <li>
          <strong>Security</strong>: request counters keyed by a hashed network
          address and your user id, kept for at most a day (Art. 6(1)(f)).
        </li>
      </ul>
      <p>
        AI grades and feedback help you study. They have no legal or similarly
        significant effect on you. Colaminar is for people aged 16 and older.
      </p>
      <h2>How long we keep it</h2>
      <ul>
        <li>
          Guest profiles: deleted after {days(retention.guestInactiveMs)} days
          without activity.
        </li>
        <li>
          Raw transcripts: deleted when the session Memory is created, and after
          at most {days(retention.utteranceMs)} day in any case.
        </li>
        <li>
          Rooms that never finish: deleted {days(retention.unfinishedRoomMs)}{" "}
          days after the last activity.
        </li>
        <li>
          Activity logs: deleted after {days(retention.eventMs)} days unless the
          session is eligible for the consented training export.
        </li>
        <li>Accounts and Memories: until you delete them.</li>
      </ul>
      <h2>Who processes it</h2>
      <table>
        <thead>
          <tr>
            <th>Provider</th>
            <th>Purpose</th>
            <th>Location</th>
          </tr>
        </thead>
        <tbody>
          {processors.map(([name, purpose, place]) => (
            <tr key={name}>
              <td>{name}</td>
              <td>{purpose}</td>
              <td>{place}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        We use no analytics or advertising trackers. Your browser stores only
        your sign-in, appearance settings and unsent drafts.
      </p>
      <h2>Your rights</h2>
      <p>
        In <Link href="/settings">Settings</Link> you can correct your profile,
        download all your data as JSON, withdraw training consent and delete
        your account or guest data. You can also ask us for access, correction,
        erasure, restriction or portability, object to processing based on
        legitimate interest, and complain to a data protection authority. We
        answer requests within one month.
      </p>
    </Page>
  );
}

export function Terms() {
  return (
    <Page title="Terms of use">
      <Status />
      <p>
        Colaminar helps students study together with an AI facilitator. By using
        it you confirm you are 16 or older and agree to these terms.
      </p>
      <h2>Using Colaminar</h2>
      <ul>
        <li>Be respectful. Hosts can remove participants and lock rooms.</li>
        <li>
          Only upload material you are allowed to share, and leave out other
          people&apos;s personal details.
        </li>
        <li>
          AI feedback can be wrong. Check important answers against your course
          material.
        </li>
        <li>
          Messages marked as AI come from the facilitator, not from a person.
        </li>
      </ul>
      <h2>Your content</h2>
      <p>
        You keep your rights to what you write and upload. We use it only to run
        the service as described in the{" "}
        <Link href="/privacy">privacy notice</Link>.
      </p>
      <h2>Availability</h2>
      <p>
        Colaminar is provided as is, without guarantees of availability. We may
        suspend accounts that misuse the service.
      </p>
    </Page>
  );
}
