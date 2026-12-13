import { useState } from "react";
import {
  Plus,
  Mic,
  MicOff,
  Bookmark,
  Send,
  Check,
  LockKeyhole,
} from "lucide-react";
import {
  Avatar,
  Button,
  Comprehension,
  Confidence,
  Dialog,
  Field,
  Formula,
  IconButton,
  PrivateAnswer,
  Segmented,
  Toggle,
  VoiceBar,
  glass,
  type Person,
  type CheckIn,
} from "@/design/components";
import { Panel } from "./Panel";
import type { Page } from "./pages";

type Notify = (msg: string) => void;
export function Buttons({
  notify,
  detail = false,
}: {
  notify: Notify;
  detail?: boolean;
}) {
  const [action, choose] = useState<
    "Create room" | "Join room" | "End session" | null
  >(null);
  const [muted, mute] = useState(false),
    [saved, save] = useState(false);
  const [input, type] = useState("");
  const join = action === "Join room",
    end = action === "End session";
  return (
    <Panel
      title={detail ? "Actions" : "Buttons"}
      link={!detail ? "Buttons" : undefined}
    >
      <div className="cl-row">
        <Button onClick={() => choose("Create room")}>
          <Plus size={18} />
          Create room
        </Button>
        <Button variant="secondary" onClick={() => choose("Join room")}>
          Join room
        </Button>
        {detail && (
          <Button variant="danger" onClick={() => choose("End session")}>
            End session
          </Button>
        )}
      </div>
      <div className="cl-row">
        <IconButton
          label={muted ? "Unmute" : "Mute"}
          onClick={() => mute(!muted)}
        >
          {muted ? <MicOff size={19} /> : <Mic size={19} />}
        </IconButton>
        <IconButton
          label={saved ? "Remove bookmark" : "Bookmark"}
          aria-pressed={saved}
          onClick={() => save(!saved)}
        >
          <Bookmark fill={saved ? "currentColor" : "none"} size={19} />
        </IconButton>
        <Button
          variant="ghost"
          onClick={() => {
            choose(null);
            mute(false);
            save(false);
            type("");
            notify("Controls reset");
          }}
        >
          Reset
        </Button>
        {detail && (
          <Button disabled>
            <Send size={17} />
            Submit answer
          </Button>
        )}
      </div>
      {detail && (
        <p>
          Use a single primary action for the current study step. Icon controls
          have visible hover labels and accessible names.
        </p>
      )}
      {action && (
        <Dialog
          title={action}
          onDismiss={() => {
            choose(null);
            type("");
          }}
        >
          <p>
            {end
              ? "In a live room, this ends the session for everyone and creates a Memory."
              : "This example runs locally. No room will be created or joined."}
          </p>
          {!end && (
            <Field
              label={join ? "Room code" : "Topic"}
              placeholder={join ? "ABC123" : "Linear algebra"}
              maxLength={join ? 6 : 120}
              value={input}
              onChange={(e) =>
                type(join ? e.target.value.toUpperCase() : e.target.value)
              }
            />
          )}
          <div className="cl-row">
            <Button
              variant={end ? "danger" : "primary"}
              disabled={
                !end && (join ? !/^[A-Z0-9]{6}$/.test(input) : !input.trim())
              }
              onClick={() => {
                notify(action + " preview complete");
                choose(null);
                type("");
              }}
            >
              {action}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                choose(null);
                type("");
              }}
            >
              Cancel
            </Button>
          </div>
        </Dialog>
      )}
    </Panel>
  );
}
const roster: Person[] = [
  { name: "Maya", tone: "blue", status: "Speaking" },
  { name: "Leo", tone: "mint", status: "Online" },
  { name: "Sofia", tone: "iris", status: "Muted" },
  { name: "Alex", tone: "rose", status: "Online" },
  { name: "Nina", tone: "gold", status: "Away" },
  { name: "Tom", tone: "sky", status: "Muted" },
  { name: "Elif", tone: "peach", status: "Online" },
  { name: "Jon", tone: "slate", status: "Online" },
];
export function Participants({ detail = false }: { detail?: boolean }) {
  const [speaker, setSpeaker] = useState(0);
  return (
    <Panel
      title={detail ? "Presence and voice" : "Participants"}
      link={!detail ? "Participants" : undefined}
    >
      <div className="ds-people">
        {roster.slice(0, detail ? 8 : 4).map((person, i) => {
          const status =
            i === speaker
              ? "Speaking"
              : person.status === "Speaking"
                ? "Online"
                : person.status;
          return (
            <button
              key={person.name}
              aria-pressed={i === speaker}
              title={"Preview " + person.name + " speaking"}
              onClick={() => setSpeaker(i)}
            >
              <Avatar person={{ ...person, status }} />
              {person.name}
              {detail && <small>{status}</small>}
            </button>
          );
        })}
      </div>
      {detail && (
        <p>
          Select a participant to preview the active speaker. This sample uses
          simulated presence.
        </p>
      )}
    </Panel>
  );
}
function Voice() {
  const [connected, join] = useState(false),
    [muted, mute] = useState(true),
    [active, transcribe] = useState(false),
    [consent, ask] = useState(false);
  return (
    <Panel title="Voice controls">
      <VoiceBar
        connected={connected}
        muted={muted}
        transcribing={active}
        onJoin={() => {
          join(!connected);
          mute(true);
          transcribe(false);
        }}
        onMute={() => mute(!muted)}
        onTranscript={() => (active ? transcribe(false) : ask(true))}
      />
      <p role="status">
        {connected
          ? (muted ? "Microphone muted. " : "Microphone on. ") +
            (active ? "Transcription enabled." : "Transcription off.")
          : "Join voice to try the controls."}{" "}
        This preview never accesses your microphone.
      </p>
      {consent && (
        <Dialog title="Enable transcription?" onDismiss={() => ask(false)}>
          <p>
            In a live room, your speech would be transcribed on your device.
            Audio never leaves it. Only the AI reads the text and gives you a
            private evaluation. You can turn it off at any time.
          </p>
          <div className="cl-row">
            <Button
              onClick={() => {
                transcribe(true);
                ask(false);
              }}
            >
              Enable transcription
            </Button>
            <Button variant="ghost" onClick={() => ask(false)}>
              Keep off
            </Button>
          </div>
        </Dialog>
      )}
    </Panel>
  );
}
function Study() {
  const [answer, write] = useState(""),
    [level, rate] = useState<number | null>(null),
    [submitted, submit] = useState(false),
    [check, respond] = useState<CheckIn | null>(null);
  return (
    <>
      <section className={glass("reading") + " ds-panel"}>
        <h2>Private response</h2>
        <p>
          When <Formula tex="Av = \lambda v" /> and{" "}
          <Formula tex="\lambda < 0" />, what happens to the direction of{" "}
          <Formula tex="v" />?
        </p>
        {submitted ? (
          <>
            <div className="cl-row" role="status">
              <Check size={18} />
              Answer submitted in preview
            </div>
            <Button variant="secondary" onClick={() => submit(false)}>
              Edit answer
            </Button>
          </>
        ) : (
          <>
            <PrivateAnswer
              placeholder="Explain your reasoning…"
              value={answer}
              onChange={(e) => write(e.target.value)}
            />
            <Confidence value={level} onChange={rate} />
            <div className="cl-row">
              <Button
                disabled={!answer.trim() || !level}
                onClick={() => submit(true)}
              >
                <LockKeyhole size={17} />
                Submit privately
              </Button>
              <span>3 of 5 submitted</span>
            </div>
          </>
        )}
      </section>
      <Panel title="Comprehension check">
        <Comprehension value={check} onChange={respond} />
        <p aria-live="polite">
          {check
            ? "Your response in this preview is “" + check + "”."
            : "Select how well you understand the explanation."}
        </p>
      </Panel>
      <Panel title="Private discussion insight">
        <p>Sample data. Only the student sees this.</p>
        <p>
          4 min 12 s spoken · 31% of the group&apos;s speaking time · 9 turns ·
          3 explained · 2 asked · 4 replied
        </p>
        <span className="ds-meter" aria-hidden>
          <span style={{ width: "31%" }} />
        </span>
        <h3>Eigenvalues</h3>
        <p>Partly understood · Task understood</p>
        <ul>
          <li>Mixed up the sign of the eigenvalue with the length of v</li>
        </ul>
      </Panel>
    </>
  );
}
export function Examples({ page, notify }: { page: Page; notify: Notify }) {
  const [code, type] = useState(""),
    [show, toggle] = useState(false),
    [language, select] = useState<"en" | "de">("en"),
    [open, setOpen] = useState(false);
  if (page === "Buttons") return <Buttons notify={notify} detail />;
  if (page === "Participants")
    return (
      <>
        <Participants detail />
        <Voice />
      </>
    );
  if (page === "Study tools") return <Study />;
  if (page === "Overlays")
    return (
      <Panel title="Dialogs and notifications">
        <div className="cl-row">
          <Button onClick={() => setOpen(true)}>Open dialog</Button>
          <Button
            variant="secondary"
            onClick={() => notify("Memory saved in preview")}
          >
            Show notification
          </Button>
        </div>
        {open && (
          <Dialog title="Save this Memory?" onDismiss={() => setOpen(false)}>
            <p>
              In a live session, you can return to this topic from your Memory
              archive.
            </p>
            <div className="cl-row">
              <Button
                onClick={() => {
                  setOpen(false);
                  notify("Memory saved in preview");
                }}
              >
                Save Memory
              </Button>
              <Button variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
            </div>
          </Dialog>
        )}
      </Panel>
    );
  return (
    <div className="ds-pair">
      <Panel title="Text fields">
        <Field label="Display name" placeholder="Your name" />
        <Field
          label="Room code"
          value={code}
          onChange={(e) => type(e.target.value.toUpperCase())}
          maxLength={6}
          hint="Six letters or numbers"
          error={
            code && !/^[A-Z0-9]{6}$/.test(code)
              ? "Enter all six letters or numbers."
              : undefined
          }
        />
      </Panel>
      <Panel title="Selection">
        <Toggle checked={show} onChange={toggle} label="Transcription" />
        <Segmented
          label="Speech language"
          options={[
            { value: "en", label: "English" },
            { value: "de", label: "Deutsch" },
          ]}
          value={language}
          onChange={select}
        />
        <p>
          {show
            ? "Speech would be transcribed with the " +
              (language === "en" ? "English" : "German") +
              " model on this device."
            : "Transcription is off."}
        </p>
      </Panel>
    </div>
  );
}
