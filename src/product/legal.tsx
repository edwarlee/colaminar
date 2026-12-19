"use client";
import Link from "next/link";
import { useId, type ReactNode } from "react";
import { PRIVACY_VERSION, retention } from "@/lib/config/limits";
import { Page } from "./shell";
import { useI18n } from "./i18n";

// Joint controllers under Art. 26 GDPR.
export const controller = {
  name: "Edward Lee and Basti Schmid",
  place: "Vienna, Austria",
  contact: "colaminar@edwardlee.at",
};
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

function LegalPage({
  title,
  sections,
  children,
}: {
  title: string;
  sections: Record<string, string>;
  children: ReactNode;
}) {
  const { m } = useI18n();
  return (
    <Page wide title={title} className="legal-page">
      <div className="legal-status small">
        <span lang="en">Version {PRIVACY_VERSION}</span>
        {m.legal.englishOnly && <span>{m.legal.englishOnly}</span>}
      </div>
      <div className="legal-content" lang="en">
        <nav aria-label="Contents">
          {Object.entries(sections).map(([id, label]) => (
            <a href={`#${id}`} key={id}>
              {label}
            </a>
          ))}
        </nav>
        <article>{children}</article>
      </div>
    </Page>
  );
}

// Locations still to confirm are marked so. Update once regions and DPAs are checked (plan steps 3 to 5).
const processors: [string, string, string][] = [
  ["Supabase", "Database, sign-in, realtime notifications", "Frankfurt, EU"],
  ["Vercel", "Hosting and request logs", "Frankfurt, EU (global edge network)"],
  [
    "Nebius Token Factory",
    "AI facilitation, feedback and Memories. Students are sent as labels, not names. Also reads images of selected uploaded pages (OCR). Prompts and outputs are not stored (zero data retention)",
    "EU endpoint",
  ],
  ["LiveKit Cloud", "Relaying live audio, never recorded", "EU data region"],
  ["Resend", "Sign-in emails", "Ireland, EU"],
  ["Google", "Optional sign-in with Google", "Independent controller"],
  [
    "Moonshine AI",
    "Your browser downloads the speech model from download.moonshine.ai, which sees your network address. No audio or text is sent",
    "Outside our control",
  ],
];

const privacySections = {
  controllers: "Who is responsible",
  data: "What we store and why",
  storage: "Where it goes",
  retention: "How long we keep it",
  providers: "Who processes it",
  rights: "Your rights",
  changes: "Changes",
};

export function Privacy() {
  return (
    <LegalPage title="Privacy notice" sections={privacySections}>
      <p>
        Colaminar is a peer study tool. This notice explains what we store, why,
        for how long and what you can do about it.
      </p>
      <h2 id="controllers">{privacySections.controllers}</h2>
      <p>
        {controller.name}, {controller.place}, run Colaminar together and are
        joint controllers (Art. 26 GDPR). You can exercise your rights against
        either of us. Privacy contact:{" "}
        <a href={"mailto:" + controller.contact}>{controller.contact}</a>.
      </p>
      <h2 id="data">{privacySections.data}</h2>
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
        significant effect on you, and no decision is made about you by
        automated means alone (Art. 22 GDPR). Colaminar is for people aged 16
        and older.
      </p>
      <h2 id="storage">{privacySections.storage}</h2>
      <p>
        Your data is stored and processed in the EU, except for the optional
        Google sign-in and the speech model download listed below. Students in a
        room see each other&apos;s display names, chat messages and shared
        Memory content, never each other&apos;s private answers, feedback or
        transcripts. We do not sell data or share it for advertising.
      </p>
      <h2 id="retention">{privacySections.retention}</h2>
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
      <h2 id="providers">{privacySections.providers}</h2>
      <table className="legal-table">
        <thead>
          <tr>
            <th scope="col">Provider</th>
            <th scope="col">Purpose</th>
            <th scope="col">Location</th>
          </tr>
        </thead>
        <tbody>
          {processors.map(([name, purpose, place]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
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
      <h2 id="rights">{privacySections.rights}</h2>
      <p>
        In <Link href="/settings">Settings</Link> you can correct your profile,
        download all your data as JSON, withdraw training consent and delete
        your account or guest data. You can also ask us for access, correction,
        erasure, restriction or portability, object to processing based on
        legitimate interest, and withdraw any consent at any time without
        affecting earlier processing. Write to{" "}
        <a href={"mailto:" + controller.contact}>{controller.contact}</a>. We
        answer requests within one month.
      </p>
      <p>
        You can complain to the Austrian Data Protection Authority
        (Datenschutzbehörde, Barichgasse 40–42, 1030 Vienna,{" "}
        <a href="https://www.dsb.gv.at" target="_blank" rel="noreferrer">
          dsb.gv.at
        </a>
        ) or the authority where you live.
      </p>
      <h2 id="changes">{privacySections.changes}</h2>
      <p>
        We update this notice when our processing changes and show the new
        version date above. We ask again before relying on consent for anything
        new.
      </p>
    </LegalPage>
  );
}

const termsSections = {
  rules: "Using Colaminar",
  content: "Your content",
  availability: "Availability",
  liability: "Liability",
  contact: "Law and contact",
};

export function Terms() {
  return (
    <LegalPage title="Terms of use" sections={termsSections}>
      <p>
        Colaminar helps students study together with an AI facilitator. By using
        it you confirm you are 16 or older and agree to these terms.
      </p>
      <h2 id="rules">{termsSections.rules}</h2>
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
      <h2 id="content">{termsSections.content}</h2>
      <p>
        You keep your rights to what you write and upload. We use it only to run
        the service as described in the{" "}
        <Link href="/privacy">privacy notice</Link>.
      </p>
      <h2 id="availability">{termsSections.availability}</h2>
      <p>
        Colaminar is free to use and provided without guarantees of
        availability. We may suspend accounts that misuse the service, and you
        can delete your account at any time in Settings.
      </p>
      <h2 id="liability">{termsSections.liability}</h2>
      <p>
        We are liable without limit for intent and gross negligence and for
        personal injury. For slight negligence we are not liable, as far as the
        law allows. Mandatory consumer protection rules always apply.
      </p>
      <h2 id="contact">{termsSections.contact}</h2>
      <p>
        Austrian law applies, without depriving consumers of the protection of
        the law of their country of residence. Colaminar is run by{" "}
        {controller.name}, {controller.place}. Contact:{" "}
        <a href={"mailto:" + controller.contact}>{controller.contact}</a>. The
        English version of these terms and the privacy notice is binding.
      </p>
    </LegalPage>
  );
}
