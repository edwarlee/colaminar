"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Check, ChevronDown, Globe } from "lucide-react";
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
import { glass } from "@/design/components";

const Context = createContext<{
  locale: Locale;
  setLocale: (locale: Locale) => void;
  m: Messages;
}>({
  locale: "en",
  setLocale: () => {},
  m: messages.en,
});

function isLocale(value: string | null): value is Locale {
  return value !== null && (locales as readonly string[]).includes(value);
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => {
    let initial: Locale = "en";
    try {
      const saved = localStorage.getItem(localeKey);
      if (isLocale(saved)) initial = saved;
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
  const id = useId();
  const picker = useRef<HTMLDivElement>(null);
  const { locale, setLocale, m } = useI18n();
  return (
    <div className="cl-lang">
      <button
        type="button"
        className={glass("frosted") + " cl-lang-trigger"}
        popoverTarget={id}
        aria-label={`${localeLabels[locale]} — ${m.nav.language} (${localeNames[locale]})`}
        {...specularProps()}
      >
        <Globe size={16} aria-hidden />
        <span>{localeLabels[locale]}</span>
        <ChevronDown size={15} className="cl-lang-chevron" aria-hidden />
      </button>
      <div
        className={glass("frosted") + " cl-menu cl-lang-menu"}
        id={id}
        popover="auto"
        ref={picker}
      >
        {locales.map((code) => (
          <button
            type="button"
            key={code}
            aria-pressed={code === locale}
            onClick={() => {
              setLocale(code);
              picker.current?.hidePopover?.();
            }}
          >
            <span>{localeNames[code]}</span>
            {code === locale && <Check size={16} />}
          </button>
        ))}
      </div>
    </div>
  );
}
