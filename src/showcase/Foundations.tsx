import { useId, useState, useEffect } from "react";
import { ArrowUpRight, Copy, Download, Check, Play } from "lucide-react";
import { useAppearance, specularProps } from "@/design/appearance";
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
    usage: "Floating docks and entry",
    desc: "Floating functional Liquid Glass for compact voice docks, Home entry consoles and short controls over the sculptural laminar backdrop.",
    colors: ["#16dbff", "#4564ff"],
  },
  {
    id: "frosted",
    name: "Frosted",
    usage: "Navigation and overlays",
    desc: "Regular Liquid Glass for floating navigation capsules, room strips, popovers, dialogs and mobile drawers with Fresnel specular edges.",
    colors: ["#638aff", "#a455ff"],
  },
  {
    id: "reading",
    name: "Reading",
    usage: "Study stage and Memory",
    desc: "Architectural reading surface for long prose, equations, private answers, roster, chat and Memories. Calm high contrast with subtle edge transmission.",
    colors: ["#42d6ce", "#328dd9"],
  },
] as const;

function Sheets({ index }: { index: number }) {
  const uid = useId().replaceAll(":", ""),
    [a, b] = samples[index].colors;
  const path =
    "M17 53 Q5 47 17 41 L86 10 Q100 4 114 10 L183 41 Q195 47 183 53 L114 85 Q100 91 86 85Z";
  return (
    <svg className="ds-sheet" aria-hidden viewBox="0 0 200 142" fill="none">
      <defs>
        <linearGradient id={uid + "face"} x1="0" x2="1" y1=".1" y2=".84">
          <stop stopColor="white" stopOpacity=".93" />
          <stop offset=".31" stopColor={a} stopOpacity=".4" />
          <stop offset=".72" stopColor={b} stopOpacity=".68" />
          <stop offset="1" stopColor="white" />
        </linearGradient>
        <linearGradient id={uid + "rim"}>
          <stop stopColor={b} />
          <stop offset=".025" stopColor="#fff" />
          <stop offset=".09" stopColor={a} />
          <stop offset=".39" stopColor={b} />
          <stop offset=".47" stopColor={a} />
          <stop offset=".5" stopColor="white" />
          <stop offset=".57" stopColor={a} />
          <stop offset=".84" stopColor={b} />
          <stop offset=".985" stopColor="white" />
          <stop offset="1" stopColor={b} />
        </linearGradient>
        <linearGradient id={uid + "light"} x1=".12" x2=".92" y1=".8" y2=".04">
          <stop stopColor="white" stopOpacity=".12" />
          <stop offset=".42" stopColor="white" stopOpacity=".03" />
          <stop offset=".45" stopColor="white" stopOpacity=".33" />
          <stop offset=".64" stopColor="white" stopOpacity=".04" />
          <stop offset="1" stopColor="white" stopOpacity=".95" />
        </linearGradient>
      </defs>
      {Array.from({ length: index + 1 }, (_, i) => (
        <g key={i} transform={`translate(0 ${18 + index * 10 - i * 20})`}>
          <path
            d={path}
            transform="translate(0 11)"
            fill={b}
            opacity=".34"
            style={{ filter: "blur(9px)" }}
          />
          <path
            d="M11 47v5q0 4 6 7l69 32q14 6 28 0l69-32q6-3 6-7v-5L100 82Z"
            fill={`url(#${uid}rim)`}
            stroke="#fff9"
            strokeWidth=".8"
          />
          <path
            d={path}
            fill={`url(#${uid}face)`}
            stroke="white"
            strokeWidth="1.6"
          />
          <path d={path} fill="white" opacity={i * 0.26} />
          <path
            d={path}
            fill={`url(#${uid}light)`}
            stroke="white"
            strokeOpacity=".64"
            transform="translate(4 2) scale(.96)"
          />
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
              {...(id !== "reading" ? specularProps() : {})}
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
            Reserve this small glass sphere for AI cues. Students keep their own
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
          Buttons respond in 120 ms. Dialogs and reveals settle in 240 ms;
          segmented thumbs, switches and phase reveals settle on a 360 ms
          critically damped spring. The sculptural laminar backdrop drifts
          slowly over 64 seconds and pauses during private work.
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
            {[10, 14, 20, 26][i]} px
          </div>
        ))}
        <p>
          Leave fully rounded ends for compact toolbars, avatars and switches.
        </p>
      </Panel>
    </div>
  );
}
