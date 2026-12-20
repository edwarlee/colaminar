"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import { defaultTheme, key } from "./boot";
export const themes = [
  defaultTheme,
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
  theme: defaultTheme,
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
