import type * as Moonshine from "@moonshine-ai/moonshine-wasm";
import type { Config } from "@/lib/contracts";
import { speechTiming, textLimits } from "@/lib/config/limits";
import { modelUrls, speechLanguages, type SpeechLanguage } from "@/lib/speech";
import { SPEECH_RATE } from "./activity";

// Every engine receives 16 kHz mono speech segments and reports finished lines.
// Add an engine here to try another recognizer without touching the room.
export type SpeechEngine = {
  readonly language: SpeechLanguage;
  push(pcm: Float32Array): void;
  // The speaker paused. Lets the engine finish the current line.
  pause(): void;
  close(): void;
};
type Handlers = {
  line: (text: string, durationMs: number) => void;
  progress: (fraction: number) => void;
  error: (error: Error) => void;
};

// Copied from the npm package by scripts/vendor.mjs so its worker and WebAssembly
// load from this origin. Bump both together when upgrading @moonshine-ai/moonshine-wasm.
const runtime = "/vendor/moonshine-wasm/index.js";

function clampDuration(durationMs: number) {
  return Math.max(0, Math.min(speechTiming.maxUtteranceMs, Math.round(durationMs)));
}

async function moonshine(
  language: SpeechLanguage,
  models: string,
  on: Handlers,
  signal?: AbortSignal,
): Promise<SpeechEngine> {
  const model = speechLanguages[language].model;
  if (!model.browser)
    throw Error(
      speechLanguages[language].label +
        " transcription is not available in the browser yet. The host can switch the speech language to English.",
    );
  if (!globalThis.crossOriginIsolated)
    throw Error(
      "On-device transcription needs a page reload in a current Chrome, Edge, Firefox or Safari.",
    );
  const lib = (await import(
    /* webpackIgnore: true */ /* turbopackIgnore: true */ runtime
  )) as typeof Moonshine;
  if (signal?.aborted) throw Error("Transcription cancelled.");
  const host = new lib.SttWorkerHost();
  const stream = "microphone";
  const onAbort = () => host.close();
  signal?.addEventListener("abort", onAbort, { once: true });
  // Files fetched by URL report bytes without a total, so use the registry's size.
  host.onProgress = (_, loaded) =>
    on.progress(Math.min(0.99, loaded / model.bytes));
  try {
    await host.loadTranscriber({
      transcriberId: model.id,
      modelArch: lib.ModelArch[model.arch],
      source: { kind: "urls", files: modelUrls(model, models) },
    });
    if (signal?.aborted) throw Error("Transcription cancelled.");
    await host.createStream(model.id, stream);
    host.setListener(stream, {
      onLineCompleted: ({ line }) => {
        const text = line.text.trim().slice(0, textLimits.utterance);
        if (text) on.line(text, clampDuration(line.duration * 1000));
      },
      onError: ({ error }) => on.error(error),
    });
    await host.start(stream);
    if (signal?.aborted) throw Error("Transcription cancelled.");
  } catch (error) {
    signal?.removeEventListener("abort", onAbort);
    host.close();
    throw error;
  }
  signal?.removeEventListener("abort", onAbort);
  on.progress(1);
  // A second of silence lets the model's own detector close the line.
  const silence = new Float32Array(SPEECH_RATE);
  let closed = false;
  return {
    language,
    push: (pcm) => !closed && host.addAudio(stream, pcm, SPEECH_RATE),
    pause: () => !closed && host.addAudio(stream, silence, SPEECH_RATE),
    close() {
      if (closed) return;
      closed = true;
      // Flush the last line, then release the worker and the model memory.
      void host
        .stop(stream)
        .catch(() => {})
        .finally(() => host.close());
    },
  };
}

// Browser tests have no model. Each speech segment becomes a fixed line.
function simulated(language: SpeechLanguage, on: Handlers): SpeechEngine {
  let samples = 0,
    closed = false;
  on.progress(1);
  return {
    language,
    push: (pcm) => {
      samples += pcm.length;
    },
    pause() {
      if (!closed && samples > SPEECH_RATE * 0.2)
        on.line(
          "Simulated speech about the current question",
          clampDuration((samples / SPEECH_RATE) * 1000),
        );
      samples = 0;
    },
    close: () => {
      closed = true;
    },
  };
}

export function openEngine(
  speech: Config["speech"],
  language: SpeechLanguage,
  on: Handlers,
  signal?: AbortSignal,
) {
  return speech.engine === "simulated"
    ? Promise.resolve(simulated(language, on))
    : moonshine(language, speech.models, on, signal);
}
