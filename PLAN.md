# Colaminar — Full-Stack Architecture & Implementation Plan

> **Scope Note:** This document is the single source of truth for **product mechanics, system architecture, data & Memory schemas, AI/voice pipelines, EU (GDPR) compliance, and functional UI contracts**.
> **Strictly NO visual UI design** (no colors, typography, layout styling, or aesthetic decisions) is included here—a separate UI AI will design the interface directly from [Section 9: Functional UI Contract](#9-functional-ui-contract-for-ui-design-ai).

---

## 1. Product Vision & Core Differentiator

**Colaminar** is a live, AI-facilitated collaborative study platform where students genuinely study *together*—not just chat next to an AI chatbot.

### What makes Colaminar different
1. **Peer Teaching First (Feynman Loop):** Rather than immediately lecturing or giving away answers, the AI diagnoses what each student understands vs. misunderstands and **orchestrates students to explain concepts to each other** via live voice and chat.
2. **Structured + Problem-Solving Hybrid:** Every live session moves through focused study beats—topic/material decomposition, private diagnostic answers, peer-explanation spotlights, group comprehension checks, and progression across concepts.
3. **Structured, AI-Trainable "Memory":** Every completed session generates a clean, versioned, machine-readable **Session Memory** (knowledge wiki JSON + append-only event log) capturing concepts covered, Q&A pairs, resolved misconceptions, peer-explanation outcomes, and per-user strengths & weaknesses. Students can browse their Memory archive and **Continue from Past Memory** in new sessions; opted-in anonymized traces form a high-value dataset for future open-weight model fine-tuning on Nebius.
4. **Zero-Friction Access:** Guests join or create live sessions immediately without signing up, with a **1-click "Claim this session"** upgrade path into a full account.

---

## 2. High-Level Tech Stack (EU-Resident, Free-to-Start, Vibe-Coding Ready)

Optimized for a **2-person team doing ~95% AI-assisted coding**, starting at **\$0**, with **EU data residency** and **zero lock-in** for months of future feature growth.

| Layer | Technology | Region / EU Residency | Free Tier to Start | Why Chosen |
| :--- | :--- | :--- | :--- | :--- |
| **Full-Stack Web App** | **Next.js (App Router, TypeScript)** | Vercel **`fra1` (Frankfurt)** | Vercel Hobby (\$0) | Unified TypeScript repo; top AI-coding ecosystem support; zero CORS headaches. |
| **Database** | **Supabase PostgreSQL** | **`eu-central-1` (Frankfurt)** | 500 MB DB (\$0) | Real Postgres (`JSONB` for Memory, `pgvector` ready for future cross-university matching, clean SQL/JSONL exports, zero vendor lock-in). |
| **ORM & Validation** | **Drizzle ORM + Zod** | In-app | Open-source (\$0) | Single source of truth for DB tables, API payloads, and AI structured outputs; drastically cuts AI-coding bugs. |
| **Auth (Guest + Full)** | **Supabase Auth** | **`eu-central-1` (Frankfurt)** | 50,000 MAUs (\$0) | Native **Anonymous Auth** (`signInAnonymously`) → seamless account upgrade (`linkIdentity` / `updateUser`). |
| **Auth Email (SMTP)** | **Resend** | **`eu-west-1` (Ireland)** | 3,000 emails/mo (\$0) | Bypasses Supabase free tier's 2 emails/hr built-in SMTP cap for Email/Password auth. |
| **Realtime Sync** | **Supabase Realtime** | **`eu-central-1` (Frankfurt)** | 200 concurrent conns (\$0) | Presence (online/speaking indicators), Broadcast (live transcript chunks), Postgres Changes (room phase, chat, submissions). |
| **File Storage** | **Supabase Storage** | **`eu-central-1` (Frankfurt)** | 1 GB (\$0) | Stores optional uploaded study PDFs (max 5 MB in v1) in a private bucket. |
| **AI Inference (LLMs)** | **Nebius Token Factory** | **EU (Netherlands HQ / EU DCs)** | Pay-per-token / credits | OpenAI-compatible API (`https://api.tokenfactory.nebius.com/v1`) for open-weight LLMs + future fine-tuning & embeddings. |
| **AI SDK** | **Vercel AI SDK (`ai` + `@ai-sdk/openai-compatible`)** | In-app | Open-source (\$0) | Clean streaming + Zod-validated structured JSON (`generateObject` / `streamText`) pointed at Nebius. |
| **Live Voice (WebRTC)** | **LiveKit Cloud** | **EU Frankfurt Project Region** | 5,000 WebRTC mins/mo, no CC (\$0) | Hard EU data-residency toggle, GDPR DPA, and open-source server (`livekit-server`) so you can self-host on an EU VPS later instead of paying \$50/mo. |
| **Speech-to-Text (STT)** | **Moonshine on device (`@moonshine-ai/moonshine-wasm`)** | **The student's browser** | Open-source runtime (\$0) | Audio never leaves the device. Models download once from the Moonshine CDN or an EU mirror (`SPEECH_MODEL_URL`). English: Medium Streaming (MIT). German: Small Streaming (Moonshine Community License, non-commercial: **clear the license before a commercial launch**). |

> **Free-Tier Operational Notes:**
> - Supabase Free projects pause after **7 consecutive days of zero database traffic** (manually unpausable in 1 click; avoid during active use or upgrade to Pro when live with real users).
> - Pin **every** project/endpoint to EU during initial account setup (Vercel `fra1`, Supabase `eu-central-1`, LiveKit EU Frankfurt, Resend `eu-west-1`). Mirror the speech models in the EU to avoid browser requests to the Moonshine CDN.

---

## 3. System Architecture & Data Flow

```mermaid
flowchart TB
    subgraph Client["Student Browser (Next.js Client)"]
        UI["Interactive Room Stage + Chat + Memory Views"]
        LKClient["LiveKit JS SDK (WebRTC Voice)"]
        STTClient["Mic -> Voice Activity -> Moonshine WASM Worker (Opt-in, on device)"]
        SBClient["Supabase Realtime Client (Presence + Broadcast + DB Changes)"]
    end

    subgraph EdgeApp["Next.js App Router on Vercel (fra1 Frankfurt)"]
        AuthAPI["Auth & Guest Upgrade Handlers"]
        RoomAPI["Room Lifecycle & PDF Text Extraction (pdf-parse/unpdf)"]
        StageAPI["Phase State Machine & Optimistic-Lock Orchestrator"]
        TokenAPI["Short-Lived Token Minter (LiveKit JWT)"]
        MemoryAPI["Session Memory Synthesizer & JSONL Exporter"]
    end

    subgraph EUServices["EU-Resident Managed Services"]
        Supabase[("Supabase EU (Frankfurt)\nPostgres + Drizzle + Auth + Realtime + Storage")]
        Nebius["Nebius Token Factory (EU)\nOpen-Weight LLMs (Fast + Reasoning)"]
        LiveKit["LiveKit Cloud (EU Frankfurt)\nWebRTC Voice SFU"]
        Resend["Resend EU (Ireland)\nAuth Emails"]
    end

    UI --> RoomAPI & StageAPI & MemoryAPI & AuthAPI
    LKClient <--> LiveKit
    STTClient -- "Finished lines (text, duration, loudness)" --> StageAPI
    SBClient <--> Supabase

    RoomAPI & StageAPI & MemoryAPI --> Supabase
    StageAPI & MemoryAPI --> Nebius
    TokenAPI --> LiveKit
    AuthAPI --> Supabase --> Resend
```

### Key Architectural Principles for 95% Vibe-Coding & Future Extensibility
1. **Strict Modular Boundaries (`src/modules/*`):** Separate domain logic from Next.js route handlers so AI coding agents can modify or add features (like cross-university matching) without touching unrelated files.
2. **Server-Authoritative Room State Machine:** Every room has an integer `state_version` column. Phase transitions use optimistic locking (`WHERE id = $1 AND state_version = $2`) so two students clicking a button or triggering the AI simultaneously never corrupt room state.
3. **Unified Identity Model:** Guests and logged-in users both have a real `auth.users.id` UUID (via Supabase Anonymous Auth). Every table references `user_id` uniformly—zero duplicated guest/user code paths.
4. **Config-Driven Limits & Models:** All AI model IDs live in `src/lib/ai/models.ts` and all room/PDF limits live in `src/lib/config/limits.ts`.

---

## 4. Core Live Session Mechanics (State Machine & AI Orchestration)

### 4.1 Session Setup
A user (guest or logged-in) creates a room by providing:
1. **Topic / Study Goal** (required text, e.g., *"Dynamic Programming: memoization vs. tabulation"*).
2. **Optional Material:** Pasted notes/syllabus **and/or** up to 6 scripts and worksheets (PDF, Word .docx or photos). The browser extracts text with pdf.js and mammoth, the fast model keeps only pages on the topic, and PaddleOCR-VL reads up to 8 relevant pages whose content is in scans, figures or formulas. Only clean text reaches the study models; OCR keys stay on the server. No vector DB in v1.
3. **Optional "Continue from Past Memory"** *(logged-in users)*: Pick 1+ previous `session_memories` records so the AI reads prior `weaknesses` and `misconceptions` and prioritizes them in the new agenda.

The backend uses the fast model to generate a **Study Plan JSON**.
- `subject` & `subject_tags[]` (standardized tags, laying groundwork for future matching)
- Ordered list of `concepts[]` with one entry per requested problem (1–12), each with a difficulty. In the lobby the host can add, remove, reorder and edit concepts and prepare or regenerate individual problems.
- Learn and Exam share the group loop. Exam withholds AI hints until everyone submits and requests stricter feedback. Problems are generated on demand in Auto, Multiple choice or Short answer format. The elapsed timer starts when the first problem opens.

### 4.2 Server-Authoritative Phase Loop
Each concept cycles through clean, discrete phases stored in `rooms.phase`:

```mermaid
stateDiagram-v2
    [*] --> LOBBY
    LOBBY --> CONCEPT_INTRO: Host starts session
    CONCEPT_INTRO --> DIAGNOSTIC_SUBMIT: AI posts concept + question
    DIAGNOSTIC_SUBMIT --> PEER_EXPLAIN: Group submitted and reviewed
    DIAGNOSTIC_SUBMIT --> COMPREHENSION_CHECK: Solo answer reviewed
    PEER_EXPLAIN --> COMPREHENSION_CHECK: Explainer finishes / host advances
    COMPREHENSION_CHECK --> PEER_EXPLAIN: Revisit with a partner or AI
    COMPREHENSION_CHECK --> CONCEPT_INTRO: Practice, verify or advance
    COMPREHENSION_CHECK --> SYNTHESIZING_MEMORY: Host ends session / all concepts done
    SYNTHESIZING_MEMORY --> COMPLETED: Memory JSON saved
```

1. **`LOBBY`:** Students join via shareable URL or 6-character room code (max 8 participants in v1). They can test/join the LiveKit voice room and toggle opt-in transcription.
2. **`CONCEPT_INTRO`:** AI briefly frames the active concept (based on the topic, uploaded PDF, or past Memory weak spots) and transitions to a practice/diagnostic prompt.
3. **`DIAGNOSTIC_SUBMIT` (Private Submissions):** Every student submits their own answer/reasoning privately (`submissions` table; visible only to the author).
4. **`PEER_EXPLAIN` (Core Differentiator):**
   - The reasoning model generates a private key alongside each multiple-choice problem. The server grades selections locally. Short answers go to the reasoning model under temporary student labels.
   - After everyone submits, each student sees their own verdict, reasoning and hint and can ask private follow-up questions. The shared chat never receives private feedback.
   - Solo students go directly to check-in. For groups the server chooses a correct respondent, using confidence to break ties. If nobody answered correctly, the group gets a guiding question without an assigned speaker.
   - Students discuss over live voice or chat before checking in.
5. **`COMPREHENSION_CHECK`:** Quick 1-click confidence check (`Got it` / `Still fuzzy` / `Need another example`) + optional short restatement. Each student can submit one optional revision with feedback. Everyone must check in before the next concept. If anyone is unsure, offer a simpler problem, a different explanation or another peer discussion. The host can explicitly confirm continuing anyway. Practice and verification problems are optional. A deliberate early end remains available.
6. **`SYNTHESIZING_MEMORY` → `COMPLETED`:** When the host ends the session (or finishes the agenda), the backend condenses any remaining speech, then sends the structured room record (concepts, submissions, chat, discussion summaries, comprehension checks) to Nebius (Reasoning tier) to produce the validated **Session Memory JSON** and persist it to `session_memories`.

### 4.3 Multi-User AI Triggers & Anti-Spam Rules
How the AI stays aware of both **chat** and **spoken voice** without interrupting every sentence:
- **Explicit `@AI` / "Ask AI" Button:** When hints are available, streams a response using the current problem, recent chat and voice, compact prior problem history and up to three relevant excerpts from the source material.
- **Voice Transcript Buffering:** Finished lines go to `voice_utterances`. They never trigger the AI on their own and never appear in the room. Chat replies and nudges see only the last two minutes of raw speech plus the latest topic summary for the current concept.
- **Discussion Summaries (token budget):** The Fast model condenses lines into `voice_summaries` when the room moves past a concept, after five minutes and 40+ words of discussion, at 1,500 words, or at the end. Students appear under per-call labels. Each note records concept grasp, task understanding, sticking points and counts of explanations, questions and replies. Memory synthesis reads these notes instead of transcripts.
- **Smart Silence / Confusion Nudges:** During `PEER_EXPLAIN`, a client-driven heartbeat (debounced via server lock, e.g., every 20–30s when new transcript chunks arrived or after ~30s of silence/confusion signals) calls `POST /api/rooms/[id]/nudge`. The Fast model returns `{ shouldIntervene: boolean, message?: string, hintType?: ... }`. It only posts to chat when genuinely helpful (e.g., a misconception is repeated unchecked, or the group is stuck in silence).

---

## 5. Voice & Speech-to-Text Pipeline (EU-Compliant)

### 5.1 Live Voice Room (LiveKit Cloud EU)
1. Client clicks **Join Voice** → calls `POST /api/rooms/[id]/voice-token`.
2. Next.js verifies the user is a member of `roomId` and mints a short-lived LiveKit JWT (`livekit-server-sdk`) scoped strictly to `roomId` with `identity = user.id` and `name = display_name`.
3. Client connects directly to LiveKit Cloud (**EU Frankfurt**) via `livekit-client` (audio-only tracks).

### 5.2 On-Device Transcription Feeding the AI (Moonshine)
- Each browser transcribes **its own microphone** before audio goes to LiveKit, so attribution (`user_id`) is exact. Two people talking at once produce two independent lines with overlapping times.
- **Crosstalk:** A microphone can pick up a neighbour or a loudspeaker. When lines from different users overlap within 1.5 s and share at least 60% of the shorter line's words, the server keeps the louder capture and marks the other as an echo.
- **Model registry:** [src/lib/speech.ts](src/lib/speech.ts) maps each language to a Moonshine model, version and file list. The room stores `speech_language`, defaulting to the host's browser language (English otherwise). The host can switch at any time and transcribing browsers reload the model. Swapping a model or adding a language is one registry entry. Engines live in `src/product/room/speech/engines.ts`.
- **Voice activity:** An AudioWorklet with an adaptive noise floor runs while unmuted. It sends speaking/live states (speaking indicator and speaking time for everyone in voice, without audio or text) and forwards only speech, with 300 ms of lead-in, to the model worker. A second of silence after each segment lets the model close the line.
- **Flow:**
  1. Student joins voice, unmutes and confirms transcription (`POST /api/rooms/[code]/stt`, `consent: true`).
  2. The browser loads the model into a Web Worker (cached in Cache Storage after the first download).
  3. Each finished line is posted to `POST /api/rooms/[code]/utterance` with its duration and loudness.
  4. Raw lines are deleted when the Memory is created. Summaries remain. Audio is never stored or sent.
- **Known limit:** `@moonshine-ai/moonshine-wasm` 0.1.6 loads only a single `frontend.ort`. The German Small Streaming model ships only with a split frontend, so German transcription is disabled (`browser: false`) until a runtime release supports it.

### 5.3 Private Discussion Evaluation
- At the end, the server combines each student's notes and speaking counters into one `discussion_insights` row per member without another model call: grasp and task understanding per concept, sticking points, speaking time, share of the group's speaking time, turns, explanations, questions and replies.
- Only that student can read it: in their Memory and on `/progress`, which aggregates concepts that sit, concepts that stick and participation per session. Hosts get no individual values.

---

## 6. Database & Two-Layer "Memory" Schema (PostgreSQL + Drizzle ORM)

All tables live in Supabase PostgreSQL (`eu-central-1`), defined in `src/db/schema/*.ts`.

### 6.1 Core Tables

| Table | Purpose | Key Columns (Future-Proofed) |
| :--- | :--- | :--- |
| **`profiles`** | Extends `auth.users` for both guests & logged-in users | `id (uuid PK -> auth.users)`, `display_name`, `is_anonymous (bool)`, `university_name (nullable, future)`, `university_domain (nullable, future)`, `study_subjects (text[], future)`, `training_consent (bool, default false)`, `created_at`, `updated_at` |
| **`rooms`** | Live or completed study room | `id (uuid PK)`, `code (char(6) unique)`, `host_id (uuid)`, `title`, `topic_prompt`, `subject`, `subject_tags (text[])`, `visibility ('private' \| 'public', default 'private' — v1 private only, ready for future lobby)`, `phase (enum)`, `current_concept_index (int)`, `state_version (int, optimistic lock)`, `study_plan_json (jsonb)`, `answer_keys (jsonb, server only)`, `source_material_text (text, nullable)`, `source_pdf_path (text, nullable)`, `parent_memory_ids (uuid[], nullable)`, `max_participants (int, default 8)`, `started_at`, `ended_at` |
| **`room_participants`** | Membership & live role in a room | `id`, `room_id`, `user_id`, `display_name_snapshot`, `role ('host' \| 'member')`, `voice_transcription_consent (bool)`, `joined_at`, `left_at` |
| **`room_messages`** | Human chat + AI facilitator messages | `id`, `room_id`, `sender_type ('user' \| 'ai' \| 'system')`, `user_id (nullable)`, `content (text)`, `metadata (jsonb: phase, concept_id, spotlight_user_id)`, `created_at` |
| **`diagnostic_submissions`** | Private student answers per concept | `id`, `room_id`, `concept_id`, `user_id`, `answer_text`, `confidence_before (1-5)`, `confidence_after (1-5, nullable)`, `ai_evaluation (jsonb: understood_points, misconceptions, mastery_estimate)`, `created_at` |
| **`session_memories`** | **Memory Layer 1:** Structured Session Wiki JSON | `id (uuid PK)`, `room_id (unique)`, `schema_version ('v1')`, `subject`, `subject_tags (text[])`, `summary_json (jsonb — strictly validated by Zod)`, `created_at` |
| **`user_memory_links`** | Joins logged-in users to their accessible Memories + personal mastery snapshot | `id`, `user_id`, `memory_id`, `strengths (text[])`, `weaknesses (text[])`, `misconceptions_resolved (text[])`, `concept_mastery_map (jsonb)`, `weakness_embedding (vector, nullable — pgvector ready for future matching!)`, `created_at` |
| **`session_events`** | **Memory Layer 2:** Append-only structured learning event log | `id (bigserial)`, `room_id`, `event_type (enum)`, `actor_role ('student' \| 'ai' \| 'system')`, `actor_user_id (uuid, nullable)`, `concept_id (nullable)`, `phase`, `payload (jsonb)`, `created_at` |

### 6.2 Structured Session Memory JSON Schema (`session_memories.summary_json`, `v1`)

Validated strictly via Zod before saving so it is both **human-browsable in the Memory wiki** and **machine-readable**:

```json
{
  "schema_version": "v1",
  "subject": "Algorithms",
  "subject_tags": ["dynamic-programming", "memoization", "recursion"],
  "session_title": "Dynamic Programming Foundations",
  "concepts_covered": [
    {
      "concept_id": "c1",
      "name": "Overlapping Subproblems",
      "difficulty": "intermediate",
      "group_mastery_score": 0.85,
      "key_takeaway": "DP applies when the same subproblem is recomputed repeatedly."
    }
  ],
  "qa_pairs": [
    {
      "concept_id": "c1",
      "question": "Why does naive recursive Fibonacci take O(2^n) time?",
      "ideal_answer": "Each call branches into two calls that recompute identical subtrees...",
      "misconceptions_resolved": [
        {
          "misconception": "Confusing stack depth O(n) with total recursive calls O(2^n)",
          "resolution": "Peer traced the recursion tree for fib(5) and counted repeated fib(2) calls."
        }
      ]
    }
  ],
  "peer_explanations": [
    {
      "concept_id": "c1",
      "explainer_user_id": "uuid-a",
      "listener_user_ids": ["uuid-b"],
      "explanation_summary": "Used a call-tree sketch to show fib(3) computed twice.",
      "effectiveness": "high"
    }
  ],
  "participant_profiles": [
    {
      "user_id": "uuid-a",
      "strengths": ["Identifying base cases", "Visualizing recursion trees"],
      "weaknesses": ["Converting top-down memoization to bottom-up table order"],
      "recommended_next_topics": ["2D DP table transitions", "Space optimization"]
    }
  ]
}
```

### 6.3 AI-Trainable Export Format (`session_events` → Anonymized JSONL)
For users with `profiles.training_consent = true`, an export pipeline (`src/modules/memory/export-training.ts`) transforms sessions into **irreversibly anonymized JSONL** suitable for SFT/DPO fine-tuning on Nebius:
1. Filters exclusively to sessions/turns where all participating actors opted in (`training_consent = true`).
2. Replaces user IDs with **ephemeral per-session role labels** (`student_1`, `student_2`, `ai_facilitator`)—**never** keeping a mapping back to `auth.users.id`.
3. Drops all metadata that could identify a person or institution (names, emails, university names, exact timestamps rounded/converted to relative `elapsed_sec`).
4. Runs a **PII redaction pass** (regex + lightweight Nebius/local NER pass) scrubbing emails, phone numbers, names, and university mentions from free-text chat & voice transcripts.
5. Outputs clean JSONL records capturing: `(context + phase + student_submissions + peer_dialogue) → (ai_intervention + peer_pairing_choice + comprehension_outcome)`.

---

## 7. Nebius AI Integration & Model Routing

Configured via Vercel AI SDK's OpenAI-compatible provider pointed at `https://api.tokenfactory.nebius.com/v1`:

```ts
// src/lib/ai/nebius.ts
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';

export const nebius = createOpenAICompatible({
  name: 'nebius',
  baseURL: 'https://api.tokenfactory.nebius.com/v1',
  apiKey: process.env.NEBIUS_API_KEY!,
});
```

### Dual-Model Tiering (`src/lib/ai/models.ts`)
Keep model IDs centralized in one config file (verify exact active slugs on your API key via `GET https://api.tokenfactory.nebius.com/v1/models`):
- **`NEBIUS_FAST_MODEL`** (e.g., `Qwen/Qwen3-30B-A3B-Instruct-2507` or `meta-llama/Llama-3.3-70B-Instruct` / `deepseek-ai/DeepSeek-V4.1-Flash-1017`):
  - Initial topic and material breakdown into an agenda
  - Live `@AI` chat streaming
  - Silence/confusion nudge checks
  - Quick hint generation
- **`NEBIUS_REASONING_MODEL`** (e.g., `deepseek-ai/DeepSeek-V4-Pro` or `deepseek-ai/DeepSeek-R1-0528` / `Qwen/Qwen3-235B-A22B-Thinking-2507`):
  - On-demand questions with private multiple-choice keys
  - Short-answer grading and free-text revisions
  - End-of-session **Session Memory JSON** synthesis (always wrapped with Zod validation + 1 automatic repair retry if JSON drifts)
- **`EMBEDDING_MODEL` *(Post-Hackathon / Future Matching)***:
  - `Qwen/Qwen3-Embedding-8B` on Nebius → writes vectors into `user_memory_links.weakness_embedding` (`pgvector`) for semantic cross-university peer matching!

---

## 8. Auth, Guests & EU (GDPR) Compliance Checklist

### 8.1 Guest-to-Account Lifecycle
1. **Guest Entry:** When a visitor lands and clicks *Create Room* or *Join Room*, they enter a `display_name`. Client calls `supabase.auth.signInAnonymously()` and creates a `profiles` row (`is_anonymous = true`).
2. **Guest Capabilities (v1):** Create rooms, join via invite link/code, upload scripts and worksheets, participate in chat/stage/voice/STT, and view the completed Memory summary for the session they just participated in.
3. **1-Click "Claim this session" Upgrade:** Clicking Sign Up / Save Memory calls `supabase.auth.linkIdentity({ provider: 'google' })` or `supabase.auth.updateUser({ email, password })`. Because `auth.users.id` **stays identical**, all their rooms, submissions, and `user_memory_links` immediately belong to their permanent account!
4. **Logged-In Capabilities:** Persistent cross-session **Memory Archive**, **"Continue from Past Memory"** when starting new rooms, JSON/Markdown export of their own Memories, and account settings (including `training_consent` & Delete Account).

### 8.2 EU (GDPR) Compliance Architecture Checklist
- [x] **EU Infrastructure Pinning:** Vercel (`fra1`), Supabase (`eu-central-1`), Nebius (EU), LiveKit Cloud (EU Frankfurt), Resend (`eu-west-1`). Speech recognition runs on the device.
- [x] **DPAs Signed / Accepted:** Enable standard GDPR Data Processing Addendums in Supabase, Vercel, LiveKit, Nebius, and Resend dashboards.
- [x] **Voice & STT Transparency:** Explicit UI notice + opt-in toggle before transcription; audio never leaves the device; transcripts reach only the AI and are deleted at session end. Speaking time is counted from voice activity for everyone in voice and shown only to that student.
- [ ] **Speech model hosting & license:** Mirror the models in the EU (`SPEECH_MODEL_URL`) before launch. Clear the Moonshine Community License for non-English models before commercial use.
- [x] **AI Training Consent Separation:** `profiles.training_consent` defaults to `false` (explicit opt-in required); core Memory features work identically whether opted in or out.
- [x] **Irreversible Anonymization + PII Scrubbing:** Training JSONL export strips all direct/indirect identifiers and redacts PII in free text with no reversible lookup table.
- [x] **Right to Erasure ("Delete My Data"):** `DELETE /api/account` cascades deletion of `profiles`, `user_memory_links`, and anonymizes/removes user references in `room_messages` and `session_events`, then deletes the `auth.users` record.
- [x] **Audience Scope:** Target 16+ / university students (avoids stricter under-16 parental consent rules under GDPR Art. 8).
- *(Pre-commercial launch reminder: publish a clear Privacy Policy listing all EU sub-processors and run a quick legal review for GDPR & EU AI Act transparency notices.)*

---

## 9. Functional UI Contract (For UI Design AI)

> **Instructions for UI AI:** Below are strictly the **functional routes, states, data contracts, and user actions** required. You have full creative freedom over visual design, layout, aesthetics, and component styling.

### Route Map
| Route | Access | Purpose |
| :--- | :--- | :--- |
| `/` | Public | Entry point: quick actions to **Create a Room**, **Join via 6-char Code**, or **Sign In** (logged-in users see link to Memory Archive). |
| `/auth` | Public | Google OAuth button, Email/Password sign-in & sign-up, plus "Claim Guest Account" mode when triggered by an anonymous user. |
| `/rooms/new` | Guest or Logged-in | Room creation form: Display Name (if guest), Topic/Goal input, optional Pasted Notes, optional scripts and worksheets (PDF, Word, photos), and *(logged-in only)* multi-select **"Continue from Past Memory"** picker. |
| `/rooms/[code]` | Guest or Logged-in | **Live Study Room** (main interactive workspace). If visitor has no session yet, prompt for Display Name → silent guest login → enter room. |
| `/memory` | Logged-in (Guests see upgrade prompt) | **Memory Archive & Knowledge Wiki:** searchable/filterable list of past sessions by subject/tag, plus aggregate view of the user's recurring strengths & weaknesses. |
| `/memory/[id]` | Participant of that room (Guest for current session; Logged-in permanently) | **Session Memory Detail:** structured display of `concepts_covered`, `qa_pairs`, `misconceptions_resolved`, `peer_explanations`, personal `strengths`/`weaknesses`/`recommended_next_topics`, plus actions: **"Start New Session From This Memory"**, **Export JSON**, and *(for guests)* **"Claim Account to Keep Permanently"**. |
| `/progress` | Logged-in (Guests see upgrade prompt) | **Learning profile:** the student's own discussion evaluations across sessions: concepts that sit, where it sticks, and participation per session. |
| `/settings` | Logged-in | Display name, optional university field (future-ready), `training_consent` opt-in toggle (with clear anonymization explanation), and **"Delete Account & All Data"** action. |

### Live Study Room (`/rooms/[code]`) — Functional Regions & States
The room view must expose these functional capabilities (visual arrangement is up to the UI AI):
1. **Room Header / Meta State:**
   - Room title, active subject tags, shareable invite link + copyable 6-char room code, participant roster (up to 8) with online presence & active-speaker indicator, and current phase indicator.
   - Host-only controls: **Start Session**, **Advance Phase / Next Concept**, **End Session & Generate Memory**.
2. **Voice & Transcription Controls:**
   - **Join / Leave Voice**, **Mute / Unmute Mic**, active audio level / speaking indicator per participant.
   - **AI Voice Awareness (Live Transcription) Opt-In Toggle** with clear status indicator and model download progress. Transcripts are not shown in the room.
   - Host-only **Speech language** selector. Everyone else sees the current language.
3. **Interactive Study Stage (driven by `room.phase`):**
   - `LOBBY`: Displays generated study agenda concepts + waiting roster + optional PDF indicator.
   - `CONCEPT_INTRO`: Active concept title, brief AI framing, and current practice/diagnostic question.
   - `DIAGNOSTIC_SUBMIT`: Private answer input + pre-confidence selector (1–5) + live counter of how many participants have submitted (`3/5 submitted`) without revealing others' text.
   - `PEER_EXPLAIN`: Reveals anonymized/attributed group insights, **spotlights the AI-selected Peer Explainer** + specific coaching prompt, lists key misconceptions to address, and shows a **"Ready for Check"** action.
   - `COMPREHENSION_CHECK`: 1-click post-check (`Got it` / `Still fuzzy` / `Need another example`) + optional 1-sentence takeaway input + updated per-concept group mastery state.
   - `SYNTHESIZING_MEMORY`: Progress/loading state while Nebius builds the Memory JSON.
   - `COMPLETED`: Direct transition/link to `/memory/[id]` (plus guest "Claim account to save" callout if anonymous).
4. **Live Group Chat (`room_messages`):**
   - Real-time message stream distinguishing Human messages, AI Facilitator messages (streaming), and System phase notices.
   - Message composer supporting explicit `@AI` mention (or dedicated **"Ask AI"** trigger button).

---

## 10. Suggested Repository Structure (Vibe-Coding Friendly)

```text
colaminar/
├── PLAN.md                         # This master plan
├── drizzle.config.ts
├── src/
│   ├── app/
│   │   ├── (public)/               # /, /auth
│   │   ├── rooms/
│   │   │   ├── new/page.tsx
│   │   │   └── [code]/page.tsx
│   │   ├── memory/
│   │   │   ├── page.tsx
│   │   │   └── [id]/page.tsx
│   │   ├── settings/page.tsx
│   │   └── api/
│   │       ├── rooms/              # create, join, advance-phase, submit, nudge, transcripts, end
│   │       ├── tokens/             # livekit
│   │       ├── memory/             # list, detail, export-training (admin/cron)
│   │       └── account/            # claim-guest, preferences, delete
│   ├── db/
│   │   ├── index.ts                # Drizzle + Supabase Postgres client
│   │   └── schema/                 # profiles.ts, rooms.ts, memory.ts, events.ts
│   ├── lib/
│   │   ├── ai/
│   │   │   ├── nebius.ts           # OpenAI-compatible Nebius client
│   │   │   ├── models.ts           # FAST_MODEL, REASONING_MODEL, EMBEDDING_MODEL
│   │   │   └── prompts.ts          # Structured prompts for plan, peer-pairing, nudge, memory
│   │   ├── config/
│   │   │   └── limits.ts           # MAX_PARTICIPANTS=8, MAX_PDF_MB=5, etc.
│   │   ├── schemas/                # Shared Zod contracts (room, stage, memory-v1, events)
│   │   ├── pdf/extract.ts          # Server-side PDF -> clean text extraction
│   │   ├── supabase/               # server.ts, client.ts, middleware.ts
│   │   └── voice/                  # livekit.ts (speech runs in the browser)
│   └── modules/                    # Pure domain services (easy to extend later!)
│       ├── session-engine/         # State machine transitions + optimistic locking
│       ├── peer-matcher/           # In-room peer-explainer pairing (v1) + future cross-uni matcher
│       └── memory/                 # Synthesis, retrieval, PII scrubbing, anonymized JSONL export
└── .env.example
```

### Required Environment Variables (`.env.example`)
```env
# Supabase (EU Frankfurt)
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
DATABASE_URL=

# Nebius Token Factory (EU)
NEBIUS_API_KEY=

# LiveKit Cloud (EU Frankfurt)
NEXT_PUBLIC_LIVEKIT_URL=
LIVEKIT_API_KEY=
LIVEKIT_API_SECRET=

# On-device speech models (optional EU mirror; defaults to https://download.moonshine.ai)
SPEECH_MODEL_URL=

# App
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

---

## 11. Hackathon Build Order (2 Developers, ~2–4 Days)

Clean parallel split so both developers (and your vibe-coding tools) rarely collide on the same files:

- **Phase 1 — Foundation (Day 1 Morning):**
  - Initialize Next.js + TypeScript + Drizzle + Zod + Supabase EU project (enable Anonymous Auth, Google OAuth, Resend EU SMTP).
  - Push initial Drizzle schema (`profiles`, `rooms`, `room_participants`, `room_messages`, `diagnostic_submissions`, `session_memories`, `user_memory_links`, `session_events`).
  - Configure `src/lib/ai/nebius.ts` and verify active model IDs on your Nebius API key.
- **Phase 2 — Parallel Core Build (Day 1 Afternoon – Day 2):**
  - **Dev A (Backend / AI Engine):** PDF text extraction, Study Plan generation, Phase State Machine (`LOBBY → DIAGNOSTIC_SUBMIT → PEER_EXPLAIN → COMPREHENSION_CHECK`), `@AI` streaming + nudge endpoint, End-of-Session Memory JSON synthesis + "Continue from Past Memory".
  - **Dev B (Realtime / Voice / Auth):** Guest anonymous auth + 1-click account upgrade, Supabase Realtime sync (Presence + Broadcast + DB changes), LiveKit EU voice token & audio room hook, on-device opt-in STT → utterance ingestion, Memory Archive & Settings/Delete Account routes.
- **Phase 3 — UI Integration & Polish (Day 3):**
  - Plug in the UI AI's designed components against the Functional UI Contract ([Section 9](#9-functional-ui-contract-for-ui-design-ai)).
  - End-to-end 2-browser demo test: Guest + Logged-in student join via room code → upload sample PDF → talk on voice → submit conflicting answers → AI spotlights peer explainer → wrap up → inspect generated Memory JSON → start a 2nd room continuing from that Memory!

### v1 Hackathon Limits (Intentionally Lightweight)
- Max **8 participants** per room (`MAX_PARTICIPANTS = 8`)
- Max **1 PDF up to 5 MB** per room (`MAX_PDF_BYTES = 5 * 1024 * 1024`)
- Private rooms via invite link / 6-char code only

---

## 12. Long-Term Extensibility & Post-Hackathon Roadmap

> **Architecture Note:** Even though these features are **not** built on day 1, the database schema, modular folder layout (`src/modules/*`), and Memory format above are explicitly designed so they plug in cleanly without rewriting the core app.

1. **Cross-University Peer Matching (Key Future Feature):**
   - Populate `profiles.university_name` / `university_domain` (with optional `.edu`/university email verification) and `profiles.study_subjects`.
   - Embed each student's recurring `weaknesses` & `strengths` from `user_memory_links` using Nebius `Qwen/Qwen3-Embedding-8B` into `user_memory_links.weakness_embedding` (`pgvector` in Supabase Postgres).
   - Build a matching service in `src/modules/peer-matcher/` that pairs students across different universities who share **similar struggling concepts**—or pairs a student strong in Concept A / weak in Concept B with a peer strong in B / weak in A (reciprocal peer teaching!).
2. **Public Study Lobbies & Scheduled Sessions:**
   - Flip `rooms.visibility` to support `'public'` rooms indexed by `subject_tags` and university/course filters—already present in the `rooms` table.
3. **Production Guardrails & Cost Control (Post-Hackathon Hardening):**
   - Per-IP and per-user rate limiting (Upstash Redis EU or Postgres token bucket) on room creation, `@AI` triggers, utterances and LiveKit token minting.
   - Automated scheduled cleanup (Supabase `pg_cron`) purging unclaimed anonymous guest rooms/data older than 72 hours.
   - Self-hosted open-source LiveKit server on an EU VPS (e.g., Hetzner/Nebius) if voice minutes outgrow LiveKit Cloud's free tier.
4. **Nebius Open-Weight Fine-Tuning Pipeline:**
   - Periodically run `src/modules/memory/export-training.ts` on opted-in sessions to produce PII-scrubbed, irreversibly anonymized JSONL datasets.
   - Fine-tune a specialized open-weight pedagogical facilitator model directly on **Nebius Token Factory** using real peer-teaching outcomes.
5. **Additional Collaborative Primitives (Modular Plug-Ins):**
   - Shared diagram whiteboard (Excalidraw/tldraw via Supabase Broadcast or Yjs), shared code/math scratchpad, and optional LiveKit Voice AI Agent (speaking facilitator) can each attach as a new module to `rooms` without changing auth, Memory, or the core phase engine.
