# Running Colaminar

**Editing the app?** The [codebase map](codebase.md) links common changes to the files that own them and traces a private answer from the browser to the database.

## Run locally

Use Node.js 24 and npm. From a fresh checkout run

```sh
npm ci
npm run dev
```

Open [the app](http://localhost:3000) or [the design reference](http://localhost:3000/design-system). Use the port printed by Next if it differs. No account or environment file is required. Run one development server per checkout.

1. Choose **Create a room**. Enter a name, a study goal and optionally notes, scripts or worksheets (PDF, Word or photos, up to six files).
   Choose Learn or Exam and a preferred problem format. The host can edit the agenda or prepare a problem before starting. Choose 1–12 problems. The elapsed timer starts when the first problem opens.
2. Open an incognito window or a separate browser profile. Paste the invite link or enter the six-character code. Two tabs in one profile share an identity.
3. Start the session and open private answers. Draft answers and confidence are kept in this tab’s session storage for refresh recovery. They clear on submission or leaving the room through app navigation. Submit different responses and confidence levels. The last response unlocks private feedback and group discussion. Solo students go straight to feedback and check-in. Exam hints unlock here. After discussion, try revising your answer before checking in.
4. Drag the conversation divider or focus it and use the arrow keys to resize. Expand the notebook for longer derivations. Use the reply arrow to refer to a message and the copy button on an equation to copy its LaTeX. Send a message with `@AI`, try voice with headphones, then choose **Ready for check**. Each student can add a takeaway before tapping a check-in. Subsequent takeaway edits save automatically while the check-in is open.
5. Once everyone checks in, try verification or additional practice. If someone is unsure, revisit the concept or confirm continuing anyway. The host can also end the session early. Claim the guest account to keep your history or continue from one or more Memories.

### What runs without credentials

The server runs the Drizzle migrations automatically against embedded Postgres in the ignored `.colaminar/` directory. Accounts, sessions and study records persist across restarts. Use disposable local passwords. Local email accounts have no verification or recovery. Guest identity depends on the browser cookie. Local room updates poll the same Next server. Audio uses direct WebRTC intended for two browsers on the same machine. Allow microphone access on localhost. Transcription runs in the browser and needs no key. The first use downloads the speech model from the Moonshine CDN.

The practice facilitator generates a scripted agenda with the requested number of problems. It grades scripted multiple-choice questions from a private key. Short answers get self-review prompts and use confidence for speaker selection. Uploads are read in the browser and only pages that mention the topic are kept. Scans and photos are skipped because page reading needs an OCR model. This setup is for local development only.

## Connect real services on localhost

Copy the template **once** if you have no existing configuration.

```sh
cp -n .env.example .env.local
```

Run `npm run config:check` to see which files were loaded and which providers are selected without displaying keys or contacting providers. A root-level `.env` also works. Use one file to avoid conflicting values. Shell variables override both files and `.env.local` overrides `.env`. Restart Next after editing. Rebuild before using `npm start` with changed public variables. Keep private keys out of `NEXT_PUBLIC_*`.

- `COLAMINAR_MODE=auto` enables configured services independently. You can try Nebius with the embedded database. Data sent to a configured provider leaves your computer.
- `COLAMINAR_MODE=connected` requires all four Supabase values. AI and LiveKit each activate when configured.
- `npm run dev:local` forces the app to ignore provider keys. Embedded data and Supabase data are separate. Changing modes does not migrate local accounts.

### Live study demo

Open `/demo` or select **Try demo** from home. Use `COLAMINAR_MODE=auto` and the [Nebius settings](#nebius-token-factory) to run with only AI configured. Each round starts three billable model calls for two private predictions and a separate public greeting. Feedback, replies, check-ins and Memory use additional calls. Browsing the homepage tour makes no model calls. Reloading starts a fresh session. Local mode or a missing provider shows a service error and never substitutes scripted chat. The normal local practice facilitator is unchanged.

The demo uses no database for rate limits. The [route](../src/app/api/demo/route.ts) limits requests per address and instance. Set a provider spending limit or an edge rate limit for a public deployment if you need a budget shared across instances.

### Supabase

Use a dedicated project in Frankfurt. Fill in the project URL, publishable/anon key, server secret/service role and Postgres URI in [.env.example](../.env.example). Use the **Session pooler** connection string from Connect with the database password URL-encoded. The migration uses an owner connection.

1. Enable anonymous sign-ins, email/password, email confirmations and [manual identity linking](https://supabase.com/docs/guides/auth/auth-anonymous/convert). A guest claiming by email confirms the address first and then sets a password. Use the same browser for the email link.
2. Set the Auth Site URL and `NEXT_PUBLIC_APP_URL` to `http://localhost:3000`. Add `http://localhost:3000/**` under redirect URLs for development. Match the actual hostname and port, including when using 127.0.0.1.
3. Enable Google under Auth providers. Give Google the callback URL shown by Supabase, normally `https://PROJECT_REF.supabase.co/auth/v1/callback`. Put Google's OAuth client ID and secret in Supabase. For email delivery configure Resend's SMTP host, port, user, password and verified sender under Supabase Auth custom SMTP. Choose the EU region for delivery.
4. Disable public channel access under [Realtime settings](https://supabase.com/docs/guides/realtime/authorization). Run `npm run db:migrate` against the dedicated project. This installs the schema, private study-pdfs bucket, auth reference and private channel policies. The command targets DATABASE_URL even if the app is in local mode.
5. Start `npm run dev`. Confirm the local data label is gone. Create a test room and verify the profile and room rows in Supabase. Check that the second browser sees updates. Private channels carry refresh signals. The API filters each student's view.

**Upgrading an existing database** — Run `npm run db:migrate` before starting or deploying the updated server. [Migration 0006](../drizzle/0006_conversation_replies.sql) adds reply references and streaming state to room messages. [Migration 0004](../drizzle/0004_prepared_problems.sql) adds private storage for one upcoming problem per room. [Migration 0003](../drizzle/0003_source_materials.sql) adds the per-room list of uploaded files. Older rooms keep their stored PDF and its indicator. [Migration 0002](../drizzle/0002_on_device_speech.sql) adds the speech language, speaking time, utterance, summary and evaluation tables. Older rooms default to English. [Migration 0001](../drizzle/0001_private_answer_keys.sql) adds a private JSON column with an empty default. Older rooms keep their existing questions. The first review of an older multiple-choice question may need one model request to recover its key. Embedded Postgres migrates automatically.

### Nebius Token Factory

Create an EU project API key and set `NEBIUS_API_KEY`. Run `npm run ai:models` to list the models accessible to that key. Set both model variables to available chat model IDs. Use `Qwen/Qwen3-30B-A3B-Instruct-2507` for planning, summaries and hints. Set `NEBIUS_REASONING_MODEL` to `deepseek-ai/DeepSeek-V4.1-Flash-1017` for drafts. With that exact ID the server selects `deepseek-ai/DeepSeek-V4.1-Flash-1017-fast` for verification, grading and Session Memory. Other reasoning models default to their own ID for those tasks. Override these choices with `NEBIUS_VERIFY_MODEL`, `NEBIUS_GRADE_MODEL`, `NEBIUS_MEMORY_MODEL` or `NEBIUS_HINT_MODEL`. Check that your project has access to each effective model. Restart Next after changes.

The server prepares the first question privately while people join, then prepares the next one when private answers open. Each draft gets a separate blind solve. Disagreements can trigger one replacement. Preparation can incur charges even if the group edits the plan or abandons a room. Choice grading uses the saved key. In AI rooms Auto alternates multiple choice and short answers, starting with multiple choice. Auto verification exercises use short answers.

### Permanent staging branch

The footer reads the release version from `package.json`. Bump it for a release with `npm version patch --no-git-tag-version` (or `minor` or `major`) and commit both package files. Deployments of the same release share its version. The environment label comes from [Vercel system variables](https://vercel.com/docs/environment-variables/system-environment-variables). Keep them enabled so the app can distinguish Production, Staging and other Preview branches.

Keep `main` as the production branch. Use `staging` for integration testing and keep it after releases. Start short-lived feature branches from current main. Review and test each change before merging it into staging. When all staged changes are ready, open a release PR from staging to main. Use a merge commit to retain ancestry and sync main back to staging after releases and hotfixes. Avoid force-pushing either shared branch.

1. Connect the GitHub repo to Vercel. Use the [branch URL](https://vercel.com/docs/deployments/generated-urls) for ongoing testing and a deployment-specific URL for reproducing a particular build.
2. Scope [Preview variables](https://vercel.com/docs/environment-variables) to `staging`. Set `COLAMINAR_MODE=connected`, the four Supabase variables for a separate test project, `NEXT_PUBLIC_APP_URL` to the stable preview origin and the Nebius variables above with a test budget. Configure Supabase redirects for that origin. Keep optional providers separate too.
3. Apply migrations against the test project only. Redeploy after changing variables. Verify with two browser profiles, including private answers, an agenda edit, a hint and a completed Memory. Compare provider stage timings and confirm prepared questions are reused before releasing.

### Scripts and worksheets

Hosts can add up to six PDF, Word (.docx) or image files. The browser processes the original files locally. Text excerpts and selected page images may be sent to the server and configured providers.

1. The browser extracts text with [pdf.js](https://mozilla.github.io/pdf.js/) and [mammoth](https://github.com/mwilliamson/mammoth.js). Word files are split into sections at headings and embedded images. `scripts/vendor.mjs` serves pdf.js from this origin, like the speech runtime.
2. `POST /api/material/select` receives short per-page excerpts. The fast model keeps the pages on the room's topic and names pages whose content sits in figures, formulas or scans. Without Nebius, word stems decide.
3. Only those pages, at most eight, are rendered to JPEG and sent to `POST /api/material/ocr`. The server reads them with PaddleOCR-VL. Pages read this way are checked against the topic again.
4. Room creation receives just the text of the kept pages, labelled with file and page. The lobby lists what was used, read from images or left out. Word equations are dropped by mammoth, so the lobby suggests a PDF export.

Set `OCR_API_URL` to an OpenAI-compatible endpoint that serves PaddleOCR-VL and `OCR_MODEL` to its model ID. `OCR_API_KEY` is optional for hosts without authentication. A self-hosted [vLLM server](https://docs.vllm.ai/projects/recipes/en/latest/PaddlePaddle/PaddleOCR-VL.html) keeps page images in your region. Hosted providers such as DeepInfra or Novita work too, but check their data location first. These variables have no `NEXT_PUBLIC_` prefix, and the browser only learns whether page reading is available. Without them, rooms use the text pages only.

### LiveKit

Set the LiveKit EU project's WebSocket URL, API key and API secret together. The server issues [room-scoped audio grants](https://docs.livekit.io/frontends/reference/tokens-grants/). Test two microphones in different browsers. Each participant joins muted.

### On-device transcription

Each browser transcribes only its own microphone with [Moonshine](https://github.com/moonshine-ai/moonshine), so the speaker is always known and two people talking at once produce two separate lines. Transcription runs locally. Voice chat still sends audio to the other participants. The models and their versions are listed in [src/lib/speech.ts](../src/lib/speech.ts). The host's browser language picks the model and the host can switch at any time. English uses Medium Streaming (about 305 MB). German uses Small Streaming, but the bundled runtime (`@moonshine-ai/moonshine-wasm` 0.1.6) cannot load its split frontend files yet, so German rooms show a notice until a runtime update. Other languages use English.

- `npm install` copies the runtime to the ignored `public/vendor/` folder (`scripts/vendor.mjs`). `predev` and `prebuild` repeat the copy.
- The runtime is multithreaded WebAssembly. [next.config.ts](../next.config.ts) sends `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` on every route. Cross-origin requests must use CORS.
- Browsers fetch models from `https://download.moonshine.ai` by default and cache them. Set `SPEECH_MODEL_URL` to an EU mirror that reproduces the `/model/<id>/<version>/<file>` layout and serves CORS headers. No browser then contacts Moonshine.
- A voice activity detector runs while the microphone is on. It drives the speaking indicator and speaking time and only feeds speech to the model.
- Join voice, unmute, select **Transcription off** and confirm. The first use shows download progress. Transcripts reach only the AI. Nobody sees them in the room. Muting or leaving stops transcription.
- Overlapping lines from two microphones that read alike count as crosstalk. The server keeps the louder one.
- The server condenses lines into summaries when a concept changes, after five minutes of discussion or at the end. The session's raw lines are deleted when the Memory is created. Each student's private evaluation appears in their Memory and under **Progress**.

## Tests and operational notes

- `npm run check` runs the full local verification sequence, including the production build and Chrome tests.
- `npm run test:unit` checks the phase cycle, mastery and room command validation without a server.
- `npm run typecheck` checks TypeScript and flags unused locals and parameters.
- `npm run verify` runs offline migration, export consent, configuration, simulated model response and speech checks (crosstalk, summaries, private evaluations). Supabase-specific database objects are stand-ins in this test.
- `npm test` builds the production app and runs Chrome on port 3212 against a fresh in-memory database with providers disabled and simulated microphones. Install Google Chrome first. Stop any running production server for this checkout before rebuilding.
- `npm run --silent export:training > sessions.jsonl` is a database operator command for connected mode. It includes completed sessions only when everyone opted in at entry and remains opted in. It exports relative times, ephemeral student labels, phases, confidence, turn types, speaker choices and outcomes. It omits free text, including chat, answers, prompts and transcripts. No training job runs.
- In this MVP, deleting the host account deletes its rooms and shared Memories. The confirmation dialog explains this before deletion.
- Before a public launch, verify provider regions, data handling agreements, retention, privacy notices, consent flows, HTTPS, abuse controls and upload limits with the actual deployment. The Vercel region setting requests Frankfurt. It cannot configure third-party accounts. Long material is limited to the first 100,000 characters of the kept pages. The OCR endpoint accepts up to eight images per request. Set `CRON_SECRET` in Vercel so the daily retention job runs. It erases guests after 30 days without activity, raw transcripts after a day, unfinished rooms after 30 days and activity logs after 90 days outside training-eligible rooms. Periods live in `retention` in [limits.ts](../src/lib/config/limits.ts). Run `npm run purge:pdfs -- --dry-run` once, then without the flag, to remove legacy uploaded PDFs.

See [PLAN.md](../PLAN.md) for product mechanics and [DESIGN.md](../DESIGN.md) for the visual system.
