import { z } from "zod";

// The single registry for on-device speech recognition. To swap a model, change its entry.
// To add a language, add an entry here; the room picker, defaults and loader follow it.
// Paths mirror https://download.moonshine.ai/model/<id>/<version>/<file>, which a
// self-hosted mirror (SPEECH_MODEL_URL) must reproduce.
export type SpeechModel = {
  id: string;
  version: string;
  arch: "TinyStreaming" | "SmallStreaming" | "MediumStreaming";
  files: readonly string[];
  // Sum of the file sizes, used for download progress and the consent notice.
  bytes: number;
  // Moonshine publishes non-English models under its Community License. Check before commercial use.
  license: "MIT" | "Moonshine Community License";
  // False while the bundled browser runtime cannot load this model's files.
  browser: boolean;
};

// The browser runtime (@moonshine-ai/moonshine-wasm 0.1.6) loads a single frontend.ort.
// Releases from quantized_26_08_21 on split it into frontend.model.ort and frontend.weights.ort,
// which that runtime rejects. German exists only in the split format so far.
const singleFrontend = [
  "adapter.ort",
  "cross_kv.ort",
  "decoder_kv.ort",
  "encoder.ort",
  "frontend.ort",
  "streaming_config.json",
  "tokenizer.bin",
] as const;
const splitFrontend = [
  "adapter.ort",
  "cross_kv.ort",
  "decoder_kv.ort",
  "encoder.ort",
  "frontend.model.ort",
  "frontend.weights.ort",
  "streaming_config.json",
  "tokenizer.bin",
] as const;

export const speechLanguages = {
  en: {
    label: "English",
    model: {
      id: "medium-streaming-en",
      version: "quantized_26_07_30",
      arch: "MediumStreaming",
      files: singleFrontend,
      bytes: 304_690_919,
      license: "MIT",
      browser: true,
    },
  },
  de: {
    label: "Deutsch",
    model: {
      id: "small-streaming-de",
      version: "quantized_26_11_07",
      arch: "SmallStreaming",
      files: splitFrontend,
      bytes: 121_586_543,
      license: "Moonshine Community License",
      // Enable together with a moonshine-wasm release that loads split frontends.
      browser: false,
    },
  },
} as const satisfies Record<string, { label: string; model: SpeechModel }>;

export type SpeechLanguage = keyof typeof speechLanguages;
export const fallbackLanguage: SpeechLanguage = "en";
export const speechLanguage = z.enum(
  Object.keys(speechLanguages) as [SpeechLanguage, ...SpeechLanguage[]],
);
export const defaultModelHost = "https://download.moonshine.ai";

// Languages without a model fall back to English.
export function languageFor(locale?: string | null): SpeechLanguage {
  const base = (locale ?? "").toLowerCase().split(/[-_]/)[0];
  return speechLanguage.safeParse(base).data ?? fallbackLanguage;
}

export function modelUrls(model: SpeechModel, host: string) {
  const root = host.replace(/\/+$/, "") + "/model/" + model.id + "/";
  return Object.fromEntries(
    model.files.map((file) => [file, root + model.version + "/" + file]),
  );
}
