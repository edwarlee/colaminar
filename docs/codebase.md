# Colaminar codebase map

Use this page to find the owner of a change. [README](../README.md) covers setup, [PLAN](../PLAN.md) describes the product and roadmap, and [DESIGN](../DESIGN.md) defines the visual system. The paths below describe the implementation that runs today.

## Where to make a change

| Change | Start here | Also check |
| --- | --- | --- |
| Home, join code or creation form | [Home and NewRoom](../src/product/start.tsx) | [Room creation, PDF extraction and joining](../src/modules/session-engine/rooms.ts) |
| App navigation, notices or loading state | [Shell](../src/product/shell.tsx) | [Product layout](../src/product/product.css) |
| Colors, materials, type or motion | [Design tokens](../src/design/tokens.css) | [Appearance](../src/design/appearance.tsx) and [shared controls](../src/design/components.tsx) |
| Room layout or roster | [StudyRoom](../src/product/room/StudyRoom.tsx) | [Participants](../src/product/room/Participants.tsx) and [room snapshot](../src/modules/session-engine/snapshot.ts) |
| Question, private answer or check-in | [StudyStage](../src/product/room/StudyStage.tsx) | [Submission transaction](../src/modules/session-engine/submissions.ts) |
| Phase order, host or explainer permissions | [nextStep and transitions](../src/modules/session-engine/phases.ts) | [Command dispatch and permissions](../src/modules/session-engine/actions.ts) |
| Chat, transcripts or AI nudges | [Conversation](../src/product/room/Conversation.tsx) | [Discussion context and streaming](../src/modules/session-engine/conversation.ts) |
| AI wording or model choice | [Prompts](../src/lib/ai/prompts.ts) | [Model selection and validation](../src/lib/ai/models.ts) |
| Practice mode, agenda or pairing | [Facilitator](../src/modules/session-engine/facilitator.ts) | [Structured output schemas](../src/lib/contracts.ts) |
| Mic, WebRTC or speech | [Voice controls](../src/product/room/VoiceControls.tsx) and [audio session](../src/product/room/audio-session.ts) | [Voice commands](../src/modules/session-engine/voice.ts) and [provider tokens](../src/modules/voice-tokens.ts) |
| Sign-in, guest claim or profile | [Auth](../src/product/account/Auth.tsx) and [Settings](../src/product/account/Settings.tsx) | [Identity](../src/modules/identity.ts) and [account updates and erasure](../src/modules/account.ts) |
| Memory content or access | [Synthesis](../src/modules/memory/synthesize.ts) | [Personalized reads](../src/modules/memory/archive.ts) and [Memory screens and download](../src/product/memory/) |
| Training consent and export | [Operator export](../src/modules/memory/export-training.ts) | [Consent changes](../src/modules/account.ts) and [entry rules](../src/modules/session-engine/rooms.ts) |
| Provider selection or schema | [Environment checks](../src/lib/config/server.ts) and [database connection](../src/db/index.ts) | [Drizzle schema](../src/db/schema.ts), [migrations](../drizzle/) and [Supabase setup](../scripts/supabase.sql) |

## Trace a private answer

1. In `StudyStage.tsx`, look for `PrivateSubmission`. The form holds the draft locally. Its parent keys the stage by phase and concept so ordinary room refreshes preserve the draft.
2. [useRoom](../src/product/room/use-room.ts) adds the version the student saw. [roomRequest](../src/product/room/requests.ts) puts the operation in the URL. [api](../src/product/client.ts) sends the request to `POST /api/rooms/{code}/answer`.
3. The [route handler](../src/app/api/%5B...path%5D/route.ts) resolves identity. `runRoomCommand` checks membership and validates the input with [roomCommand](../src/lib/room-commands.ts). The server checks the version before applying study actions.
4. `saveSubmission` locks the room while saving and counting answers. The last submission starts discussion. The host can also advance early. `advancePhase` calls the facilitator outside the transaction and compares the version again before publishing the spotlight. Evaluations stay on the private answer rows.
5. [Event writes](../src/modules/session-engine/store.ts) trigger Supabase refresh notifications. Clients fetch their own `roomSnapshot` on notification and also poll. Embedded mode uses polling alone. The room view contains submission counts, group mastery and the viewer's own status.

## Safe places to tweak

- **Limits and timing** live in [limits.ts](../src/lib/config/limits.ts). When changing the PDF cap, check the Supabase bucket limit too. When increasing room capacity, check the available avatar tones. The UI, storage and infrastructure have separate constraints.
- **New room operations** start in `room-commands.ts`. Add the schema, handle the operation in `actions.ts` and update `RoomResponses` in `requests.ts` if it returns data. For stage changes, include it in `StudyCommand` and keep version checks and host rules on the server.
- **New phases** affect `phases` and `phaseLabels` in `contracts.ts`, `nextStep`, and `StudyStage`. Add a [unit test](../tests/unit/session.ts) for the transition and exercise both host and participant views in [study.spec.ts](../tests/study.spec.ts).
- **Memory changes** affect stored JSON, the practice generator, the model prompt, and the download formats. The database holds every participant profile. The archive replaces that array with just the viewer's profile. Preserve compatibility with previously saved Memories.
- **Study UI** uses the design primitives directly. The [showcase](../src/showcase/) is an interactive reference with sample data. Its simulated voice and study interactions are independent of real rooms.

## Local checks

Run `npm run test:unit` for the fast room rules, `npm run verify` for database and provider simulations, or `npm run check` for all checks including TypeScript, the production build and Chrome. The browser suite uses an isolated database and simulated microphones. See the [setup guide](../README.md#connect-real-services-on-localhost) for live provider checks.
