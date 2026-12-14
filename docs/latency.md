# Colaminar latency investigation

14 December 2026 · Local Next.js and live Nebius Token Factory · Pre-change investigation

**For a live demo, select Multiple choice and click Prepare problem on the first agenda item before people arrive.** Inspect the math in the lobby. Starting then reuses that problem, and submitting answers uses its saved key. Allow time for the next problem to be prepared while people answer.

## Staging follow-up

With the compact DeepSeek draft prompt, one live run on an in-memory database took 6.48 seconds to create the lobby. The first problem took 2.52 seconds to draft and 0.98 seconds to verify in the background. After preparation, Start took 13 ms. Grading a correct and a wrong-sign answer together took 3.16 seconds and both verdicts were correct. These are individual observations. The measurements and recommendations below describe the original implementation.

## What students waited for

With two guest browsers, an in-memory database, Learn mode, three multiple-choice problems and “Integration of Vector Fields”, the lobby appeared in 3.68 and 4.77 seconds in two runs. In the first, Start session returned HTTP 504 after 110 seconds. The server logged a timeout on attempt one of a reasoning-tier call. The log does not identify draft versus verification. In the second, Start session took 15.46 seconds, opening private answers took 12 ms on the server, the two answer requests took 21 and 20 ms from the client, and a group AI hint finished in 2.53 seconds. These timings exclude human deliberation.

The following probes called the same planning, generation, grading and reply functions directly. Durations include the provider round trip. They exclude the UI and database. These are small samples taken during the same investigation, with some batches overlapping. They establish examples of delay and failure, not production percentiles. No uploaded files, past Memories, real student records, production database or deployed network path were involved.

| Learn mode, three items | Integration of Vector Fields | Linear Equations |
| --- | ---: | ---: |
| Qwen agenda | 4.29 s | 2.88 s |
| First Auto problem after planning, including repair and verification | 6.22 s | 4.44 s |
| Initial short-answer grading probe, one student | 21.97 s | 12.52 s |
| First visible text from the hint model | 2.54 s | 2.10 s |

Vector calculus gave the model more opportunities to spend time checking orientation, equivalent expressions and notation. The same delays can affect simpler subjects. The title alone does not determine the wait.

## Why some requests take so long

1. **One unbounded output can consume the whole wait.** [The model client](../src/lib/ai/models.ts) waits for complete structured output without specifying a token cap. Three base DeepSeek multiple-choice runs on the same introductory line-integral target took 3.40, 3.40 and 33.84 seconds. The last draft spent 29.74 seconds generating 4,155 completion tokens with zero reported reasoning tokens. The returned JSON had 307,667 consecutive whitespace characters between the key field name and its object. It still parsed. Filtering after receipt cannot recover those seconds. There was no response body to diagnose the separate browser timeout.
2. **Auto permits incompatible fields during generation.** The [question schema](../src/modules/session-engine/problems.ts) allows zero to four options and a nullable key in Auto. The cross-field rule runs in Zod after generation. All three base DeepSeek Auto vector trials and the algebra control initially returned four choices with a null key. Each needed a full second draft. On the fixed vector target, Auto took 8.14 and 7.59 seconds. Explicit multiple choice avoided this particular repair in all three trials.
3. **Independent checks are sequential.** The solver sees the visible problem without the private key. On one advanced Stokes problem the draft took 2.13 seconds and the check 8.09 seconds. A mismatch starts a new draft and solve. Each stage allows two attempts, so the worst case is eight calls sharing 110 seconds. Checks caught real errors, including a draft whose entire question was “Problem 1”. Keep this gate.
4. **Short-answer review solves the problem again.** The [reviewer](../src/modules/session-engine/grading.ts) receives no reference solution from the independent check. It uses default reasoning effort and the last submission waits for the full group review. In the 21.97-second example, 2,468 of 2,546 completion tokens went to reasoning. Keyed multiple choice skips this step.
5. **The first problem gets no automatic head start.** [Preparation](../src/modules/session-engine/preparation.ts) begins for the following problem when private answers open. [Advance](../src/modules/session-engine/phases.ts) waits up to four seconds for a matching unfinished job and can then generate a duplicate. This is a risk identified in code. The initial browser timeout occurred before that path was active.

## What to change first

