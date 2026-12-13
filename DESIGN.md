# Colaminar design system

[Light preview](docs/design/day.png) · [Dark preview](docs/design/night.png) · [Mobile preview](docs/design/mobile.png)

The [interactive reference](src/app/design-system/page.tsx) lives at `/design-system`. Run `npm ci` on a fresh checkout, then `npm run dev` and open [the reference](http://localhost:3000/design-system) on the default port. The root route opens the study app.

## How to explore

- Pick a theme in the upper right. Light, Dark and System work with all six themes. The first visit uses Aurora and the device appearance.
- Open a material to see its purpose and blur. Select a swatch to copy its hex value. In Colors, select a semantic row to copy the CSS variable.
- Choose a font weight to change the specimen. Typography also includes a rendered equation.
- In Participants, select a speaker or join simulated voice. In Study tools, enter an answer and set confidence to enable private submission.
- Preferences lets you reduce motion and transparency. Only appearance choices persist in browser storage. The examples have no room, account, microphone, transcription or AI connection.

## Design direction

The room belongs to the students. Make the current speaker, current question and next action easy to find. Keep AI coaching close to the question and visually secondary to the peer explaining it. Use the same positions for voice controls and conversation as the activity changes.

The [symbol](public/design/colaminar.svg) pairs with custom upright sans lettering. The round single-storey “a”, curved foot on the “l” and shaped dot on the “i” echo the four currents. Use the symbol at 24 px or larger for navigation. Leave a quarter of its width clear on each side. Use `Wordmark` for the full logo in the interface. Keep the original proportions and spacing. The facilitator uses a smaller, distinct glass sphere.

For use outside the app, download the [logo for light backgrounds](public/design/colaminar-light.svg) or [logo for dark backgrounds](public/design/colaminar-dark.svg). Both files include the lettering as vector paths.

Keep the wallpaper visible at the edges and between surfaces. A reading surface can hold a whole activity. Adding a separate panel around every paragraph, chat message or button makes it harder to follow the discussion. The reference sidebar and specimen grid belong only to the reference.

## Materials

| Material | Blur | Placement | Content |
| --- | ---: | --- | --- |
| Clear | 9 px | Floating voice controls | Short controls with their own contrast |
| Frosted | 26 px | Roster, navigation, conversation | Names, messages, brief choices |
| Reading | 38 px | Study stage, Memory, dialogs | Long text, equations, private work |

Apply `glass("reading")` or another material to the surface. Set padding and layout at the call site. Surfaces use a fine top highlight, softer lower edge and diffuse shadow. Keep active blur layers separate where possible. If blur is unavailable or transparency is reduced, the surface falls back to the panel color.

## Color

[Tokens](src/design/tokens.css) define the live values. Use semantic roles in product screens. A student should still recognize their own color when their environment changes.

| Role | Light Aurora | Dark Aurora | Purpose |
| --- | --- | --- | --- |
| `--ink` | #111D39 | #F6F9FF | Primary text |
| `--muted` | #40516D | #C3CFE8 | Supporting text |
| `--panel` | #F4F8FF | #19243D | Solid fallback |
| `--accent` | #2859EA | #2859EA | Primary action fill with white text |
| `--active` | #1445CC | #A8CEFF | Selected controls and links |
| `--focus` | #1945B8 | #8FDFFF | Keyboard focus |

Ocean, Sky, Mint, Iris, Rose and Honey form the reference palette. Reserve `--success`, `--warning` and `--danger` for outcomes. Pair each state with text or an icon. Give each student a stable tone for the session, including after a reconnect. Never use a student's color to signal whether their answer was correct.

Aurora, Abyss, Iris, Dawn, Glacier and Monochrome share the [same flowing backdrop](src/design/appearance.tsx). Broad, overlapping color bands drift over a soft gradient. Keep the bands free of strokes and blur their edges before layering controls. Theme changes adjust the hue of the background and interface tokens. Participant colors and status indicators stay distinct.

## Type and layout

Use Newsreader (`--font-heading`) for page, section and dialog titles. Use Instrument Sans (`--font`) for body text, navigation, fields, actions and small labels. Both variable families are bundled locally. Use sentence case. Align prompts, messages and explanations to the left. Keep prose within 72 characters per line where possible. Center a standalone equation or a single compact group of controls. Use the KaTeX-backed `Formula` component for mathematical notation.

| Role | Size | Weight |
| --- | ---: | ---: |
| Display | 36–56 px | 480 |
| Heading | 26 px | 530 |
| Title | 20 px | 530 |
| Body | 16 px | 400–450 |
| Label | 14 px | 500–560 |
| Caption | 13 px | 450–500 |

Use the 4 px spacing scale. Start at 8 px between an icon and label, 12 px between controls, 16–24 px between groups and 32–48 px between sections. Corners step from 10 to 14 to 20 to 26 px as surfaces grow. Reserve circles and capsules for avatars, icon actions, switches and compact toolbars. Use Lucide line icons at 18–20 px with a 1.8 stroke. Supply an accessible name for every icon action.

On wide screens, keep the study activity and chat visible together. On narrow screens, preserve the current question and make conversation one action away. Let controls wrap. Give long formulas their own horizontal scroll area. Check focus order, large text and the on-screen keyboard before integrating live forms.

## Interaction rules

- Give the current activity one clear primary action. Put destructive actions behind an explicit confirmation.
- Keep a student's private response separate from chat. Show submission counts without exposing drafts. The dark and light versions of the study stage use the same structure.
- Joining voice and enabling transcription require separate choices. Show the microphone state and transcription state together. Keep the consent prompt explicit. The preview resets transcription on leaving voice. Show model download progress next to the voice controls. Never show transcripts or another student's evaluation in the room.
- Private evaluations use plain text labels, never outcome colors. A speaking-share bar repeats a value that is always written next to it. Its fill (`#1445CC` light, `#5A8BFF` dark) passes contrast on the panel in both modes.
- Confirm successful changes briefly. Put validation errors beside the field and tell the student how to correct them.
- Use 120 ms for a press, 240 ms for a reveal and the 360 ms critically damped spring for controls that move between positions. Wallpaper motion takes 70 seconds per pass. Pass `paused` to `Wallpaper` during private work. Respect device and browser preferences for reduced effects. Keep labels visible when motion stops.
- Keep the question still during phase changes. Introduce the new problem with a sweep of light, bring the speaker in from the roster side and reveal private feedback in place. The lens marks the start and end of the session. See [study motion](src/product/motion.css).

## Implementation

[PLAN.md](PLAN.md) owns product behavior and permissions. The reference uses sample data. Keep application logic in the owning route or feature and pass state and callbacks into the shared components.

| Source | Responsibility |
| --- | --- |
| [tokens.css](src/design/tokens.css) | Color, type, spacing, surface, motion and preference rules |
| [appearance.tsx](src/design/appearance.tsx) | Appearance provider, preference hook and wallpaper |
| [AppearanceControls.tsx](src/design/AppearanceControls.tsx) | Theme picker and appearance control |
| [components.tsx](src/design/components.tsx) | Buttons, fields, selectors, dialogs, notifications, identity, math, participants, voice and study controls |
| [components.css](src/design/components.css) | Shared component styles with the `cl-` prefix |
| [showcase](src/showcase) | Reference navigation and local examples with the `ds-` prefix |

The root layout already installs the provider, fonts and global styles. Import the shared components directly. Here is a controlled answer group.

```tsx
"use client";
import { useState } from "react";
import { Button, Confidence, PrivateAnswer, glass } from "@/design/components";

export function AnswerGroup({
  onSubmit,
}: {
  onSubmit: (answer: string, level: number) => void;
}) {
  const [answer, setAnswer] = useState("");
  const [level, setLevel] = useState<number | null>(null);
  return (
    <section className={glass("reading")} style={{ padding: "var(--space-6)", display: "grid", gap: "var(--space-4)" }}>
      <PrivateAnswer value={answer} onChange={(e) => setAnswer(e.target.value)} />
      <Confidence value={level} onChange={setLevel} />
      <Button
        disabled={!answer.trim() || level === null}
        onClick={() => level !== null && onSubmit(answer.trim(), level)}
      >
        Submit privately
      </Button>
    </section>
  );
}
```

## Verification

Run `npm run typecheck`, `npm run build` and `npm test`. The [Playwright suite](tests/design.spec.ts) uses installed Google Chrome and starts an isolated local server on port 3212. It checks interaction states, equation output, saved appearance, computed glass filters, section widths and automated accessibility checks on the overview in both modes. Review the glass over bright wallpaper manually too. Automated checks cannot assess every translucent combination.
