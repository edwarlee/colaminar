# Colaminar codebase map

Use this page to find the owner of a change. [Setup](setup.md) covers local and connected services, [PLAN](../PLAN.md) describes the product and roadmap, and [DESIGN](../DESIGN.md) defines the visual system. The paths below describe the implementation that runs today.

## Where to make a change

| Change | Start here | Also check |
| --- | --- | --- |
| Home, join code or creation form | [Home](../src/product/home/Home.tsx), [hero](../src/product/home/hero.css), [Orbit mark](../src/product/home/OrbitMark.tsx), [study tour](../src/product/home/StudyTour.tsx), [conversation and setup](../src/product/home/RoomFeatures.tsx), [shared session settings](../src/product/SessionPlan.tsx) and [NewRoom](../src/product/start.tsx) | [Room creation and joining](../src/modules/session-engine/rooms.ts) and [entry tests](../tests/refresh.spec.ts) |
| Interactive demo | [Demo route](../src/app/demo/page.tsx) and [study flow](../src/product/demo/Demo.tsx) | [Room view](../src/product/demo/session.ts), [live model requests](../src/modules/demo.ts), [unit tests](../tests/unit/demo.ts) and [browser tests](../tests/demo.spec.ts) |
| Uploaded scripts, worksheets or OCR | [Browser extraction](../src/product/material/extract.ts) and [orchestration](../src/product/material/prepare.ts) | [Topic check and OCR endpoint](../src/modules/material.ts), [PaddleOCR client](../src/lib/ai/ocr.ts) and [shared schemas](../src/lib/material.ts) |
| App navigation, notices or loading state | [Shell](../src/product/shell.tsx) | [Product layout](../src/product/product.css) |
| Colors, materials, type or motion | [Design tokens](../src/design/tokens.css) | [Appearance](../src/design/appearance.tsx) and [shared controls](../src/design/components.tsx) |
| Room layout or roster | [StudyRoom](../src/product/room/StudyRoom.tsx) and [workspace layout](../src/product/room/workspace.css) | [Participants](../src/product/room/Participants.tsx) and [room snapshot](../src/modules/session-engine/snapshot.ts) |
| Question, private answer or check-in | [StudyStage](../src/product/room/StudyStage.tsx) | [Submission transaction](../src/modules/session-engine/submissions.ts) |
| Learn and Exam, agenda and formats | [Agenda](../src/product/room/Agenda.tsx), [new room](../src/product/start.tsx) | [Problem generation](../src/modules/session-engine/problems.ts), [background preparation](../src/modules/session-engine/preparation.ts) and [input schemas](../src/lib/room-commands.ts) |
| Private follow-ups and revisions | [PersonalFeedback](../src/product/room/PersonalFeedback.tsx) | [Private writes](../src/modules/session-engine/private-work.ts) and [personal projection](../src/modules/session-engine/snapshot.ts) |
| Practice, verification and check-in gates | [NextProblem](../src/product/room/NextProblem.tsx) | [Readiness and generation lock](../src/modules/session-engine/progression.ts) |
| Earlier questions and study material | [Context selection](../src/modules/session-engine/context.ts) | [Group chat](../src/modules/session-engine/conversation.ts) and [progress indicator](../src/product/Progress.tsx) |
| Phase order, host or explainer permissions | [nextStep and transitions](../src/modules/session-engine/phases.ts) | [Command dispatch and permissions](../src/modules/session-engine/actions.ts) |
| Markdown and LaTeX | [RichText and compact math](../src/product/math.tsx) | [Renderer](../src/lib/rich-text.ts), [notebook styles](../src/product/conversation.css) and [tests](../tests/unit/rich-text.ts) |
| Chat or AI nudges | [Conversation](../src/product/room/Conversation.tsx), [reader and resizing](../src/product/room/ConversationFrame.tsx) | [Discussion context and streaming](../src/modules/session-engine/conversation.ts) |
| Total AI usage | [Usage page](../src/product/account/Usage.tsx) | [Viewer-scoped activity](../src/modules/session-engine/activity.ts) and [token totals](../src/lib/usage.ts) |
| AI activity in rooms and Session Memory | [AI activity panel](../src/product/AiActivity.tsx) | [Per-operation measurements](../src/lib/ai/activity.ts), [session events and viewer filtering](../src/modules/session-engine/activity.ts) and [Memory detail](../src/modules/memory/archive.ts) |
| AI wording or model choice | [Prompts](../src/lib/ai/prompts.ts) | [Model selection and validation](../src/lib/ai/models.ts) |
| Planning and mastery | [Facilitator](../src/modules/session-engine/facilitator.ts) | [Structured output schemas](../src/lib/contracts.ts) |
| Multiple-choice keys and grading | [Answer keys](../src/modules/session-engine/answer-keys.ts) | [Generation](../src/modules/session-engine/problems.ts) and [grading](../src/modules/session-engine/grading.ts) |
| Answer review and peer selection | [Review transactions](../src/modules/session-engine/review.ts) | [Grading and speaker selection](../src/modules/session-engine/grading.ts) and [phase writes](../src/modules/session-engine/store.ts) |
| Mic, WebRTC or speech language | [Voice controls](../src/product/room/VoiceControls.tsx) and [audio session](../src/product/room/audio-session.ts) | [Voice commands](../src/modules/session-engine/voice.ts) and [LiveKit tokens](../src/modules/voice-tokens.ts) |
| Speech models, languages or engines | [Model registry](../src/lib/speech.ts) | [Voice activity](../src/product/room/speech/activity.ts), [engines](../src/product/room/speech/engines.ts) and [runtime copy](../scripts/vendor.mjs) |
| Transcripts, crosstalk, summaries or discussion evaluation | [Discussion](../src/modules/session-engine/discussion.ts) | [Summary prompt](../src/lib/ai/prompts.ts), [session end](../src/modules/session-engine/phases.ts) and [timing](../src/lib/config/limits.ts) |
| Learning profile or personal discussion view | [Progress](../src/product/account/Progress.tsx) | [Discussion view](../src/product/memory/Discussion.tsx) and [personalized reads](../src/modules/memory/archive.ts) |
| Sign-in, guest claim or profile | [Auth](../src/product/account/Auth.tsx), [Settings](../src/product/account/Settings.tsx) and [account and Memory styles](../src/product/library.css) | [Identity](../src/modules/identity.ts) and [account updates and erasure](../src/modules/account.ts) |
| Memory content or access | [Synthesis](../src/modules/memory/synthesize.ts) | [Personalized reads](../src/modules/memory/archive.ts) and [Memory screens](../src/product/memory/) |
| Training consent and export | [Operator export](../src/modules/memory/export-training.ts) | [Consent changes](../src/modules/account.ts) and [entry rules](../src/modules/session-engine/rooms.ts) |
| Data export, erasure and retention | [Export and erasure](../src/modules/account.ts) and [retention job](../src/modules/retention.ts) | [Cron route](../src/app/api/cron/retention/route.ts), [periods](../src/lib/config/limits.ts) and [tests](../tests/unit/privacy.ts) |
| Privacy notice, terms and 16+ confirmation | [Legal pages and AgeConfirm](../src/product/legal.tsx) | [Notices](../src/lib/i18n.ts) under `legal` |
| Provider selection or schema | [Environment checks](../src/lib/config/server.ts) and [database connection](../src/db/index.ts) | [Drizzle schema](../src/db/schema.ts), [migrations](../drizzle/) and [Supabase setup](../scripts/supabase.sql) |

