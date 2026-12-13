"use client";
import { useRef, useId } from "react";
import { Sun, Moon, Monitor, ChevronDown, Check } from "lucide-react";
import { themes, useAppearance } from "./appearance";
import { Segmented, glass } from "./components";
export function AppearanceControls() {
  const id = useId();
  const { prefs, update } = useAppearance();
  const picker = useRef<HTMLDivElement>(null);
  return (
    <div className="cl-appearance">
      <button
        type="button"
        className={glass("frosted") + " cl-theme"}
        popoverTarget={id}
        aria-label={"Theme: " + prefs.theme}
      >
        <i />
        <span>{prefs.theme}</span>
        <ChevronDown size={16} />
      </button>
      <div
        className={glass("reading") + " cl-menu"}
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
            <i />
            {t}
            {t === prefs.theme && <Check size={17} />}
          </button>
        ))}
      </div>
      <div className={glass("frosted") + " cl-mode"}>
        <Segmented
          label="Appearance"
          value={prefs.mode}
          options={[
            { value: "Light", icon: <Sun size={18} /> },
            { value: "Dark", icon: <Moon size={18} /> },
            { value: "System", icon: <Monitor size={18} /> },
          ]}
          onChange={(mode) => update({ mode })}
        />
      </div>
    </div>
  );
}
