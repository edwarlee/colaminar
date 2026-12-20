# Colaminar design system

Colaminar is a university study room. A student answers privately, compares reasoning with peers and keeps a Session Memory. Make the problem easy to read, the speaker easy to find and the next step obvious. The home page turns the bands in the Colaminar mark into a moving sculpture. In study, space goes to the question and the people.

## Palette and type

Use the [tokens](src/design/tokens.css). Orbit is the default for new visitors. It pairs warm paper `--canvas` #FAF8F2, ivory `--panel` #FFFEFA, deep ink #121637 and ultramarine `--accent` #3636ED. Orange marks the active step on the dark study rail. Dark mode pairs a midnight canvas #0C0E20 with #181B35 pages. Use `--active` for selected text and links. Respect saved choices across all eight themes and light, dark and system modes. Pair success, warning and danger with text or an icon. Keep a stable tone per student and never encode their understanding by avatar color.

Use the custom [wordmark](public/design/colaminar-light.svg) unchanged. Newsreader Variable gives the home display, page titles and questions a bookish rhythm. Use Instrument Sans Variable for the body, section labels, forms and tools. Set the home display up to 162 px with italic emphasis, page titles at 32–46 px, concept titles at 26–34 px, body at 16 px, controls at 14–16 px and supporting labels at 13–14 px. Use tabular numbers for measured data, monospace for room codes, KaTeX for equations. Left align prose, aim for 65–70 characters per line and prefer sentence case.

## Structure

- Lay out on a 4 px scale with 8–12 px within a group, 16–24 px between groups and 32–48 px across sections. Use 8 px corners on controls, 12–16 px for sheets and overlays. Use fine `--line` rules to group related rows. Prefer flat surfaces with a clear edge. Reserve stronger elevation for temporary overlays.
- Keep the masthead in a single horizontal band. Wordmark returns home, signed-in destinations carry current-page state, and language and appearance follow the account tools. Collapse secondary navigation on compact displays. Keep the footer reachable for legal, deployment and version details.
- Keep **Create a room** and **View AI usage** together in the first viewport, followed by the join form and solo action. Put the demo below these controls on phones. The cobalt opening and closing sections share the same ink field. Keep the orbital lines clear of copy and controls. Follow the three study steps with a real conversation, editable session settings and a shortcut to the materials picker. Use one sheet for a form, with labels above inputs, descriptions adjacent, errors at the source and one primary submit action.
- In group study, set a bright paper stage between quiet participants and conversation. Show the session problem track separately from phase and check-in progress. Keep private work and AI feedback distinct from group notes. Retain the speaker, voice and transcription states and support resizable conversation. Fold the roster on small screens and reserve actual dock height for voice and chat. Keep long equations and tables scrollable within their column.
- Memory follows a worked solution with personal feedback separate from the group's record. Settings, archives and legal copy use short sections and aligned rows. Empty screens should offer an immediate way forward.

## Controls and feedback

Use [shared controls](src/design/components.tsx) and Lucide line icons at 16–20 px with a 1.75 stroke. Use filled primary, outlined secondary and quiet ghost actions. Keep a persistent label on inputs, and provide accessible names for icon actions. Aim for 40–48 px targets. Use a native dialog for confirmations, with Escape and focus restoration, and a popover for local choices. Announce short confirmations politely and failures as alerts with a recovery action.

Use 120 ms press feedback and 200 ms reveals. Move a selection indicator or reveal a changed state while keeping the current task stationary. The WebGL mark reacts to the pointer and scrolling, then stops rendering at rest or offscreen. Use the vector mark when WebGL is unavailable. The tour follows scrolling and offers direct chapter selection and a keyboard-accessible full-size view. Reduced motion and short windows keep all chapters accessible through the same buttons. Honor reduced transparency, visible keyboard focus, 4.5:1 normal text and 3:1 large text contrast. Test narrow widths, translated strings, keyboard-only use and both schemes.

## Verification

[Light home](docs/design/day.png) · [Dark home](docs/design/night.png) · [Desktop study](docs/study-room.png) · [Mobile home](docs/design/mobile.png)

These Chrome captures use Orbit and English. The study screenshot and the three [tour frames](public/tour) come from sessions with live Nebius responses. Refresh these frames from the demo at 1440 × 900 when the study layout changes. The separate [conversation example](public/tour/notebook.webp) is a 2× capture of the real chat panel in a local group room. Three test guests supplied the messages. Keep the equations, quoted reply and composer legible. Use test participants and lossless WebP. Check the study view at 1440, 1280, 768 and 390 px, with the conversation both open and closed. A saved check-in should reveal the next action without moving the page during an autosave.

The [interactive reference](src/app/design-system/page.tsx) is isolated from real rooms. Run `npm run check` for TypeScript, unit checks, local database and provider simulations, a production build and browser tests. The [codebase map](docs/codebase.md) links each workflow to its owning source.