## Landing page

Home and NewRoom share the same session controls. The homepage submits only `solo`, `mode`, `format` and `problemCount` to `/rooms/new` via GET. The materials button also sends `materials=1` to expand the picker. NewRoom checks values against the available options and problem limits. A topic, join code, notes and uploads stay out of these links. Opening the setup form neither creates a room nor calls a model.

## Interactive demo

`/demo` uses [Shell](../src/product/shell.tsx), [RoomWorkspace](../src/product/room/StudyRoom.tsx), StudyStage, Conversation and [MemoryView](../src/product/memory/Detail.tsx). The [temporary room controller](../src/product/demo/use-demo-room.ts) supplies the same room view and study commands without loading an identity, connecting to a room, requesting a microphone or saving drafts. Reload to restart. The wordmark returns home. Continuing from Memory opens `/rooms/new?demo=free-fall` with only the editable topic.

The two free fall questions and answer keys are fixed. [The demo API](../src/app/api/demo/route.ts) sends three parallel Nebius requests at the start of each round. Two private requests return votes. The third writes both opening lines without seeing the questions, choices or votes. The browser receives the lines and a disagreement flag. The app grades choices against the key. Nebius generates feedback, discussion, check-ins, private answers, revision feedback and Memory, including a takeaway and worked solution per attempted question. An incomplete response leaves the student able to retry.

Shared chat prompts omit the visitor’s private answer, confidence, feedback, revisions and private follow-ups. Ordinary messages go to both AI partners in sequence. A name or a quoted reply addresses one partner, and `@AI` uses the facilitator. The production streaming client and rich text renderer handle these replies.

The [request schema](../src/lib/demo.ts) limits history to ten public messages and accepts only the preset topic. Model activity stays in the tab for the AI activity panel. The server writes no demo rows, room events or usage ledger entries. Provider calls still incur charges. The in-memory request limits apply per server instance and reset on cold starts. Browser tests intercept this endpoint, and provider tests use a mock transport.

