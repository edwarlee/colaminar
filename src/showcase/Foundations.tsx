import { useState, useEffect } from "react";
import { ArrowUpRight, Copy, Download, Check, Play } from "lucide-react";
import { useAppearance } from "@/design/appearance";
import {
  Button,
  Dialog,
  Formula,
  Toggle,
  glass,
  Facilitator,
  Wordmark,
} from "@/design/components";
import { Panel } from "./Panel";
import type { Page } from "./pages";

const samples = [
  {
    id: "clear",
    name: "Clear",
    usage: "Floating docks and controls",
    desc: "Light transmission keeps the voice dock legible over a moving page.",
  },
  {
    id: "frosted",
    name: "Frosted",
    usage: "Popovers and dialogs",
    desc: "A nearly opaque panel with a deeper shadow separates a temporary choice from the page beneath.",
  },
  {
    id: "reading",
    name: "Reading",
    usage: "Study stage and Memory",
    desc: "An opaque background and a fine edge keep questions and equations easy to read. Only the reference sample previews blur on this material.",
  },
] as const;

function Sheets({ index }: { index: number }) {
  return (
    <svg className="ds-sheet" aria-hidden viewBox="0 0 200 142" fill="none">
      {Array.from({ length: index + 1 }, (_, i) => (
        <g key={i} transform={`translate(0 ${(index - 2 * i) * 16})`}>
          <path
            d="M10 71L100 24L190 71L100 118Z"
            fill={["#c3e2ff", "#ffc48a", "#c6d0ff"][index]}
            stroke="#243e9b"
          />
          {Array.from({ length: 13 }, (_, j) => (
            <path
              key={j}
              transform={`translate(${16 + j * 6.5} ${74 + j * 3.4})`}
              d="M0 0Q28 0 44 -24T89 -47"
              stroke="#243e9b"
              strokeWidth=".9"
            />
          ))}
        </g>
      ))}
    </svg>
  );
}
export function Materials({ detail = false }: { detail?: boolean }) {
  const [chosen, setChosen] = useState<number | null>(null);
  const item = chosen === null ? null : samples[chosen];
  return (
    <>
      <section className="ds-materials">
        {!detail && <h2>Glass materials</h2>}
        <div className="ds-trio">
          {samples.map(({ name, usage, id }, index) => (
            <button
              key={id}
              onClick={() => setChosen(index)}
              className={glass(id) + " ds-sample"}
            >
              <Sheets index={index} />
              <span>
                <strong>{name}</strong>
                <small>{usage}</small>
              </span>
              <ArrowUpRight size={19} />
            </button>
          ))}
        </div>
      </section>
      {detail && (
        <Panel title="Surface tokens">
          {samples.map((s) => (
            <div key={s.id} className="ds-spec">
              <h3>{s.name}</h3>
              <p>{s.desc}</p>
              <p>
                --fill-{s.id} / --blur-{s.id}
              </p>
            </div>
          ))}
        </Panel>
      )}
      {item && (
        <Dialog title={item.name + " glass"} onDismiss={() => setChosen(null)}>
          <Sheets index={chosen!} />
          <p>{item.desc}</p>
          <strong>
            Backdrop blur{" "}
            {getComputedStyle(document.documentElement).getPropertyValue(
              "--blur-" + item.id,
            )}
          </strong>
          <a href="#glass-materials" onClick={() => setChosen(null)}>
            View material tokens
          </a>
        </Dialog>
      )}
    </>
  );
}

