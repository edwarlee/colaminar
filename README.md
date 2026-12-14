<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/design/colaminar-dark.svg">
    <img src="public/design/colaminar-light.svg" alt="Colaminar" width="270">
  </picture>
</h1>

**Colaminar is a live study room where students teach each other.** Everyone tries the same problem privately before anyone explains it. AI prepares the questions, gives individual feedback and helps the group decide what to practice next.

![Example study room with three students working on a line integral, a private answer and confidence rating, and a group conversation](docs/study-room.png)

## Inside a study session

1. **Bring a topic.** Start with a question, lecture notes or a worksheet. Colaminar builds an editable agenda. Invite classmates with a six-character code. Guests can join without an account.
2. **Think independently.** Each student submits an answer and a confidence rating. Everyone gets private feedback once the group has answered. In Exam mode, AI hints stay locked until then.
3. **Teach each other.** Colaminar can invite someone who got it right to explain their reasoning. Talk over voice, write equations in chat or ask `@AI` for a hint.
4. **Check understanding.** Students can revise their answers and say what still feels unclear. The group can try a simpler example, test the idea on a new problem or move on.

## What stays with you

Each session ends with a **Memory** of the questions, explanations and key takeaways. Each student gets a private review of their strengths and gaps. Start another room from past Memories to revisit what needs work.

Colaminar uses **Nebius Token Factory** to plan sessions, write problems and independently check them before students see them. The app runs on Next.js and TypeScript, with Supabase for shared rooms, LiveKit for voice and optional on-device transcription with Moonshine.

[Run locally](docs/setup.md) · [Explore the code](docs/codebase.md)
