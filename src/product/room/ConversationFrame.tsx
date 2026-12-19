import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { glass } from "@/design/components";
import { useI18n } from "../i18n";

// Apply widths to the grid at most once per frame. Never rerender the
// discussion or the answer form during a drag.
export function ResizeChat() {
  const { m } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const handle = ref.current!;
    const grid = handle.closest<HTMLElement>(".work-grid")!;
    const panel = handle.parentElement!;
    let width = 0,
      frame = 0,
      origin = 0,
      initial = 0,
      max = 0;
    try {
      width = Number(localStorage.getItem("colaminar:chatWidth")) || 0;
    } catch {}
    function apply(value: number) {
      width = Math.round(Math.min(max, Math.max(288, value)));
      grid.style.setProperty("--chat-width", width + "px");
      handle.setAttribute("aria-valuenow", String(width));
    }
    function fit() {
      max = Math.max(288, Math.min(620, Math.floor(grid.clientWidth * 0.44)));
      handle.setAttribute("aria-valuemax", String(max));
      apply(width || panel.offsetWidth);
    }
    const observer = new ResizeObserver(fit);
    observer.observe(grid);
    fit();
    function start(e: PointerEvent) {
      if (e.button !== 0) return;
      handle.setPointerCapture(e.pointerId);
      origin = e.clientX;
      initial = width;
    }
    function move(e: PointerEvent) {
      if (!handle.hasPointerCapture(e.pointerId)) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => apply(initial + origin - e.clientX));
    }
    function save() {
      try {
        localStorage.setItem("colaminar:chatWidth", String(width));
      } catch {}
    }
    function end(e: PointerEvent) {
      if (!handle.hasPointerCapture(e.pointerId)) return;
      cancelAnimationFrame(frame);
      apply(initial + origin - e.clientX);
      save();
    }
    function key(e: KeyboardEvent) {
      const choices: Record<string, number> = {
        ArrowLeft: width + 24,
        ArrowRight: width - 24,
        Home: 288,
        End: max,
      };
      if (Object.hasOwn(choices, e.key)) {
        e.preventDefault();
        apply(choices[e.key]);
        save();
      }
    }
    handle.addEventListener("pointerdown", start);
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("keydown", key);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      handle.removeEventListener("pointerdown", start);
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("keydown", key);
    };
  }, []);
  return (
    <div
      ref={ref}
      className="chat-split"
      role="separator"
      aria-label={m.chat.resize}
      aria-orientation="vertical"
      aria-valuemin={288}
      tabIndex={0}
    />
  );
}

export function ReadingSheet({
  children,
  compact,
  compose,
  close,
}: {
  children: ReactNode;
  compact: boolean;
  compose: boolean;
  close: () => void;
}) {
  const { m } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const drag = useRef({ y: 0, time: 0 });
  const [closing, setClosing] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current!;
    const trigger = document.activeElement;
    el.showModal();
    el.querySelector<HTMLElement>(
      compose ? "textarea" : "[data-close]",
    )?.focus();
    return () => {
      el.close();
      if (trigger instanceof HTMLElement)
        trigger.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    if (!closing) return;
    const el = ref.current!;
    const animations = el.getAnimations();
    let active = true;
    Promise.allSettled(animations.map((a) => a.finished)).then(() => {
      if (active) close();
    });
    return () => {
      active = false;
    };
  }, [closing, close]);
  return (
    <dialog
      ref={ref}
      aria-label={m.room.conversation}
      className={glass(compact ? "frosted" : "reading") + " chat reading-sheet"}
      data-closing={closing}
      data-mobile={compact}
      onCancel={(e) => {
        e.preventDefault();
        setClosing(true);
      }}
      onClick={(e) => {
        if (
          e.target === e.currentTarget ||
          (e.target as Element).closest("[data-close]")
        )
          setClosing(true);
      }}
    >
      {compact && (
        <div
          className="pull-sheet"
          aria-hidden
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { y: e.clientY, time: e.timeStamp };
            ref.current!.dataset.dragging = "true";
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId))
              ref.current!.style.transform =
                "translateY(" + Math.max(0, e.clientY - drag.current.y) + "px)";
          }}
          onPointerUp={(e) => {
            const dy = e.clientY - drag.current.y;
            const el = ref.current!;
            delete el.dataset.dragging;
            if (
              dy > el.offsetHeight * 0.24 ||
              (dy > 32 && dy / (e.timeStamp - drag.current.time) > 0.6)
            )
              setClosing(true);
            el.style.transform = "";
          }}
          onPointerCancel={() => {
            const el = ref.current!;
            delete el.dataset.dragging;
            el.style.transform = "";
          }}
        />
      )}
      {children}
    </dialog>
  );
}
