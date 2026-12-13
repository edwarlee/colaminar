import { useEffect, useRef, useState } from "react";
import type { RoomView } from "@/lib/contracts";
import type { StudyCommand, RoomCommand } from "@/lib/room-commands";
import { roomTiming } from "@/lib/config/limits";
import { supabase } from "../client";
import { useApp } from "../shell";
import { roomRequest } from "./requests";

export function useRoom(code: string, userId: string) {
  const { config, run, fail, pause } = useApp();
  const [room, setRoom] = useState<RoomView>();
  const [progress, setProgress] = useState("");
  const [disconnected, setDisconnected] = useState(false);
  const requestNumber = useRef(0),
    lastApplied = useRef(0),
    signalCursor = useRef(0);
  async function refresh() {
    const ticket = ++requestNumber.current;
    const view = await roomRequest(code, {
      op: "view",
      after: signalCursor.current,
    });
    // Realtime and polling may overlap. Never replace a newer snapshot with an older response.
    if (ticket < lastApplied.current) return;
    lastApplied.current = ticket;
    signalCursor.current = view.signals.at(-1)?.id ?? signalCursor.current;
    setDisconnected(false);
    setRoom(view);
    if (view.memoryId) location.replace("/memory/" + view.memoryId);
  }
  useEffect(() => {
    let active = true;
    const update = () => {
      if (active) void refresh().catch(() => setDisconnected(true));
    };
    void refresh().catch(fail);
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
    command: StudyCommand | Extract<RoomCommand, { op: "chat" }>,
  ) {
    if (!room) return;
    try {
      await roomRequest(code, command, room.version);
    } finally {
      // A rejected version means another student has already advanced the room.
      await refresh();
    }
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
          await send(command);
        } finally {
          setProgress("");
        }
      }),
    sendChat: (text: string) => send({ op: "chat", text }),
  };
}