type CopyText = (value: string) => void;
const palette = ["Ocean", "Sky", "Mint", "Iris", "Rose", "Honey"];
export function Colors({
  copy,
  detail = false,
}: {
  copy: CopyText;
  detail?: boolean;
}) {
  const [values, setValues] = useState<string[]>([]);
  useEffect(() => {
    const style = getComputedStyle(document.documentElement);
    setValues(
      palette.map((name) =>
        style
          .getPropertyValue("--" + name.toLowerCase())
          .trim()
          .toUpperCase(),
      ),
    );
  }, []);
  return (
    <Panel title="Color palette" link={!detail ? "Colors" : undefined}>
      <div className="ds-palette">
        {palette.map((name, i) => (
          <button
            type="button"
            key={name}
            title={values[i] ? "Copy " + values[i] : name}
            onClick={() => values[i] && copy(values[i])}
          >
            <span
              style={{ backgroundColor: "var(--" + name.toLowerCase() + ")" }}
            >
              <Copy size={18} />
            </span>
            {name}
            {detail && <small>{values[i]}</small>}
          </button>
        ))}
      </div>
    </Panel>
  );
}
function Tokens({ names, copy }: { names: string[]; copy: CopyText }) {
  const [values, setValues] = useState<string[]>([]);
  const { prefs, dark } = useAppearance();
  useEffect(() => {
    const style = getComputedStyle(document.documentElement);
    const probe = document.createElement("span");
    document.body.append(probe);
    setValues(
      names.map((n) => {
        probe.style.color = style.getPropertyValue("--" + n);
        const resolved = getComputedStyle(probe).color;
        const nums = resolved.match(/[\d.]+/g);
        if (!nums || nums.length < 3) return resolved;
        // Browser-resolved color-mix() uses fractional channels. rgb() uses bytes.
        const fraction = resolved.startsWith("color(srgb");
        return (
          "#" +
          nums
            .map((s, i) =>
              Math.round(Number(s) * (fraction || i === 3 ? 255 : 1))
                .toString(16)
                .padStart(2, "0"),
            )
            .join("")
            .toUpperCase()
        );
      }),
    );
    probe.remove();
  }, [names, prefs, dark]);
  return (
    <div>
      {names.map((n, i) => (
        <button
          key={n}
          className="ds-token"
          onClick={() => copy("var(--" + n + ")")}
        >
          <span style={{ background: "var(--" + n + ")" }} />
          --{n}
          <small>{values[i]}</small>
          <Copy size={15} />
        </button>
      ))}
    </div>
  );
}
const scale = ["Display", "Heading", "Title", "Body", "Label", "Caption"];
export function Typography({ detail = false }: { detail?: boolean }) {
  const [weight, setWeight] = useState(500);
  return (
    <Panel title="Typography" link={!detail ? "Typography" : undefined}>
      <div className="ds-type">
        <span style={{ fontWeight: weight }}>Aa</span>
        <div>
          <h3 style={{ fontWeight: weight }}>Newsreader</h3>
          <p style={{ fontWeight: weight }}>Instrument Sans</p>
          <div className="ds-weights">
            {["Regular", "Medium", "Semibold"].map((name, i) => (
              <button
                key={name}
                style={{ fontWeight: i * 100 + 400 }}
                aria-pressed={weight === i * 100 + 400}
                onClick={() => setWeight(i * 100 + 400)}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
      </div>
      {detail && (
        <>
          {scale.map((name, i) => (
            <div className="ds-type-row" key={name}>
              <span
                style={{
                  fontSize: "var(--" + name.toLowerCase() + ")",
                  fontFamily: i < 3 ? "var(--font-heading)" : "var(--font)",
                  fontWeight:
                    i === 0
                      ? "var(--weight-display)"
                      : i < 3
                        ? "var(--weight-heading)"
                        : 450,
                }}
              >
                {name}
              </span>
              <span>{["40–64", "24–30", "20", "16", "14", "13"][i]} px</span>
            </div>
          ))}
          <div className={glass("reading") + " ds-equation"}>
            For a nonzero eigenvector <Formula tex="v" />, the matrix acts by
            scalar multiplication.
            <Formula display tex="Av = \lambda v" />
          </div>
        </>
      )}
    </Panel>
  );
}

export function Foundation({ page, copy }: { page: Page; copy: CopyText }) {
  const { prefs, update, dark } = useAppearance();
  const [play, setPlay] = useState(0);
  if (page === "Glass materials") return <Materials detail />;
  if (page === "Colors")
    return (
      <>
        <Colors copy={copy} detail />
        <Panel title="Semantic colors">
          <p>
            Choose a token to copy its CSS variable. Values follow the
            appearance selected above.
          </p>
          <Tokens
            names={[
              "canvas",
              "panel",
              "ink",
              "muted",
              "accent",
              "active",
              "success",
              "warning",
              "danger",
              "focus",
              "fill-clear",
              "fill-frosted",
              "fill-reading",
            ]}
            copy={copy}
          />
        </Panel>
      </>
    );
  if (page === "Typography") return <Typography detail />;
  if (page === "Brand")
    return (
      <>
        <Panel title="Wordmark">
          <div className="ds-lockup">
            <Wordmark />
          </div>
          <p>
            The upright letters echo the curves of the symbol. Leave at least a
            quarter of the symbol’s width clear on every side.
          </p>
          <div className="cl-row">
            <a
              className="cl-button cl-secondary"
              download
              href={
                dark
                  ? "/design/colaminar-dark.svg"
                  : "/design/colaminar-light.svg"
              }
            >
              <Download size={18} />
              Logo for {dark ? "dark" : "light"} backgrounds
            </a>
            <a
              className="cl-button cl-ghost"
              download
              href="/design/colaminar.svg"
            >
              <Download size={18} />
              Symbol only
            </a>
          </div>
        </Panel>
        <Panel title="Facilitator">
          <div className="cl-row">
            <Facilitator thinking={play > 0} />
            <Toggle
              label="Thinking"
              checked={play > 0}
              onChange={(v) => setPlay(v ? 1 : 0)}
            />
          </div>
          <p>
            Reserve the Colaminar symbol for AI cues. Students keep their own
            initials and colors.
          </p>
        </Panel>
      </>
    );
  if (page === "Motion")
    return (
      <Panel title="Interaction timing">
        <Toggle
          checked={prefs.still}
          label="Reduce motion"
          onChange={(still) => update({ still })}
        />
        <div className="cl-row">
          <Button onClick={() => setPlay(play + 1)}>
            <Play size={16} />
            Replay confirmation
          </Button>
          {play > 0 && (
            <div role="status" key={play} className="ds-demo cl-row">
              <Check size={18} />
              Answer submitted
            </div>
          )}
        </div>
        <p>
          Buttons respond in 120 ms. Reveals take 200 ms. Dialogs, switches and
          selection indicators settle in 260 ms. Reduce motion to skip these
          transitions.
        </p>
      </Panel>
    );
  return (
    <div className="ds-pair">
      <Panel title="Spacing">
        {[1, 2, 3, 4, 5, 6, 8, 12].map((n) => (
          <div className="ds-type-row" key={n}>
            <span>--space-{n}</span>
            <b
              style={{ width: n * 4, height: 12, background: "var(--accent)" }}
            />
            {n * 4} px
          </div>
        ))}
      </Panel>
      <Panel title="Corner radius">
        {["sm", "md", "lg", "xl"].map((s, i) => (
          <div key={s} className="ds-type-row">
            <span>--radius-{s}</span>
            <b
              style={{
                width: 68,
                height: 56,
                background: "var(--surface)",
                borderRadius: "var(--radius-" + s + ")",
              }}
            />
            {[8, 10, 14, 16][i]} px
          </div>
        ))}
        <p>
          Leave fully rounded ends for compact toolbars, avatars and switches.
        </p>
      </Panel>
    </div>
  );
}
