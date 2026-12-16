"use client";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import {
  Mic,
  Headphones,
  Captions,
  X,
  Check,
  MicOff,
  AudioLines,
  CircleHelp,
  Lightbulb,
  LockKeyhole,
} from "lucide-react";
import katex from "katex";
import { specularProps } from "./appearance";

export type Material = "clear" | "frosted" | "reading";
export function glass(material: Material) {
  return "cl-glass cl-" + material;
}

export function Button({
  variant = "primary",
  className = "",
  children,
  onClick,
  loading = false,
  ...props
}: ComponentProps<"button"> & {
  loading?: boolean;
  variant?: "primary" | "secondary" | "ghost" | "danger";
}) {
  const [pending, setPending] = useState(false);
  const busy = loading || pending;

  return (
    <button
      type="button"
      className={`cl-button cl-${variant} ${className}`.trim()}
      {...props}
      disabled={busy || props.disabled}
      aria-busy={busy || props["aria-busy"]}
      onClick={(event) => {
        // Only the initiating button owns the request, even when siblings disable.
        const result: unknown = onClick?.(event);
        if (!(result instanceof Promise)) return;
        setPending(true);
        return result.finally(() => setPending(false));
      }}
    >
      {children}
      {busy && <span className="cl-button-loader" aria-hidden="true" />}
    </button>
  );
}

export function IconButton({
  label,
  className = "",
  ...props
}: ComponentProps<typeof Button> & { label: string }) {
  return (
    <Button
      variant="secondary"
      className={`cl-icon ${className}`.trim()}
      aria-label={label}
      title={label}
      {...props}
    />
  );
}

export function Toggle({
  label,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="cl-toggle"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      {label}
      <span aria-hidden />
    </button>
  );
}

export function Field({
  label,
  error,
  hint,
  id,
  className = "",
  ...props
}: ComponentProps<"input"> & { label: string; error?: string; hint?: string }) {
  const unique = useId(),
    fid = id ?? unique;
  return (
    <div className="cl-field">
      <label htmlFor={fid}>{label}</label>
      <input
        id={fid}
        className={`cl-input ${className}`.trim()}
        aria-invalid={!!error}
        aria-describedby={hint || error ? fid + "-info" : undefined}
        {...props}
      />
      {(error || hint) && (
        <span id={fid + "-info"} role={error ? "alert" : undefined}>
          {error || hint}
        </span>
      )}
    </div>
  );
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label?: string; icon?: ReactNode }[];
  onChange: (val: T) => void;
}) {
  const groupRef = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(
    null,
  );
  const measure = useCallback(() => {
    const group = groupRef.current;
    if (!group) return;
    const active = group.querySelector<HTMLButtonElement>(
      'button[aria-pressed="true"]',
    );
    if (!active) return;
    setThumb({ left: active.offsetLeft, width: active.offsetWidth });
  }, []);

  useLayoutEffect(() => {
    measure();
  }, [measure, value, options.length]);

  useEffect(() => {
    const group = groupRef.current;
    if (!group || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(group);
    return () => observer.disconnect();
  }, [measure]);

  return (
    <div
      ref={groupRef}
      className="cl-segmented"
      role="group"
      aria-label={label}
      data-ready={thumb ? "true" : "false"}
    >
      {thumb && (
        <span
          aria-hidden
          className="cl-thumb"
          style={{
            width: thumb.width,
            transform: `translate3d(${thumb.left}px, 0, 0)`,
          }}
        />
      )}
      {options.map((option) => (
        <button
          type="button"
          key={option.value}
          title={option.label ?? option.value}
          aria-label={option.label ?? option.value}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.icon ?? option.label ?? option.value}
        </button>
      ))}
    </div>
  );
}

