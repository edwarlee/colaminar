"use client";
import {
  useLayoutEffect,
  useId,
  useRef,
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

export type Material = "clear" | "frosted" | "reading";
export function glass(material: Material) {
  return "cl-glass cl-" + material;
}
export function Button({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<"button"> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
}) {
  return (
    <button
      type="button"
      className={`cl-button cl-${variant} ${className}`}
      {...props}
    />
  );
}
export function IconButton({
  label,
  ...props
}: Omit<ComponentProps<typeof Button>, "className"> & { label: string }) {
  return (
    <Button
      variant="secondary"
      className="cl-icon"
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
      <span />
    </button>
  );
}
export function Field({
  label,
  error,
  hint,
  id,
  ...props
}: ComponentProps<"input"> & { label: string; error?: string; hint?: string }) {
  const unique = useId(),
    fid = id ?? unique;
  return (
    <div className="cl-field">
      <label htmlFor={fid}>{label}</label>
      <input
        id={fid}
        className="cl-input"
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
  return (
    <div
      className="cl-segmented"
      role="group"
      aria-label={label}
      style={{ gridTemplateColumns: "repeat(" + options.length + ", 1fr)" }}
    >
      <span
        className="cl-thumb"
        aria-hidden
        style={{
          transform:
            "translateX(" +
            options.findIndex((option) => option.value === value) * 100 +
            "%)",
        }}
      />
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
      className={glass("reading") + " cl-dialog"}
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
            <X size={20} />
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
      <span>
        {status === "Muted" ? (
          <MicOff size={12} />
        ) : status === "Speaking" ? (
          <AudioLines size={13} />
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
}: {
  value: number | null;
  onChange: (level: number) => void;
}) {
  const name = useId();
  return (
    <fieldset className="cl-confidence">
      <legend>How confident are you?</legend>
      <div>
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
      <div>
        <span>Unsure</span>
        <span>Very sure</span>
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
}: {
  value: CheckIn | null;
  onChange: (choice: CheckIn) => void;
  disabled?: boolean;
}) {
  return (
    <div role="group" aria-label="Understanding" className="cl-row">
      {checks.map(([name, Icon]) => (
        <Button
          key={name}
          disabled={disabled}
          variant={value === name ? "primary" : "secondary"}
          aria-pressed={value === name}
          onClick={() => onChange(name)}
        >
          <Icon size={17} />
          {name}
        </Button>
      ))}
    </div>
  );
}
export function PrivateAnswer(props: ComponentProps<"textarea">) {
  return (
    <label className="cl-field">
      <span className="cl-row">
        <LockKeyhole size={16} />
        Private answer
      </span>
      <textarea {...props} className="cl-input" />
      <span>Only you and the AI can see this answer before discussion.</span>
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
}: {
  connected: boolean;
  muted: boolean;
  transcribing: boolean;
  onJoin: () => void;
  onMute: () => void;
  onTranscript: () => void;
}) {
  return (
    <div className={glass("clear") + " cl-voice cl-row"}>
      {connected && (
        <IconButton
          label={muted ? "Unmute microphone" : "Mute microphone"}
          aria-pressed={muted}
          onClick={onMute}
        >
          {muted ? <MicOff size={19} /> : <Mic size={19} />}
        </IconButton>
      )}
      <Button variant={connected ? "secondary" : "primary"} onClick={onJoin}>
        <Headphones size={18} />
        {connected ? "Leave voice" : "Join voice"}
      </Button>
      <Button
        disabled={!connected}
        variant={transcribing ? "primary" : "ghost"}
        onClick={onTranscript}
        aria-pressed={transcribing}
      >
        <Captions size={19} />
        {transcribing ? "Transcription on" : "Transcription off"}
      </Button>
    </div>
  );
}

export function Wordmark() {
  return <span className="cl-wordmark" role="img" aria-label="Colaminar" />;
}
export function Facilitator({ thinking = false }: { thinking?: boolean }) {
  return (
    <span className="cl-facilitator" role="status">
      <span aria-hidden className="cl-orb" data-thinking={thinking} />
      {thinking ? "AI is thinking…" : "AI facilitator"}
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
        <div className={glass("reading") + " cl-row"}>
          <Check size={18} />
          {text}
          <IconButton label="Dismiss" variant="ghost" onClick={onDismiss}>
            <X size={16} />
          </IconButton>
        </div>
      )}
    </div>
  );
}
