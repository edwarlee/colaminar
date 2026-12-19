"use client";

import {
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
  type Dispatch,
} from "react";
import {
  ArrowRight,
  LockKeyhole,
  RotateCcw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { AppearanceControls } from "@/design/AppearanceControls";
import { Wallpaper, specularProps, useAppearance } from "@/design/appearance";
import {
  Button,
  Confidence,
  Facilitator,
  IconButton,
  Wordmark,
  glass,
} from "@/design/components";
import { LanguageSwitcher, useI18n } from "../i18n";
import { AnswerChoices } from "../room/AnswerChoices";
import { PhaseRail } from "../room/PhaseRail";
import { Verdict } from "../Verdict";
import { useDemoCopy } from "./copy";
import { Discussion, Group } from "./Discussion";
import { Experiment } from "./Experiment";
import { Memory } from "./Memory";
import {
  delay,
  start,
  transition,
  type Action,
  type Choice,
  type Session,
} from "./session";

function Header({ restart }: { restart: () => void }) {
  const { m } = useI18n();
  const d = useDemoCopy();
  const [open, setOpen] = useState(false);
  return (
    <header className="demo-header">
      <a href="/" className="mast-brand" aria-label={m.nav.homeLabel}>
        <Wordmark />
      </a>
      <span className="demo-notice">{d.notice}</span>
      <div className={glass("frosted") + " demo-nav"} {...specularProps()}>
        <IconButton
          className="demo-toggle"
          variant="ghost"
          label={m.nav.language + " / " + m.appearance.appearance}
          aria-controls="demo-prefs"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <SlidersHorizontal size={17} />
        </IconButton>
        <IconButton
          variant="ghost"
          label={d.restart}
          onClick={() => {
            setOpen(false);
            restart();
          }}
        >
          <RotateCcw size={17} />
        </IconButton>
        <a
          href="/"
          className="cl-button cl-ghost"
          aria-label={d.exit}
          title={d.exit}
        >
          <X size={17} />
          <span>{d.exit}</span>
        </a>
      </div>
      <div className="demo-prefs" id="demo-prefs">
        <LanguageSwitcher />
        <AppearanceControls labels={m.appearance} />
      </div>
    </header>
  );
}

function Question({
  state,
  send,
}: {
  state: Extract<Session, { phase: "private" | "submitted" | "check" }>;
  send: Dispatch<Action>;
}) {
  const { m } = useI18n();
  const d = useDemoCopy();
  const [choice, choose] = useState<Choice>();
  const [confidence, rate] = useState<number | null>(null);
  const transfer = state.phase === "check";
  const options = transfer ? d.second : d.first;
  const keys = Object.keys(options) as Choice[];
  const submitted = state.phase === "submitted";

  return (
    <>
      <div className="demo-question">
        <div className="group">
          <h1 tabIndex={-1}>{transfer ? d.toss : d.drop}</h1>
          <p className="question">{transfer ? d.transfer : d.question}</p>
        </div>
        <Experiment upward={transfer} />
      </div>
      <fieldset disabled={submitted} className="demo-fields">
        <AnswerChoices
          options={keys.map((key) => options[key])}
          value={choice && options[choice]}
          onSelect={(value) =>
            choose(keys.find((key) => options[key] === value))
          }
        />
        {!transfer && (
          <Confidence
            value={confidence}
            labels={{
              legend: m.stage.confidenceLegend,
              low: m.stage.unsure,
              high: m.stage.verySure,
            }}
            onChange={rate}
          />
        )}
      </fieldset>
      <div className="demo-action">
        {submitted ? (
          <Facilitator
            thinking
            label={
              state.peers === 2 ? d.reviewing : m.stage.waitingGroupAnswers
            }
          />
        ) : transfer ? (
          <Button
            disabled={!choice}
            onClick={() => choice && send({ type: "verify", transfer: choice })}
          >
            {d.check}
            <ArrowRight size={17} />
          </Button>
        ) : (
          <Button
            disabled={!choice || !confidence}
            onClick={() =>
              choice &&
              confidence &&
              send({ type: "submit", answer: choice, confidence })
            }
          >
            <LockKeyhole size={16} />
            {m.stage.submitPrivately}
          </Button>
        )}
        {!transfer && (
          <div className="small demo-count">
            <span role="status">
              {m.stage.submittedCount(state.peers + Number(submitted), 3)}
            </span>
            {!submitted && (
              <span>
                {choice && !confidence
                  ? m.stage.chooseConfidence
                  : d.privateHint}
              </span>
            )}
          </div>
        )}
      </div>
    </>
  );
}

type Active = Exclude<Session, { phase: "memory" }>;
type StudyProps = { state: Active; send: Dispatch<Action> };

function Activity({ state, send }: StudyProps) {
  const d = useDemoCopy();
  switch (state.phase) {
    case "private":
    case "submitted":
    case "check":
      return <Question state={state} send={send} />;
    case "falling":
    case "drop":
    case "rising":
    case "result": {
      const upward = "transfer" in state;
      const pending = state.phase === "falling" || state.phase === "rising";
      return (
        <div className="demo-outcome">
          <h1 tabIndex={-1}>{upward ? d.toss : d.drop}</h1>
          <Experiment
            upward={upward}
            playback={{ pending, replayLabel: d.replayMotion }}
          />
          <div
            className="group demo-explanation"
            aria-live="polite"
            data-pending={pending}
          >
            {upward ? (
              <>
                <Verdict
                  verdict={state.transfer === "equal" ? "Correct" : "Incorrect"}
                />
                <p>
                  {d.review[state.transfer]} {d.connection}
                </p>
              </>
            ) : (
              <>
                <h2>{d.landed}</h2>
                <p>{d.insight}</p>
              </>
            )}
          </div>
          <div className="demo-action">
            <Button
              disabled={pending}
              onClick={() => send({ type: upward ? "memory" : "check" })}
            >
              {upward ? d.seeMemory : d.nextQuestion}
              <ArrowRight size={17} />
            </Button>
          </div>
        </div>
      );
    }
    default:
      return <Discussion state={state} send={send} />;
  }
}

function Stage({ state, send }: StudyProps) {
  const { m } = useI18n();
  const initial = state.phase === "private" || state.phase === "submitted";
  const followUp = state.phase === "check" || "transfer" in state;
  const phase = initial
    ? "DIAGNOSTIC_SUBMIT"
    : followUp
      ? "COMPREHENSION_CHECK"
      : "PEER_EXPLAIN";

  return (
    <section
      className={glass("reading") + " stage demo-stage"}
      data-phase={phase}
      data-step={state.phase}
    >
      <div className="group">
        <div className="stage-bar">
          <PhaseRail phase={phase} />
          <span className="small">
            {m.stage.problemOf(
              m.stage.problemKind[followUp ? "Verification" : "Problem"],
              followUp ? 2 : 1,
              2,
            )}
          </span>
        </div>
        <div className="phase-track" aria-hidden>
          <span data-step={followUp ? "past" : "current"} />
          <span data-step={followUp ? "current" : "future"} />
        </div>
      </div>
      <Activity state={state} send={send} />
    </section>
  );
}

function Run({ restart, replay }: { restart: () => void; replay: boolean }) {
  const [state, send] = useReducer(transition, start);
  const main = useRef<HTMLElement>(null);
  const { prefs } = useAppearance();

  useEffect(() => {
    const ms = delay(state);
    if (ms === undefined) return;
    const experiment = state.phase === "falling" || state.phase === "rising";
    const still =
      prefs.still ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(
      () => send({ type: "tick", expected: state }),
      experiment && still ? 0 : ms,
    );
    const cancel = () => window.clearTimeout(timer);
    window.addEventListener("pagehide", cancel);
    return () => {
      cancel();
      window.removeEventListener("pagehide", cancel);
    };
  }, [state, prefs.still]);

  // Move focus between scenes, never between individual chat messages.
  useLayoutEffect(() => {
    const { phase } = state;
    const area = main.current!;
    if (
      phase === "reply" ||
      phase === "ready" ||
      phase === "drop" ||
      phase === "result"
    ) {
      if (!document.activeElement?.closest(".demo-header"))
        area
          .querySelector(".demo-replies, .demo-action")
          ?.scrollIntoView({ block: "nearest" });
    } else if (
      phase !== "submitted" &&
      phase !== "exchange" &&
      (phase !== "private" || replay)
    ) {
      if (
        phase === "opening" &&
        document.activeElement?.closest(".demo-header")
      )
        return;
      area.querySelector("h1")?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }, [state.phase, replay]);

  return (
    <>
      <Wallpaper
        paused={state.phase === "private" || state.phase === "check"}
      />
      <main
        className={
          state.phase === "memory"
            ? "demo-layout memory-layout"
            : "demo-layout demo-room"
        }
        ref={main}
      >
        {state.phase === "memory" ? (
          <Memory record={state} restart={restart} />
        ) : (
          <>
            <Group state={state} />
            <Stage state={state} send={send} />
          </>
        )}
      </main>
    </>
  );
}

export function Demo() {
  const [run, setRun] = useState(0);
  const restart = () => setRun((n) => n + 1);
  useEffect(() => {
    // A cached document can return without React remounting it.
    function restore(event: PageTransitionEvent) {
      if (event.persisted) setRun((n) => n + 1);
    }
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);
  return (
    <div className="study demo">
      <Header restart={restart} />
      <Run key={run} restart={restart} replay={run > 0} />
    </div>
  );
}
