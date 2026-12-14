# Colaminar design system (v2.0)

[Light preview](docs/design/day.png) · [Dark preview](docs/design/night.png) · [Mobile preview](docs/design/mobile.png)

The [interactive reference](src/app/design-system/page.tsx) lives at `/design-system`. Run `npm ci` on a fresh checkout, then `npm run dev` and open [the reference](http://localhost:3000/design-system) on the default port. The root route opens the study app.

## How to explore

- Pick a theme in the upper right. Light, Dark and System work with all six hand-calibrated themes. The first visit uses Aurora and the device appearance.
- Open a material to see its optical role and blur. Select a swatch to copy its hex value. In Colors, select a semantic row to copy the CSS variable.
- Choose a font weight to change the specimen. Typography also includes a rendered equation.
- In Participants, select a speaker or join simulated voice. In Study tools, enter an answer and set confidence to enable private submission.
- Preferences lets you reduce motion and transparency. Only appearance choices persist in browser storage. The examples have no room, account, microphone, transcription or AI connection.

## Design direction

Colaminar is a shared university seminar table: students think privately, spotlight one peer to teach aloud, and leave with a structured Session Memory. Keep the current speaker, active question, phase step and next action immediately legible. Keep AI coaching close to the question and visually secondary to the peer explaining it.

The [symbol](public/design/colaminar.svg) pairs with custom upright sans lettering. The round single-storey “a”, curved foot on the “l” and shaped dot on the “i” echo the four laminar currents. Use the symbol at 24 px or larger for navigation. Leave a quarter of its width clear on each side. Use `Wordmark` for the full logo in the interface. Keep the original proportions and spacing. The AI facilitator uses a calm, layered optical glass sphere (`cl-orb`) rather than a student avatar.

For use outside the app, download the [logo for light backgrounds](public/design/colaminar-light.svg) or [logo for dark backgrounds](public/design/colaminar-dark.svg). Both files include the lettering as vector paths.

Let the soft diffused atmospheric field breathe openly behind floating controls and around margins, with no hard background rims behind text. Do not stack glass cards inside glass cards or box headlines that read cleaner directly on the calm backdrop.

## Two-layer Liquid Glass materials

Colaminar separates its interface into two distinct optical layers so glass carries hierarchy rather than noise:

1. **Floating functional layer (Liquid Glass):** Navigation capsules, theme/mode pills, the floating room strip, unified Voice & Language dock, Home entry console, popovers, dialogs, toast notices and mobile chat drawers. Built with pure multi-layer CSS optics (calibrated backdrop blur and saturation boost, masked directional Fresnel specular rims, inner thickness bevels, subtle pointer-reactive catchlights and top scroll-edge fades) so rendering stays identical across Chrome, Safari and Firefox.
2. **Architectural reading layer:** The Study Stage, equations, private answers, forms, desktop roster and conversation rails, Memory archive and Learning profile. Crisp, high-legibility porcelain (light) and deep ink-sapphire (dark) sheets with subtle edge transmission so long reading and mathematical notation remain calm and distraction-free.

| Material | Layer | Blur | Placement | Content |
| --- | --- | ---: | --- | --- |
| Clear | Floating functional | 14 px | Voice & Language dock, Home entry console | Compact floating controls over the soft diffused backdrop |
| Frosted | Floating functional | 26 px | Top navigation pill, Appearance capsules, room strip, popovers, dialogs, notices, mobile chat | Navigation, overlays, menus and floating chrome |
| Reading | Architectural content | 10 px | Study Stage, desktop roster & chat, forms, Memory, Progress | Long prose, KaTeX equations, private work and archives |

Apply `glass("clear")`, `glass("frosted")` or `glass("reading")` to a surface, and attach `specularProps()` only to interactive floating Liquid Glass bars and capsules. If `backdrop-filter` is unavailable or `Reduce transparency` is active (`data-solid="true"` or `prefers-reduced-transparency: reduce`), every material falls back cleanly to the solid `--panel` token with a crisp hairline edge.

## Color

[Tokens](src/design/tokens.css) define live semantic values verified above WCAG AA (**≥ 4.9:1** on every theme accent with white labels, **≥ 7.5:1** muted text, **≥ 16:1** primary ink).

| Role | Light Aurora | Dark Aurora | Purpose |
| --- | --- | --- | --- |
| `--canvas` | #DCE8FC | #050B1D | Backdrop ground behind the diffused atmospheric field |
| `--ink` | #0D1730 | #F3F7FF | Primary reading and display text |
| `--muted` | #42526E | #AAB8D4 | Supporting labels and metadata |
| `--panel` | #F4F7FC | #121C33 | Solid fallback surface |
| `--accent` | #2151DE | #2E62F2 | Primary action fill with white text |
| `--active` | #1544C8 | #8FC0FF | Selected controls, links and active phase step |
| `--focus` | #1544C8 | #7DD3FC | Keyboard `:focus-visible` outline |

Ocean, Sky, Mint, Iris, Rose and Honey form the reference palette. Reserve `--success`, `--warning` and `--danger` for explicit states paired with text or an icon. Give each student a stable tone for the session, including after a reconnect. Never use a student’s tone to signal correctness.

Aurora, Abyss, Iris, Dawn, Glacier and Monochrome share the [soft diffused atmospheric backdrop](src/design/appearance.tsx) filtered per theme (`--wall-filter`) and paired with calibrated reading surfaces and accents.

## Type and layout

- **Newsreader Variable (`--font-heading`)** is reserved strictly for scholarly and editorial headings: Home display title, page/Memory titles, active concept headings and major section headings. It pairs naturally with KaTeX mathematical notation.
- **Instrument Sans Variable (`--font`)** carries body prose, buttons, forms, navigation, phase rails and all utility panel headers (`Students`, `Chat`, feedback labels). Use `font-variant-numeric: tabular-nums` on timers, counters and percentages.
- **Monospace (`--font-mono`)** is reserved strictly for 6-character room codes (`ABC123`).

Use sentence case. Avoid decorative middle-dot chains in headers and phase bars — prefer structured inline pills or sequential phase steps. Keep prose within 70 characters per line where possible and align prompts and explanations to the left.

| Role | Size | Weight |
| --- | ---: | ---: |
| Display | 40–64 px | 460 |
| Heading | 24–30 px | 520 |
| Title | 20 px | 520 |
| Body | 16 px | 400–450 |
| Label | 14 px | 520–580 |
| Caption | 13 px | 470–520 |

Use the 4 px spacing scale (`--space-1` through `--space-12`). Corners step from 10 to 14 to 20 to 26 px as surfaces grow; reserve capsules (`--round`) for floating chrome pills, switches, segmented controls, avatars and the floating Voice dock. Use Lucide line icons at 15–19 px with a 1.75 stroke and an accessible name for every icon action.

On wide screens, keep the roster, Study Stage and conversation visible together beneath the floating room strip, with the unified Voice & Language dock anchored below the stage. On narrow screens, show the roster in the lobby and collapse it under Room during study. Keep voice and chat in a bottom dock with its own space below the scroll area. Open conversation as a modal frosted sheet. Use plain text for topic and problem metadata, and reserve filled answer rows for interactive choices.

## Conversation

The shared notebook uses one reading surface, a Newsreader title and left-aligned Instrument Sans text. Consecutive notes from a student share an author line. Keep phase changes quieter than student names. Equations and tables scroll within their own bounds. Keep the composer available in both the rail and expanded reader.

The header currents echo the wordmark. A glint follows a send, and the currents move while a reply is arriving. Leave the resting notebook still and preserve the reader’s position when they scroll back.

## Interaction rules

- Give the current activity one clear primary action. Put destructive actions behind an explicit confirmation dialog.
- Show the 4-beat Feynman loop (`Concept`, `Private`, `Explain`, `Check-in`) and session problem track in the stage header during active concepts.
- Keep a student’s private response separate from chat. Show submission counts without exposing drafts. Elevate the peer explainer during `PEER_EXPLAIN` while keeping AI coaching cues visually secondary.
- Joining voice and enabling transcription require separate choices. Keep the microphone state, transcription toggle, download status and speech language united in the floating Voice dock. Never show transcripts or another student’s evaluation in the room.
- Private evaluations use plain text labels, never outcome colors. Speaking-share meters always repeat a written value next to them (`#1544C8` light, `#6BA2FF` dark).
- Confirm successful changes briefly. Put validation errors beside the field and tell the student how to correct them.
- Use 120 ms for a press, 240 ms for reveals and the 360 ms critically damped spring (`--spring`) for controls that move between positions. Atmospheric backdrop drift runs over 70 seconds and pauses automatically during private work (`paused`), quieting ambient pointer light as well. Respect `prefers-reduced-motion`, `prefers-reduced-transparency` and in-app accessibility toggles.
- Keep the question still during phase changes. Introduce a new problem with a subtle light sweep, bring the peer speaker in from the roster side and reveal private feedback in place. The prismatic glass lens marks the start and end of the session. See [study motion](src/product/motion.css).

## Implementation

[PLAN.md](PLAN.md) owns product behavior and permissions. The reference uses sample data. Keep application logic in the owning route or feature and pass state and callbacks into the shared components.

| Source | Responsibility |
| --- | --- |
| [tokens.css](src/design/tokens.css) | Color, 6-theme calibration, Two-Layer Liquid Glass materials, typography, motion and fallback rules |
| [appearance.tsx](src/design/appearance.tsx) | Appearance provider, preference hook, pointer-specular helper and diffused `Wallpaper` |
| [AppearanceControls.tsx](src/design/AppearanceControls.tsx) | Floating Liquid Glass theme popover and Light/Dark/System capsule |
| [components.tsx](src/design/components.tsx) | Buttons, switches, fields, sliding-thumb segmented controls, dialogs, notices, avatars, math, voice dock and study controls |
| [components.css](src/design/components.css) | Shared component styles with the `cl-` prefix |
| [showcase](src/showcase) | Interactive v2.0 design system reference with the `ds-` prefix |

## Verification

Run `npm run check` (TypeScript, unit tests, DB/provider verification and the full Playwright suite across [design.spec.ts](tests/design.spec.ts) and [study.spec.ts](tests/study.spec.ts)). The design suite verifies computed material filters, 6-theme switching, reduced motion and transparency persistence, responsive layouts down to 320 px, font/logo rendering and automated WCAG 2.0/2.1 AA checks in both Light and Dark modes.
