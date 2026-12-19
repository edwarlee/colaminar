import { z } from "zod";
import { aiCall, type Message, type AiCall } from "@/lib/contracts";
import {
  demoMessageLimit,
  historyLimit,
  type DemoRequest,
  type Line,
} from "@/lib/demo";

export function line(message: Message): Line {
  return {
    author: message.author as Line["author"],
    text: message.text.slice(0, demoMessageLimit),
  };
}

export function recent(messages: Message[]) {
  return messages
    .filter((m) => !m.streaming)
    .slice(-historyLimit)
    .map(line);
}

export async function requestDemo(body: DemoRequest, signal: AbortSignal) {
  const response = await fetch("/api/demo", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-colaminar": "1" },
    credentials: "omit",
    body: JSON.stringify(body),
    signal: AbortSignal.any([signal, AbortSignal.timeout(22000)]),
  });
  if (!response.ok) throw response.status;
  return response;
}

const measurements = z.object({ activity: z.array(aiCall).optional() });
export function calls(data: unknown) {
  return measurements.parse(data).activity ?? [];
}

export async function readReply(
  response: Response,
  render: (text: string) => void,
  record: (activity: AiCall[]) => void,
) {
  const reader = response
    .body!.pipeThrough(new TextDecoderStream())
    .getReader();
  let buffer = "",
    text = "";
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) throw Error();
      buffer += chunk.value;
      const frames = buffer.split("\n");
      buffer = frames.pop()!;
      for (const frame of frames) {
        const token = JSON.parse(frame);
        if (token === null && text.trim()) return text.trim();
        if (typeof token !== "string") {
          record(calls(token));
          continue;
        }
        text += token;
        if (token) render(text);
      }
    }
  } finally {
    await reader.cancel();
  }
}
