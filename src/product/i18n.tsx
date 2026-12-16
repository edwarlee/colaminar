"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  localeKey,
  localeLabels,
  localeNames,
  locales,
  messages,
  resolveLocale,
  type Locale,
  type Messages,
} from "@/lib/i18n";
import { specularProps } from "@/design/appearance";
import { Segmented, glass } from "@/design/components";

const Context = createContext<{
  locale: Locale;
  setLocale: (locale: Locale) => void;
  m: Messages;
}>({
  locale: "en",
  setLocale: () => {},
  m: messages.en,
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => {
    let initial: Locale = "en";
    try {
      const saved = localStorage.getItem(localeKey);
      if (saved === "en" || saved === "de") initial = saved;
      else initial = resolveLocale(navigator.language);
    } catch {
      initial = resolveLocale(
        typeof navigator !== "undefined" ? navigator.language : "en",
      );
    }
    setLocaleState(initial);
    document.documentElement.lang = initial;
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    document.documentElement.lang = next;
    try {
      localStorage.setItem(localeKey, next);
    } catch {
      /* Ephemeral preferences in restricted browsers. */
    }
  }, []);

  return (
    <Context.Provider value={{ locale, setLocale, m: messages[locale] }}>
      {children}
    </Context.Provider>
  );
}

export function useI18n() {
  return useContext(Context);
}

export function LanguageSwitcher() {
  const { locale, setLocale, m } = useI18n();
  return (
    <div className={glass("frosted") + " cl-lang"} {...specularProps()}>
      <Segmented<Locale>
        label={m.nav.language}
        value={locale}
        options={locales.map((code) => ({
          value: code,
          label: localeNames[code],
          icon: <span>{localeLabels[code]}</span>,
        }))}
        onChange={setLocale}
      />
    </div>
  );
}
