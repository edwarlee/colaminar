# Working on Colaminar

Start with [the codebase map](docs/codebase.md) to locate a feature and its tests. [README.md](README.md) describes local and connected setup. [PLAN.md](PLAN.md) covers product mechanics and future work. [DESIGN.md](DESIGN.md) owns the visual system.

- Pages in `src/app` compose the product screens in `src/product`. Reuse `src/design` controls and tokens. The `src/showcase` examples use simulated data.
- The API resolves identity and dispatches to `src/modules`. Keep room permissions, phase changes and private projections on the server. Shared input schemas and limits live in `src/lib`.
- For a room change, follow `room-commands.ts` → `session-engine/actions.ts` → the relevant handler → `snapshot.ts`. Update the codebase map when moving an entry point.
- `npm run test:unit` is the fast feedback loop. `npm run check` runs all local checks with no provider credentials. Live provider tests are separate.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
