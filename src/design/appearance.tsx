"use client";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";

import { key } from "./boot";
export const themes = [
  "Aurora",
  "Abyss",
  "Racing Green",
  "Iris",
  "Dawn",
  "Glacier",
  "Monochrome",
] as const;
export type Theme = (typeof themes)[number];
export const modes = ["Light", "Dark", "System"] as const;
type Preferences = {
  theme: Theme;
  mode: (typeof modes)[number];
  still: boolean;
  solid: boolean;
};
export const defaults: Preferences = {
  theme: "Aurora",
  mode: "System",
  still: false,
  solid: false,
};
const Context = createContext<{
  prefs: Preferences;
  update: (change: Partial<Preferences>) => void;
  dark: boolean;
} | null>(null);
export function useAppearance() {
  const context = useContext(Context);
  if (!context) throw Error("Mount AppearanceProvider first");
  return context;
}
export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState(defaults);
  const [systemDark, setDark] = useState(false);
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const sync = () => setDark(media.matches);
    sync();
    media.addEventListener("change", sync);
    const d = document.documentElement.dataset;
    setPrefs({
      mode: modes.find((m) => m === d.mode) ?? defaults.mode,
      theme: themes.find((t) => t === d.theme) ?? defaults.theme,
      still: d.still === "true",
      solid: d.solid === "true",
    });
    return () => media.removeEventListener("change", sync);
  }, []);
  function update(change: Partial<Preferences>) {
    setPrefs((current) => {
      const next = { ...current, ...change };
      Object.assign(document.documentElement.dataset, next);
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        /* Ephemeral preferences in restricted browsers. */
      }
      return next;
    });
  }
  return (
    <Context.Provider
      value={{
        prefs,
        update,
        dark: prefs.mode === "Dark" || (prefs.mode === "System" && systemDark),
      }}
    >
      {children}
    </Context.Provider>
  );
}

/**
 * Lightweight pointer-reactive specular catchlight props for floating Liquid Glass.
 * Updates CSS custom properties directly on the element without React re-renders.
 */
export function specularProps() {
  return {
    "data-specular": "",
    onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
      if (e.pointerType !== "mouse") return;
      const el = e.currentTarget;
      const rect = el.getBoundingClientRect();
      el.style.setProperty("--gx", `${e.clientX - rect.left}px`);
      el.style.setProperty("--gy", `${e.clientY - rect.top}px`);
      el.style.setProperty("--g-on", "1");
    },
    onPointerLeave: (e: ReactPointerEvent<HTMLElement>) => {
      e.currentTarget.style.setProperty("--g-on", "0");
    },
  };
}

export function Wallpaper({ paused = false }: { paused?: boolean }) {
  const id = useId();
  const light = useRef<HTMLDivElement>(null);
  const { prefs } = useAppearance();
  useEffect(() => {
    if (paused || prefs.still || prefs.solid) return;
    const glow = light.current!;
    const media = matchMedia(
      "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) and (not (prefers-reduced-transparency: reduce))",
    );
    let frame = 0;
    function hide() {
      cancelAnimationFrame(frame);
      glow.style.opacity = "0";
    }
    function move(event: PointerEvent) {
      if (event.pointerType !== "mouse") return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        glow.style.transform =
          "translate3d(" + event.clientX + "px," + event.clientY + "px,0)";
        glow.style.opacity = "1";
      });
    }
    function sync() {
      hide();
      if (media.matches) window.addEventListener("pointermove", move);
      else window.removeEventListener("pointermove", move);
    }
    sync();
    media.addEventListener("change", sync);
    document.documentElement.addEventListener("pointerleave", hide);
    return () => {
      hide();
      media.removeEventListener("change", sync);
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", hide);
    };
  }, [paused, prefs.still, prefs.solid]);
  return (
    <div aria-hidden className="cl-wall" data-paused={paused}>
      <svg viewBox="0 0 1600 1000" preserveAspectRatio="none" focusable="false">
        <defs>
          <linearGradient id={id + "-veil"} x1="0" x2="1" y1=".9" y2=".1">
            <stop stopColor="light-dark(#727df7,#3739a5)" />
            <stop offset=".35" stopColor="light-dark(#72c5ff,#1059bf)" />
            <stop offset=".6" stopColor="light-dark(#67f2df,#00a6a6)" />
            <stop offset=".9" stopColor="light-dark(#b397ff,#6843d5)" />
            <stop offset="1" stopColor="light-dark(#f3c1ff,#a647b9)" />
          </linearGradient>
          <linearGradient id={id + "-glow"}>
            <stop stopColor="light-dark(#72f5e4,#008480)" />
            <stop offset=".48" stopColor="light-dark(#f1fcff,#163080)" />
            <stop offset="1" stopColor="light-dark(#ffd3f1,#983fc7)" />
          </linearGradient>
        </defs>
        <path
          fill={`url(#${id}-veil)`}
          d="M-180 800 C400 -340 790 900 1290 -70 L1710 -70 C1130 1100 530 -40 -180 1210Z"
        />
        <path
          fill={`url(#${id}-glow)`}
          d="M-100 490 C450 90 790 1030 1660 80 L1660 260 C810 1210 390 190 -100 770Z"
        />
        <path
          fill="light-dark(#7d8cff88,#3937a785)"
          d="M-20 830 Q340 560 840 780 T1690 560 L1690 1000 Q1330 1120 770 850 T-20 1200Z"
        />
      </svg>
      <div className="cl-light" ref={light} />
    </div>
  );
}