## AI usage history

The [usage report](../src/modules/session-engine/activity.ts) reads personal totals from visible room events. For site totals, [migration 0008](../drizzle/0008_ai_usage_history.sql) copies existing model calls into `ai_usage` and mirrors new calls on insert. The ledger retains token metadata and a session hash after room cleanup. Material processing and failed room creation write directly to the ledger without a session. Missing token counts stay unknown.

The optional `ai_baseline` row for provider `nebius` holds a cumulative billing snapshot. When refreshing it, replace the whole row with the same project's full history, the UTC cutoff in `through`, and a `models` array with `model`, uncached `input`, `cached` and `output` in individual tokens. The project total adds only app calls after the cutoff. The model breakdown uses the same cutoff and includes cached input once. Request, session, task and thinking counts come from app records across the full period. Billing exports cannot reconstruct individual sessions.

## Trace a private answer

1. In `StudyStage.tsx`, look for `PrivateSubmission`. The form holds the draft locally. Its parent keys the stage by phase and concept so ordinary room refreshes preserve the draft.
2. [useRoom](../src/product/room/use-room.ts) adds the version the student saw. [roomRequest](../src/product/room/requests.ts) puts the operation in the URL. [api](../src/product/client.ts) sends the request to `POST /api/rooms/{code}/answer`.
3. The [route handler](../src/app/api/%5B...path%5D/route.ts) resolves identity. `runRoomCommand` checks membership and validates the input with [roomCommand](../src/lib/room-commands.ts). The server checks the version before applying study actions.
4. `saveSubmission` locks the room while saving and counting answers. For a keyed question, it grades the exact option on insert. The final submission calls `finishChoiceReview` in the same transaction. No model call or pending job is needed.
5. For a short answer, `startReview` uses `withGeneration` to check the roster under lock, call the reasoning model outside the transaction and publish only if the room version still matches. Student labels exist for a single call. An older multiple-choice problem without a key uses this path to recover a key from the question and options alone. The host can retry a failed review.
6. `publishReview` uses `selectSpotlight` to choose a correct speaker for a group or to open discussion without assigning anyone. Solo students go straight to check-in. `REVIEW` in `nextStep` is an internal action. The database stays in `DIAGNOSTIC_SUBMIT` until the review commits.
7. [Event writes](../src/modules/session-engine/store.ts) trigger Supabase refresh notifications. Clients fetch their own `roomSnapshot` and also poll. Only the viewer's own feedback, revision and private follow-ups appear after review. Keep follow-up threads out of shared chat, Memory synthesis and training exports.

## Trace a spoken line

1. While unmuted, [VoiceActivity](../src/product/room/speech/activity.ts) runs on the audio thread. It reports speaking and live states, which the server turns into speaking time in `speakingChange`. With transcription on, it forwards only speech, resampled to 16 kHz, to the engine.
2. [openEngine](../src/product/room/speech/engines.ts) loads the room language's model from the [registry](../src/lib/speech.ts) into the Moonshine worker served from `public/vendor`. Browser tests use the simulated engine (`COLAMINAR_TEST=1`).
3. Each finished line goes to `POST /api/rooms/{code}/utterance`. `saveUtterance` locks the room, drops crosstalk and stores the line in `voice_utterances`. Lines never appear in `roomSnapshot`.
4. `summarizeDiscussion` runs after the response (`later`) or on advance. It condenses due lines into `voice_summaries` under per-call labels. `finishSession` forces the rest, passes summaries to Memory synthesis, stores `discussion_insights` and deletes the raw lines.
5. `archive` joins only the viewer's own insight. The Memory detail and `/progress` render it.

## Trace an uploaded script

1. `prepareMaterial` in [prepare.ts](../src/product/material/prepare.ts) runs after the guest sign-in. [extract.ts](../src/product/material/extract.ts) reads each file with pdf.js or mammoth. Files and full page text stay in the browser.
2. Per-page excerpts go to `POST /api/material/select`. `selectMaterial` asks the fast model for relevant pages. `decide` adds pages to read visually: relevant pages without usable text, then textless neighbors, photos and scanned files, up to `materialLimits.ocrPages`.
3. The browser renders only those pages and posts them to `POST /api/material/ocr`. `readPages` checks the image type and calls PaddleOCR-VL through `recognize`. The OCR key and endpoint exist only on the server.
4. When pages were read for judging, a second `final` selection runs on their OCR text. The browser sends the kept pages as `material` with the room form. `assembleMaterial` labels them, caps the total and stores a summary in `rooms.source_materials` for the lobby.

## Adaptive questions

