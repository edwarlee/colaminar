<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/design/colaminar-dark.svg">
    <img src="public/design/colaminar-light.svg" alt="Colaminar" width="270">
  </picture>
</h1>

**Colaminar is a live study room where students teach each other.** Everyone tries the same problem privately before anyone explains it. AI prepares the questions, gives individual feedback and helps the group decide what to practice next.

![Free fall demo with two AI classmates, a study agenda, a private prediction and confidence rating, and group conversation](docs/study-room.png)

Choose **Try demo** to study free fall with two AI classmates. The two problems and answer keys are fixed. Nebius generates the predictions, discussion, private feedback and Session Memory live. The screenshot above and the three examples below the homepage controls come from real demo sessions. The separate math conversation shows a local room with three test participants. Viewing the examples makes no AI calls.

## Inside a study session

1. **Bring a topic.** Choose a group or solo session, study mode, question format and problem count on the homepage or in room setup. Start with a question, lecture notes or a worksheet. Colaminar builds an editable agenda. Invite classmates with a six-character code. Guests can join without an account.
2. **Think independently.** Each student submits an answer and a confidence rating. Everyone gets private feedback once the group has answered. In Exam mode, AI hints stay locked until then.
3. **Teach each other.** Colaminar can invite someone who got it right to explain their reasoning. Talk over voice, write equations in chat or ask `@AI` for a hint.
4. **Check understanding.** Students can revise their answers and say what still feels unclear. The group can try a simpler example, test the idea on a new problem or move on.

## What stays with you

Each session ends with a **Memory** of the questions, explanations and key takeaways. Each student gets a private review of their strengths and gaps. Start another room from past Memories to revisit what needs work.

Colaminar uses **Nebius Token Factory** to plan sessions, write problems and independently check them before students see them. The app runs on Next.js and TypeScript, with Supabase for shared rooms, LiveKit for voice and optional on-device transcription with Moonshine.

[Run locally](docs/setup.md) · [Explore the code](docs/codebase.md)

## Nebius Token Factory

Colaminar recorded **953,349 project tokens** by 22:38 UTC on December 18, 2026.

![Nebius Token Factory usage by model from November 18 to December 18, 2026, updated at 20:58 UTC](docs/nebius-usage.png)

The [server integration](src/lib/ai/models.ts) calls the OpenAI-compatible Token Factory endpoint at `https://api.tokenfactory.nebius.com/v1`. The [setup guide](docs/setup.md#nebius-token-factory) explains how to set a server-only API key and override the model IDs. Use `npm run ai:models` to check availability for your project.

| Task | Model ID and published pricing |
| --- | --- |
| Session planning, chat hints and discussion summaries | [Qwen/Qwen3-30B-A3B-Instruct-2507](https://nebius.com/models/Qwen/Qwen3-30B-A3B-Instruct-2507) |
| Question drafts | [deepseek-ai/DeepSeek-V4.1-Flash-1017](https://nebius.com/models/deepseek-ai/DeepSeek-V4.1-Flash-1017) |
| Independent verification, grading and Session Memory | [deepseek-ai/DeepSeek-V4.1-Flash-1017-fast](https://nebius.com/models/deepseek-ai/DeepSeek-V4.1-Flash-1017-fast) |

### Try a live request

1. Configure Nebius and start a new Individual session with one multiple-choice problem. Try “Energy conservation in a pendulum”. Planning, drafting and an independent solve run before the first question appears.
2. Open **AI activity** in the room header. Match each operation to its model ID, server-measured response time and input/output tokens. The list refreshes while open. The solver receives the question and choices without the draft answer key.
3. Submit an answer, finish the session and open **AI activity** in Session Memory. The original measurements remain available alongside the summary request. Scoring a keyed choice uses the saved answer and makes no grading request.
4. Check the same project, models and time window in Token Factory to confirm usage. Each returned response has its own entry, including background generation and responses that require a retry. The duration includes the server's wait for the full response, which can differ from the student's wait. A dash means usage was unavailable. Offline practice produces no model calls.

Choose **View AI usage** beside **Create a room** on the homepage for totals by model and task. The public view counts each recorded response once across all users in this deployment’s database. It exposes aggregate counts only. **My sessions** includes shared responses and your own private requests in rooms and Memories you can access. Demo calls appear only in the demo’s AI activity panel until you leave or reload the demo. They still incur provider charges.

Thinking tokens are included in output tokens. A dash means no breakdown was reported or saved. Request, session and thinking counts cover only activity recorded by the app. Calls made outside the app after the snapshot can cause project totals to differ from Nebius billing.

The activity log stores operation names, model IDs, timings and token counts. Private follow-ups and revisions appear only to their author. The log excludes prompts, answers, credentials and pre-room file selection.