export function Dialog({
  title,
  children,
  onDismiss,
}: {
  title: string;
  children: ReactNode;
  onDismiss: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    id = useId();
  useLayoutEffect(() => {
    const el = ref.current!;
    const trigger = document.activeElement;
    if (!el.open) el.showModal();
    return () => {
      el.close();
      if (trigger instanceof HTMLElement)
        trigger.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={glass("frosted") + " cl-dialog"}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onDismiss();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onDismiss();
      }}
    >
      <div>
        <header>
          <h2 id={id}>{title}</h2>
          <IconButton variant="ghost" label="Close" onClick={onDismiss}>
            <X size={19} />
          </IconButton>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export const tones = [
  "blue",
  "mint",
  "rose",
  "iris",
  "gold",
  "sky",
  "peach",
  "slate",
] as const;
export type Person = {
  name: string;
  tone: (typeof tones)[number];
  status: "Speaking" | "Muted" | "Online" | "Away";
};

export function Avatar({ person }: { person: Person }) {
  const { name, tone, status } = person;
  return (
    <span
      className="cl-avatar"
      role="img"
      aria-label={name + ", " + status}
      data-tone={tone}
      data-status={status}
    >
      {[...name][0] ?? ""}
      <span aria-hidden>
        {status === "Muted" ? (
          <MicOff size={11} />
        ) : status === "Speaking" ? (
          <AudioLines size={12} />
        ) : null}
      </span>
    </span>
  );
}

export function Formula({
  tex,
  display = false,
}: {
  tex: string;
  display?: boolean;
}) {
  const markup = katex.renderToString(tex, {
    displayMode: display,
    trust: false,
    throwOnError: false,
    maxExpand: 500,
    maxSize: 12,
  });
  return (
    <span
      className={display ? "cl-equation" : undefined}
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
}

export function Confidence({
  value,
  onChange,
  labels,
}: {
  value: number | null;
  onChange: (level: number) => void;
  labels?: { legend?: string; low?: string; high?: string };
}) {
  const name = useId();
  return (
    <fieldset className="cl-confidence">
      <legend>{labels?.legend ?? "How confident are you?"}</legend>
      <div className="cl-confidence-scale">
        {[1, 2, 3, 4, 5].map((level) => (
          <label key={level}>
            <input
              type="radio"
              name={name}
              checked={value === level}
              value={level}
              onChange={() => onChange(level)}
            />
            <span>{level}</span>
          </label>
        ))}
      </div>
      <div className="cl-confidence-ends">
        <span>{labels?.low ?? "Unsure"}</span>
        <span>{labels?.high ?? "Very sure"}</span>
      </div>
    </fieldset>
  );
}

const checks = [
  ["Got it", Check],
  ["Still fuzzy", CircleHelp],
  ["Need another example", Lightbulb],
] as const;
export type CheckIn = (typeof checks)[number][0];

export function Comprehension({
  value,
  onChange,
  disabled = false,
  labels,
}: {
  value: CheckIn | null;
  onChange: (choice: CheckIn) => void;
  disabled?: boolean;
  labels?: { group?: string; choices?: Record<CheckIn, string> };
}) {
  return (
    <div
      role="group"
      aria-label={labels?.group ?? "Understanding"}
      className="cl-row"
    >
      {checks.map(([name, Icon]) => (
        <Button
          key={name}
          disabled={disabled}
          variant={value === name ? "primary" : "secondary"}
          aria-pressed={value === name}
          onClick={() => onChange(name)}
        >
          <Icon size={17} />
          {labels?.choices?.[name] ?? name}
        </Button>
      ))}
    </div>
  );
}

export function PrivateAnswer({
  label,
  hint,
  ...props
}: ComponentProps<"textarea"> & { label?: string; hint?: string }) {
  return (
    <label className="cl-field">
      <span className="cl-private-label">
        <LockKeyhole size={15} />
        {label ?? "Private answer"}
      </span>
      <textarea {...props} className="cl-input" />
      {hint !== "" && (
        <span>
          {hint ?? "Only you and the AI can see this answer before discussion."}
        </span>
      )}
    </label>
  );
}

export function VoiceBar({
  connected,
  muted,
  transcribing,
  onJoin,
  onMute,
  onTranscript,
  trailing,
  labels,
}: {
  connected: boolean;
  muted: boolean;
  transcribing: boolean;
  onJoin: () => void;
  onMute: () => void;
  onTranscript: () => void;
  trailing?: ReactNode;
  labels?: {
    join?: string;
    leave?: string;
    mute?: string;
    unmute?: string;
    transcriptionOn?: string;
    transcriptionOff?: string;
  };
}) {
  return (
    <div className={glass("clear") + " cl-voice cl-row"} {...specularProps()}>
      <div className="cl-voice-actions cl-row">
        {connected && (
          <IconButton
            variant={muted ? "danger" : "secondary"}
            label={
              muted
                ? (labels?.unmute ?? "Unmute microphone")
                : (labels?.mute ?? "Mute microphone")
            }
            aria-pressed={muted}
            onClick={onMute}
          >
            {muted ? <MicOff size={18} /> : <Mic size={18} />}
          </IconButton>
        )}
        <Button variant={connected ? "secondary" : "primary"} onClick={onJoin}>
          <Headphones size={17} />
          {connected
            ? (labels?.leave ?? "Leave voice")
            : (labels?.join ?? "Join voice")}
        </Button>
        <Button
          disabled={!connected}
          variant={transcribing ? "primary" : "ghost"}
          onClick={onTranscript}
          aria-pressed={transcribing}
        >
          <Captions size={18} />
          <span>
            {transcribing
              ? (labels?.transcriptionOn ?? "Transcription on")
              : (labels?.transcriptionOff ?? "Transcription off")}
          </span>
        </Button>
      </div>
      {trailing && (
        <>
          <span className="cl-voice-divider" aria-hidden />
          <div className="cl-voice-trailing">{trailing}</div>
        </>
      )}
    </div>
  );
}

export function Wordmark() {
  return <span className="cl-wordmark" role="img" aria-label="Colaminar" />;
}

export function Facilitator({
  thinking = false,
  label,
}: {
  thinking?: boolean;
  label?: string;
}) {
  return (
    <span className="cl-facilitator" role="status">
      <span aria-hidden className="cl-orb" data-thinking={thinking} />
      {label ?? (thinking ? "AI is thinking…" : "AI facilitator")}
    </span>
  );
}

export function Notification({
  text,
  onDismiss,
}: {
  text: string;
  onDismiss: () => void;
}) {
  return (
    <div className="cl-notice" role="status">
      {text && (
        <div className={glass("frosted") + " cl-row"}>
          <span className="cl-notice-icon" aria-hidden>
            <Check size={15} />
          </span>
          <span>{text}</span>
          <IconButton label="Dismiss" variant="ghost" onClick={onDismiss}>
            <X size={15} />
          </IconButton>
        </div>
      )}
    </div>
  );
}
