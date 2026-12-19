"use client";
import { useRef, useId } from "react";
import { Sun, Moon, Monitor, ChevronDown, Check } from "lucide-react";
import { themes, useAppearance, specularProps } from "./appearance";
import { Segmented, glass } from "./components";

export function AppearanceControls({
  labels,
}: {
  labels?: {
    theme: string;
    appearance: string;
    light: string;
    dark: string;
    system: string;
  };
}) {
  const id = useId();
  const { prefs, update } = useAppearance();
  const picker = useRef<HTMLDivElement>(null);
  return (
    <div className="cl-appearance">
      <button
        type="button"
        className={glass("frosted") + " cl-theme"}
        popoverTarget={id}
        aria-label={(labels?.theme ?? "Theme") + ": " + prefs.theme}
        {...specularProps()}
      >
        <i aria-hidden />
        <span>{prefs.theme}</span>
        <ChevronDown size={15} />
      </button>
      <div
        className={glass("frosted") + " cl-menu"}
        id={id}
        popover="auto"
        ref={picker}
      >
        {themes.map((t) => (
          <button
            type="button"
            key={t}
            data-theme={t}
            aria-pressed={t === prefs.theme}
            onClick={() => {
              update({ theme: t });
              picker.current?.hidePopover?.();
            }}
          >
            <i aria-hidden />
            {t}
            {t === prefs.theme && <Check size={16} />}
          </button>
        ))}
      </div>
      <div className={glass("frosted") + " cl-mode"} {...specularProps()}>
        <Segmented
          label={labels?.appearance ?? "Appearance"}
          value={prefs.mode}
          options={[
            { value: "Light", label: labels?.light, icon: <Sun size={17} /> },
            { value: "Dark", label: labels?.dark, icon: <Moon size={17} /> },
            {
              value: "System",
              label: labels?.system,
              icon: <Monitor size={17} />,
            },
          ]}
          onChange={(mode) => update({ mode })}
        />
      </div>
    </div>
  );
}
