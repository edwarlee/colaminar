import { useEffect, useRef, useState } from "react";
import type { z } from "zod";
import type { Message, AiCall } from "@/lib/contracts";
import {
  demoMessageLimit,
  followup,
  guidance,
  peerChecks,
  reflection,
  revision,
  welcome,
  type Choice,
  type DemoRequest,
  type Line,
} from "@/lib/demo";
import type { StudyCommand } from "@/lib/room-commands";
import { useI18n } from "../i18n";
import { useApp } from "../shell";
import type { RoomController } from "../room/StudyRoom";
import { calls, line, readReply, recent, requestDemo } from "./client";
import { useDemoCopy } from "./copy";
import {
  roomView,
  speakers,
  start,
  visitor,
  type Round,
  type Study,
} from "./session";

export function useDemoRoom() {
  const { locale, m } = useI18n();
  const d = useDemoCopy();
  const { run, busy, pause } = useApp();
  const [study, setStudy] = useState<Study>(start);
  const [messages, setMessages] = useState<Message[]>([]);
  const [activity, setActivity] = useState<AiCall[]>([]);
  const [progress, setProgress] = useState("");
  const active = useRef<AbortController | null>(null);
  const sequence = useRef(0);
  const room = roomView(study, messages, d, m, locale);
  const { index, rounds } = study;
  const current = rounds[index];
  const context = { locale, index };

  function message(
    author: Line["author"],
    text: string,
    replyTo?: string,
  ): Message {
    return {
      id: String(++sequence.current),
      author,
      text,
      replyTo: replyTo ?? null,
      streaming: false,
      kind: author === "AI" ? "ai" : author === visitor ? "human" : "partner",
      created: new Date().toISOString(),
    };
  }
  function record(calls: AiCall[]) {
    if (calls.length) setActivity((existing) => [...existing, ...calls]);
  }
  async function ask<T>(
    request: DemoRequest,
    schema: z.ZodType<T>,
    signal: AbortSignal,
  ) {
    const response = await requestDemo(request, signal);
    const data: unknown = await response.json();
    signal.throwIfAborted();
    record(calls(data));
    return schema.parse(data);
  }

  // Serialize room operations and never publish late replies after navigation.
  async function perform(work: (signal: AbortSignal) => Promise<void>) {
    if (active.current) return false;
    const controller = new AbortController();
    active.current = controller;
    try {
      return await run(async () => {
        try {
          await work(controller.signal);
        } catch (error) {
          if (!controller.signal.aborted)
            throw Error(error === 429 ? d.limited : d.unavailable);
        }
      });
    } finally {
      active.current = null;
      setProgress("");
    }
  }

  async function join(signal: AbortSignal) {
    const data = await ask({ type: "join", ...context }, welcome, signal);
    const initial = [message("Leo", data.Leo), message("Maya", data.Maya)];
    setMessages((feed) => [...feed, ...initial]);
    setStudy((state) => ({ ...state, split: data.split }));
    return data.split;
  }

  useEffect(() => {
    setStudy((state) => ({ ...state, startedAt: Date.now() }));
    const cancel = () => active.current?.abort();
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) location.reload();
    };
    window.addEventListener("pagehide", cancel);
    window.addEventListener("pageshow", restore);
    return () => {
      cancel();
      window.removeEventListener("pagehide", cancel);
      window.removeEventListener("pageshow", restore);
    };
  }, []);
  useEffect(() => {
    pause(room.phase === "DIAGNOSTIC_SUBMIT");
    return () => pause(false);
  }, [room.phase, pause]);
  useEffect(() => {
    if (study.split !== undefined || study.finished) return;
    // Let locale hydration and Strict Mode's cleanup finish before inference.
    const timer = window.setTimeout(
      () =>
        void perform(async (signal) => {
          await join(signal);
        }),
      80,
    );
    return () => clearTimeout(timer);
  }, [index, study.split, study.finished, locale]);

  function save(round: Round) {
    setStudy((state) => ({
      ...state,
      rounds: [...state.rounds.slice(0, index), round],
    }));
  }

  async function finish(signal: AbortSignal) {
    setProgress(m.stage.creatingMemory);
    const [first, second] = rounds;
    const notes = first
      ? await ask(
          {
            type: "memory",
            locale,
            history: recent(messages),
            answer: first.answer,
            confidence: first.confidence,
            transfer: second?.answer,
            takeaways: rounds.map((item) => item.takeaway ?? ""),
          },
          reflection,
          signal,
        )
      : undefined;
    setStudy((state) => ({
      ...state,
      finished: { notes, date: new Date().toISOString() },
    }));
  }

  function act(command: StudyCommand) {
    return perform(async (signal) => {
      if (command.op === "end") return finish(signal);
      if (command.op === "answer" && !current) {
        const options = index ? d.second : d.first;
        const answer = (Object.keys(options) as Choice[]).find(
          (key) => options[key] === command.answer,
        );
        if (!answer) return;
        const split = study.split ?? (await join(signal));
        const { reason, hint, cue, Maya, Leo } = await ask(
          {
            type: "review",
            ...context,
            split,
            history: recent(messages),
            answer,
            confidence: command.level,
          },
          guidance,
          signal,
        );
        const opening = [message("Maya", Maya), message("Leo", Leo)];
        setMessages((feed) => [...feed, ...opening]);
        save({
          answer,
          confidence: command.level,
          cue,
          feedback: {
            reason,
            hint,
            verdict: answer === "equal" ? "Correct" : "Incorrect",
          },
        });
        return;
      }
      if (!current) return;
      switch (command.op) {
        case "ready": {
          if (current.partners) return;
          const checks = await ask(
            { type: "ready", ...context, history: recent(messages) },
            peerChecks,
            signal,
          );
          save({ ...current, partners: [checks.Maya, checks.Leo] });
          break;
        }
        case "check":
          if (current.partners)
            save({
              ...current,
              check: command.check,
              takeaway: command.takeaway.trim(),
            });
          break;
        case "advance":
          if (!current.check) return;
          if (index === 1) return finish(signal);
          setStudy({ ...study, index: 1, split: undefined });
          break;
        case "followup": {
          const thread = current.thread ?? [];
          const { reply } = await ask(
            {
              type: "followup",
              ...context,
              answer: current.answer,
              question: command.question,
              thread: thread.slice(-4).map((turn) => ({
                ...turn,
                question: turn.question.slice(0, demoMessageLimit),
              })),
            },
            followup,
            signal,
          );
          save({
            ...current,
            thread: [...thread, { question: command.question, reply }],
          });
          break;
        }
        case "revise": {
          if (!current.partners || current.revision) return;
          const feedback = await ask(
            { type: "revise", ...context, revision: command.answer },
            revision,
            signal,
          );
          save({ ...current, revision: { answer: command.answer, feedback } });
          break;
        }
      }
    });
  }

  async function sendChat(text: string, replyTo?: string) {
    const quote = messages.find((msg) => msg.id === replyTo);
    const transcript = [...messages, message(visitor, text.trim(), replyTo)];
    let completed = 0;
    await perform(async (signal) => {
      setMessages([...transcript]);
      for (const speaker of speakers(text, quote?.author)) {
        const pending = message(speaker, "…");
        function preview(text: string) {
          signal.throwIfAborted();
          setMessages([...transcript, { ...pending, text, streaming: true }]);
        }
        preview("…");
        try {
          const response = await requestDemo(
            {
              type: "chat",
              ...context,
              speaker,
              phase: current ? "discuss" : "predict",
              history: recent(transcript),
              quoted: quote && line(quote),
            },
            signal,
          );
          const text = await readReply(response, preview, record);
          signal.throwIfAborted();
          transcript.push({ ...pending, text });
          completed++;
        } finally {
          if (!signal.aborted)
            setMessages(completed ? [...transcript] : messages);
        }
      }
    }).then((ok) => {
      if (!ok && !completed) throw Error(m.chat.sendFailed);
    });
  }

  const controller = {
    room,
    disconnected: false,
    progress,
    act,
    sendChat,
    activity,
    chatBusy: busy,
    chatLimit: demoMessageLimit,
  } satisfies RoomController;
  return { study, controller };
}
