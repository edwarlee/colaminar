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
| Learn and Exam, agenda and formats | [Agenda](../src/product/room/Agenda.tsx), [new room](../src/product/start.tsx) | [On-demand generation](../src/modules/session-engine/problems.ts) and [input schemas](../src/lib/room-commands.ts) |
| Private follow-ups and revisions | [PersonalFeedback](../src/product/room/PersonalFeedback.tsx) | [Private writes](../src/modules/session-engine/private-work.ts) and [personal projection](../src/modules/session-engine/snapshot.ts) |
| Practice, verification and check-in gates | [NextProblem](../src/product/room/NextProblem.tsx) | [Readiness and generation lock](../src/modules/session-engine/progression.ts) |
| Earlier questions and study material | [Context selection](../src/modules/session-engine/context.ts) | [Group chat](../src/modules/session-engine/conversation.ts) and [progress indicator](../src/product/Progress.tsx) |
| Phase order, host or explainer permissions | [nextStep and transitions](../src/modules/session-engine/phases.ts) | [Command dispatch and permissions](../src/modules/session-engine/actions.ts) |
| Chat, transcripts or AI nudges | [Conversation](../src/product/room/Conversation.tsx) | [Discussion context and streaming](../src/modules/session-engine/conversation.ts) |
| AI wording or model choice | [Prompts](../src/lib/ai/prompts.ts) | [Model selection and validation](../src/lib/ai/models.ts) |
| Planning and mastery | [Facilitator](../src/modules/session-engine/facilitator.ts) | [Structured output schemas](../src/lib/contracts.ts) |
| Multiple-choice keys and grading | [Answer keys](../src/modules/session-engine/answer-keys.ts) | [Generation](../src/modules/session-engine/problems.ts) and [grading](../src/modules/session-engine/grading.ts) |
| Answer review and peer selection | [Review transactions](../src/modules/session-engine/review.ts) | [Grading and speaker selection](../src/modules/session-engine/grading.ts) and [phase writes](../src/modules/session-engine/store.ts) |
| Mic, WebRTC or speech | [Voice controls](../src/product/room/VoiceControls.tsx) and [audio session](../src/product/room/audio-session.ts) | [Voice commands](../src/modules/session-engine/voice.ts) and [provider tokens](../src/modules/voice-tokens.ts) |
| Sign-in, guest claim or profile | [Auth](../src/product/account/Auth.tsx) and [Settings](../src/product/account/Settings.tsx) | [Identity](../src/modules/identity.ts) and [account updates and erasure](../src/modules/account.ts) |
| Memory content or access | [Synthesis](../src/modules/memory/synthesize.ts) | [Personalized reads](../src/modules/memory/archive.ts) and [Memory screens and download](../src/product/memory/) |
| Training consent and export | [Operator export](../src/modules/memory/export-training.ts) | [Consent changes](../src/modules/account.ts) and [entry rules](../src/modules/session-engine/rooms.ts) |
| Provider selection or schema | [Environment checks](../src/lib/config/server.ts) and [database connection](../src/db/index.ts) | [Drizzle schema](../src/db/schema.ts), [migrations](../drizzle/) and [Supabase setup](../scripts/supabase.sql) |

## Trace a private answer

1. In `StudyStage.tsx`, look for `PrivateSubmission`. The form holds the draft locally. Its parent keys the stage by phase and concept so ordinary room refreshes preserve the draft.
2. [useRoom](../src/product/room/use-room.ts) adds the version the student saw. [roomRequest](../src/product/room/requests.ts) puts the operation in the URL. [api](../src/product/client.ts) sends the request to `POST /api/rooms/{code}/answer`.
3. The [route handler](../src/app/api/%5B...path%5D/route.ts) resolves identity. `runRoomCommand` checks membership and validates the input with [roomCommand](../src/lib/room-commands.ts). The server checks the version before applying study actions.
4. `saveSubmission` locks the room while saving and counting answers. For a keyed question, it grades the exact option on insert. The final submission calls `finishChoiceReview` in the same transaction. No model call or pending job is needed.
5. For a short answer, `startReview` uses `withGeneration` to check the roster under lock, call the reasoning model outside the transaction and publish only if the room version still matches. Student labels exist for a single call. An older multiple-choice problem without a key uses this path to recover a key from the question and options alone. The host can retry a failed review.
6. `publishReview` uses `selectSpotlight` to choose a correct speaker for a group or to open discussion without assigning anyone. Solo students go straight to check-in. `REVIEW` in `nextStep` is an internal action. The database stays in `DIAGNOSTIC_SUBMIT` until the review commits.
7. [Event writes](../src/modules/session-engine/store.ts) trigger Supabase refresh notifications. Clients fetch their own `roomSnapshot` and also poll. Only the viewer's own feedback, revision and private follow-ups appear after review. Keep follow-up threads out of shared chat, Memory synthesis and training exports.

## Adaptive questions

The plan starts as an ordered outline. A blank question means the problem is still to be generated. The host can edit the outline only in the lobby. Extra practice inserts a new item immediately after the current problem. Earlier indices remain stable for answers, events and Memory. Revisiting an explanation keeps the existing problem and clears the check-ins. Earlier rooms may have ready-made questions and no mode or format. Treat those as Learn and Auto. Session length guides the facilitator and never ends a room automatically.

The fast model outlines the agenda. The reasoning model generates one problem at a time. `makeProblem` separates the public concept from its private answer key before persistence. `rooms.answer_keys` is indexed by a hash of the concept name, question and ordered choices. Use `keysForPlan` in the same transaction as each plan change so keys survive reordering and obsolete keys are dropped. Never spread a room row into a view, event or model request. The completed Memory reuses the graded answer for each covered multiple-choice problem.

## Safe places to tweak

- **Limits and timing** live in [limits.ts](../src/lib/config/limits.ts). When changing the PDF cap, check the Supabase bucket limit too. When increasing room capacity, check the available avatar tones. The UI, storage and infrastructure have separate constraints.
- **New room operations** start in `room-commands.ts`. Add the schema, handle the operation in `actions.ts` and update `RoomResponses` in `requests.ts` if it returns data. For stage changes, include it in `StudyCommand` and keep version checks and host rules on the server.
- **New phases** affect `phases` and `phaseLabels` in `contracts.ts`, `nextStep`, and `StudyStage`. Add a [unit test](../tests/unit/session.ts) for the transition and exercise both host and participant views in [study.spec.ts](../tests/study.spec.ts).
- **Memory changes** affect stored JSON, the practice generator, the model prompt, and the download formats. The database holds every participant profile. The archive replaces that array with just the viewer's profile. Preserve compatibility with previously saved Memories.
- **Study UI** uses the design primitives directly. The [showcase](../src/showcase/) is an interactive reference with sample data. Its simulated voice and study interactions are independent of real rooms.

## Local checks

Run `npm run test:unit` for the fast room rules, `npm run verify` for database and provider simulations, or `npm run check` for all checks including TypeScript, the production build and Chrome. The browser suite uses an isolated database and simulated microphones. See the [setup guide](../README.md#connect-real-services-on-localhost) for live provider checks.
