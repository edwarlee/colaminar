"use client";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";

import { key } from "./boot";
export const themes = [
  "Aurora",
  "Abyss",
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
      <div className="cl-wall-art" />
      <div className="cl-wall-veil" />
      <div className="cl-light" ref={light} />
    </div>
  );
}