The plan starts as an ordered outline. A blank question means the problem is still to be generated. The host can edit the outline only in the lobby. Extra practice inserts a new item immediately after the current problem. Earlier indices remain stable for answers, events and Memory. Revisiting an explanation keeps the existing problem and clears the check-ins. Earlier rooms may have ready-made questions and no mode or format. Treat those as Learn and Auto. The initial agenda has exactly the requested number of problems (1–12). The server records plan.startedAt when the first problem opens. The elapsed timer never ends a room automatically.

The fast model outlines the agenda. The reasoning model generates one problem at a time. Auto chooses multiple choice on odd problem numbers and short answers on even ones or for transfer verification. Offline Auto retains scripted short answers. On DeepSeek V4.1 Flash 1017, drafts skip extended thinking and the independent solver uses low reasoning effort. Verification and grading default to the Fast variant with low effort. See [model configuration](setup.md#nebius-token-factory). A separate call receives only the introduction, question and options. It must agree with the private choice letter or confirm a gradable short answer. A mismatch triggers one fresh generation and check within the same 30-second budget. A second rejection fails the action without publishing. Offline practice skips verification. `makeProblem` separates the public concept from its private answer key before persistence. `rooms.answer_keys` is indexed by a hash of the concept name, question and ordered choices. Use `keysForPlan` in the same transaction as each plan change so keys survive reordering and obsolete keys are dropped. Never spread a room row into a view, event or model request. The completed Memory reuses the graded answer for each covered multiple-choice problem.

Room creation and lobby edits schedule the first blank problem at the current index, without assuming mastery. The lobby version and both model IDs are part of the cache key. Starting or explicitly preparing the matching item can reuse it. Opening a concept or inserting practice schedules `prepareNext` after the response. Opening private answers retries the claim if needed. A unique row per room in `prepared_problems` claims the next blank agenda item. Only verified output is stored and it stays outside the shared plan. After readiness checks, `preparedNext` matches the model, target index and generation inputs, including full mastery. A ready question opens directly under the room lock. Otherwise the app waits for a matching unfinished job within the 30-second budget and falls back on demand if the worker fails or expires. Transitioning into a problem or ending the session clears the row in the same transaction. A late worker can only update its own matching row.

## Session Memory

[Memory detail](../src/modules/memory/archive.ts) checks archive access before loading the viewer’s graded submissions and revisions. These are separate from the shared summary and excluded from archive listings and continuation prompts. The live room exposes the correct option only alongside personal feedback during review. Group mastery measures check-ins independently of grades.

[Session finalization](../src/modules/session-engine/phases.ts) reads the most recent 80 human and AI messages, pairing events, submissions and discussion summaries. Final voice summarization shares 15 seconds across remaining groups before falling back to counted activity. [Synthesis](../src/modules/memory/synthesize.ts) sends up to 1,000 characters per chat message, uses anonymous labels, and requests worked answers only for questions without saved keys. It only requests peer notes for assigned explainers. The Memory model has a separate configurable ID, low reasoning effort on DeepSeek Flash and a shared deadline across attempts that grows with the number of concepts and students up to 45 seconds. See [model setup](setup.md#nebius-token-factory).

## Safe places to tweak

- **Limits and timing** live in [limits.ts](../src/lib/config/limits.ts). Upload caps in `materialLimits` apply in the browser. The server enforces the OCR image and page caps. When increasing room capacity, check the available avatar tones. The UI, storage and infrastructure have separate constraints.
- **New room operations** start in `room-commands.ts`. Add the schema, handle the operation in `actions.ts` and update `RoomResponses` in `requests.ts` if it returns data. For stage changes, include it in `StudyCommand` and keep version checks and host rules on the server.
- **New phases** affect `phases` and `phaseLabels` in `contracts.ts`, `nextStep`, and `StudyStage`. Add a [unit test](../tests/unit/session.ts) for the transition and exercise both host and participant views in [study.spec.ts](../tests/study.spec.ts).
- **Memory changes** affect stored JSON, the practice generator, the model prompt and the Memory screens. The database holds every participant profile. The archive replaces that array with just the viewer's profile. Preserve compatibility with previously saved Memories.
- **Study UI** uses the design primitives directly. The [showcase](../src/showcase/) is an interactive reference with sample data. Its simulated voice and study interactions are independent of real rooms.

## Local checks

[Entry and navigation tests](../tests/refresh.spec.ts) cover startup recovery, room codes, profile updates, keyboard focus and compact layouts. [Demo tests](../tests/demo.spec.ts) cover the path from a first prediction through peer teaching to Memory, including mobile check-ins and conversation drafts.

Run `npm run test:unit` for the fast room rules, `npm run verify` for database and provider simulations, or `npm run check` for all checks including TypeScript, the production build and Chrome. The browser suite uses an isolated database and simulated microphones. See the [setup guide](setup.md#connect-real-services-on-localhost) for live provider checks.