1. **Bound each stage and record why it ended.** Start experiments with 800 output tokens for a draft, 1,500 for a check and a 10–15 second deadline per stage inside a 30-second interactive budget. Allow more for multi-student grading. Include reasoning tokens in the budget. Reject truncation and incomplete JSON. On a runaway draft, retry once with a compact field guide and the remaining time. If supported, stream privately on the server and abort long whitespace runs outside strings. Show the host which step failed. Log stage, model, attempt, elapsed time, token counts, finish reason, validation category and cache hit only. Keep answers, prompts and raw responses out of logs.
2. **Choose a concrete format before drafting.** Let the agenda set the format when the user selects Auto, or choose it deterministically on the server. Use the existing exact schema for each format. Preserve the host’s explicit choice. Test the first draft for a usable key and valid mathematical notation. In live examples, missing backslashes turned LaTeX commands into literal letters such as `int_C` and `cdot`. One review marked the answer correct but wrote 2 instead of 2π in its reason. Nonempty formulas and a matching letter alone do not ensure correct feedback.
3. **Start one private, verified problem after the lobby opens.** Reuse the existing preparation mechanism with the correct index and unset mastery. Invalidate it on edits, replacement or model changes. Have Start join an active matching job until its deadline, with a stale-worker fallback. Never put the key into a room snapshot. This shifts waiting time into the lobby and can spend credits on abandoned rooms.
4. **Route by task.** Keep Qwen for the outline and test it for brief hints. Keep the current DeepSeek draft with thinking off. Trial DeepSeek Fast with low effort for verification and short-answer review. Consider retaining the verified short-answer solution privately as a reference for grading, with independent review for ambiguous or alternative methods. Keep the reference out of student views and shared chat.

## Nebius results

All candidates were available through the project’s model listing. The alternate settings below were applied only in the probe. [Model selection](../src/lib/ai/models.ts) currently applies the draft and verification flags only to the exact base DeepSeek ID. **Changing the environment variable alone loses both settings.** A Fast run with defaults took 11.68 seconds and spent 901 reasoning tokens on the draft.

For grading, the same student parametrized the counterclockwise unit circle for the field (−y, x, 0), obtained a dot product of 1 and reported circulation 2π. All runs in the table marked it correct. This checks one answer, not grading reliability.

| Model and effort | Individual grading times | Median |
| --- | --- | ---: |
| DeepSeek V4.1 Flash 1017, default | 21.97, 14.28, 15.94 s | 15.94 s |
| Same model, low | 25.01, 15.83, 14.18 s | 15.83 s |
| DeepSeek V4.1 Flash 1017 Fast, low | 2.08, 2.49, 2.57 s | 2.49 s |

- **`deepseek-ai/DeepSeek-V4.1-Flash-1017-fast`** is the strongest candidate for focused testing. On the same tilted-circle Stokes check, both low-effort Fast trials found π in 3.25 and 3.33 seconds. Base took 6.43 and 6.61 seconds. Both rejected equivalent duplicate choices in about 11 seconds. Fast also failed one full generation after two rejected drafts. Nebius lists [Fast](https://nebius.com/models/deepseek-ai/DeepSeek-V4.1-Flash-1017-fast) at twice the per-token price of [base](https://nebius.com/models/deepseek-ai/DeepSeek-V4.1-Flash-1017). Compare cost per accepted result.
- **`Qwen/Qwen3-30B-A3B-Instruct-2507`** started a hint in 0.43 seconds versus 2.54 and 2.76 seconds for the current model. It finished in 3.98 seconds, so the gain was earlier visible text. A full question attempt timed out at 110 seconds.
- **`openai/gpt-oss-120b`** with low effort graded once in 1.17 seconds and solved the fixed Stokes check correctly in 2.33 seconds. Both full problem-generation trials exhausted their replacement attempts. Consider it for checking only after broader tests.
- **`zai-org/GLM-5.3-Flash`** took 67.47 seconds for one problem. Despite the DeepSeek-style flags, it reported 6,609 reasoning tokens in the draft. This tests that configuration only.

Before switching, repeat on a labeled set with wrong signs, equivalent forms, incomplete justifications, invalid questions and multiple students. Alternate models on identical inputs. Compare median and p95 time to a usable result, timeout and retry rates, false acceptances, feedback accuracy and cost. Measure lobby creation, first problem, advance, grading and first visible hint separately. Include production-like database latency and uploaded material in a separate run.
