"use client";
import { useEffect, useRef, useState } from "react";
import type { RoomView } from "@/lib/contracts";
import type {
  HostCommand,
  StudyCommand,
  RoomCommand,
} from "@/lib/room-commands";
import { roomTiming } from "@/lib/config/limits";
import { supabase } from "../client";
import { useApp } from "../shell";
import { roomRequest } from "./requests";

export function useRoom(code: string, userId: string) {
  const { config, run, fail, pause } = useApp();
  const [room, setRoom] = useState<RoomView>();
  const [progress, setProgress] = useState("");
  const [disconnected, setDisconnected] = useState(false);
  const mounted = useRef(true);
  const requestNumber = useRef(0),
    lastApplied = useRef(0),
    signalCursor = useRef(0);
  const recentSignals = useRef<RoomView["signals"]>([]);
  const phaseChanged = useRef<(() => void) | null>(null);

  // A poll or realtime refresh may confirm a transition before the original
  // request returns. Its pending state belongs to the previous stage only.
  useEffect(() => {
    return () => {
      phaseChanged.current?.();
      phaseChanged.current = null;
    };
  }, [code, room?.phase, room?.index]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      pause(false);
    };
  }, [pause]);

  useEffect(() => {
    requestNumber.current = 0;
    lastApplied.current = 0;
    signalCursor.current = 0;
    recentSignals.current = [];
    setRoom(undefined);
  }, [code]);

  async function refresh() {
    const ticket = ++requestNumber.current;
    const view = await roomRequest(code, {
      op: "view",
      after: signalCursor.current,
    });
    if (!mounted.current) return;
    // Retain incoming WebRTC signals across overlapping refreshes so AudioSession never drops them.
    if (view.signals.length) {
      const merged = new Map<number, RoomView["signals"][number]>();
      for (const s of recentSignals.current) merged.set(s.id, s);
      for (const s of view.signals) merged.set(s.id, s);
      recentSignals.current = [...merged.values()]
        .sort((a, b) => a.id - b.id)
        .slice(-100);
      signalCursor.current = Math.max(
        signalCursor.current,
        recentSignals.current.at(-1)?.id ?? 0,
      );
    }
    // Realtime and polling may overlap. Never replace a newer snapshot with an older response.
    if (ticket < lastApplied.current) return;
    lastApplied.current = ticket;
    setDisconnected(false);
    // Polling also carries presence. Keep the notebook stable when only peers' status changes.
    const signals = recentSignals.current;
    setRoom((previous) => {
      if (previous?.id === view.id && previous.version > view.version)
        return previous;
      const feed = previous?.messages;
      const unchanged =
        feed &&
        feed.length === view.messages.length &&
        feed.every((m, i) => {
          const next = view.messages[i];
          return (
            m.id === next.id &&
            m.text === next.text &&
            m.streaming === next.streaming
          );
        });
      return {
        ...view,
        messages: unchanged ? feed : view.messages,
        signals,
      };
    });
    if (view.memoryId)
      location.replace("/memory/" + encodeURIComponent(view.memoryId));
  }
  useEffect(() => {
    let active = true;
    const update = () => {
      if (active) void refresh().catch(() => active && setDisconnected(true));
    };
    void refresh().catch((err) => active && fail(err));
    const timer = setInterval(
      update,
      config.cloud ? roomTiming.cloudPollMs : roomTiming.localPollMs,
    );
    const channel =
      config.cloud && room?.id
        ? supabase()
            .channel("study:" + room.id, {
              config: { private: true, presence: { key: userId } },
            })
            .on("broadcast", { event: "refresh" }, update)
            .on("presence", { event: "sync" }, update)
            .subscribe((status) => {
              if (status === "SUBSCRIBED")
                void channel?.track({ online: true });
            })
        : null;
    return () => {
      active = false;
      clearInterval(timer);
      if (channel) void supabase().removeChannel(channel);
    };
  }, [code, room?.id, userId, config.cloud]);
  useEffect(() => {
    pause(room?.phase === "DIAGNOSTIC_SUBMIT");
    if (room?.phase === "PEER_EXPLAIN" && room.members.length > 1) {
      const timer = setInterval(
        () => void roomRequest(code, { op: "nudge" }).catch(() => {}),
        roomTiming.nudgeIntervalMs,
      );
      return () => clearInterval(timer);
    }
  }, [room?.phase, room?.members.length, code, pause]);

  async function send(
    command: StudyCommand | HostCommand | Extract<RoomCommand, { op: "chat" }>,
  ) {
    if (!room) return;
    let actionError: unknown;
    try {
      const result = await roomRequest(code, command, room.version);
      if (command.op === "ready" && result?.phase === "COMPREHENSION_CHECK") {
        // The transition keeps the same question and private feedback.
        // A newer snapshot may already include this student's check-in.
        setRoom((current) =>
          current?.id === room.id && current.version === room.version
            ? { ...current, phase: result.phase, version: result.version }
            : current,
        );
        void refresh().catch(() => {
          if (mounted.current) setDisconnected(true);
        });
        return;
      }
    } catch (error) {
      actionError = error;
    }
    // A rejected version means another student has already advanced the room.
    // Never mask a command error or fail a succeeded mutation because of a transient refresh hiccup.
    try {
      await refresh();
    } catch {
      if (mounted.current) setDisconnected(true);
    }
    if (actionError) throw actionError;
  }

  return {
    room,
    disconnected,
    progress,
    act: (command: StudyCommand) =>
      run(async () => {
        if (!room) return;
        const ending =
          command.op === "end" ||
          (command.op === "advance" &&
            room.phase === "COMPREHENSION_CHECK" &&
            room.index === room.plan.concepts.length - 1);
        const review =
          command.op === "advance" && room.phase === "DIAGNOSTIC_SUBMIT";
        if (ending) setProgress("Creating your session Memory");
        else if (review) setProgress("Reviewing answers");
        else if (
          command.op === "problem" ||
          (command.op === "advance" &&
            ["LOBBY", "COMPREHENSION_CHECK"].includes(room.phase))
        )
          setProgress("Preparing the next problem");
        else if (command.op === "revisit")
          setProgress("Revisiting this concept");
        try {
          if (command.op === "ready" || command.op === "answer") {
            const changed = new Promise<void>((resolve) => {
              phaseChanged.current = resolve;
            });
            try {
              await Promise.race([send(command), changed]);
            } finally {
              phaseChanged.current = null;
            }
          } else {
            await send(command);
          }
        } finally {
          setProgress("");
        }
      }),
    sendChat: (text: string, replyTo?: string) =>
      send({ op: "chat", text, replyTo }),
    manage: (command: HostCommand) => run(() => send(command)),
  };
}
