"use client";

import { useEffect, useRef } from "react";
import { MemoryView } from "../memory/Detail";
import { RoomWorkspace } from "../room/StudyRoom";
import { useDemoCopy } from "./copy";
import { memoryView, visitor } from "./session";
import { useDemoRoom } from "./use-demo-room";

export function Demo() {
  const d = useDemoCopy();
  const { study, controller } = useDemoRoom();
  const room = controller.room;
  const step = room.phase + room.index;
  const previous = useRef(step);
  useEffect(() => {
    if (previous.current === step) return;
    previous.current = step;
    if (document.activeElement?.closest(".chat")) return;
    const title = document.querySelector<HTMLElement>(
      ".stage h2, .memory-header h1",
    );
    if (title) {
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
      const scroller = title.closest(".study");
      if (room.phase === "DIAGNOSTIC_SUBMIT" || room.phase === "COMPLETED") {
        scroller?.scrollTo(0, 0);
        window.scrollTo(0, 0);
      } else {
        scroller
          ?.querySelector(
            room.phase === "PEER_EXPLAIN" ? ".spotlight-panel" : ".cl-field",
          )
          ?.scrollIntoView({ block: "nearest" });
      }
    }
  }, [step]);

  return study.finished ? (
    <MemoryView
      record={{ ...memoryView(study, room, d), activity: controller.activity }}
      hideMastery={study.rounds.some((round) => !round.check)}
      continueHref="/rooms/new?demo=free-fall"
    />
  ) : (
    <RoomWorkspace userId={visitor} controller={controller} />
  );
}
