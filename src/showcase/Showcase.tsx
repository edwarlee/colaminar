"use client";
import { useEffect, useRef, useState } from "react";
import { Menu, Settings2 } from "lucide-react";
import { useAppearance, Wallpaper, specularProps } from "@/design/appearance";
import {
  Dialog,
  IconButton,
  Toggle,
  glass,
  Notification,
  Wordmark,
} from "@/design/components";
import { Foundation, Materials, Colors, Typography } from "./Foundations";
import { Examples, Buttons, Participants } from "./Examples";

import { links, slug, type Page } from "./pages";
import { AppearanceControls } from "@/design/AppearanceControls";
export function Showcase() {
  const [page, setPage] = useState<Page>("Overview");
  const [menu, setMenu] = useState(false),
    [settings, setSettings] = useState(false);
  const [notice, setNotice] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const heading = useRef<HTMLHeadingElement>(null);
  const { prefs, update } = useAppearance();
  useEffect(() => {
    function sync() {
      const next =
        links.find(([name]) => slug(name) === location.hash)?.[0] ?? "Overview";
      setPage(next);
      setMenu(false);
      window.scrollTo(0, 0);
      if (location.hash)
        requestAnimationFrame(() =>
          heading.current?.focus({ preventScroll: true }),
        );
    }
    sync();
    addEventListener("hashchange", sync);
    return () => {
      removeEventListener("hashchange", sync);
      clearTimeout(timer.current);
    };
  }, []);
  function notify(text: string) {
    clearTimeout(timer.current);
    setNotice(text);
    timer.current = setTimeout(() => setNotice(""), 2600);
  }
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      notify("Copied " + text);
    } catch {
      notify("Copy manually: " + text);
    }
  }
  const nav = (
    <>
      <a className="ds-brand" href="#overview" onClick={() => setMenu(false)}>
        <Wordmark />
      </a>
      <nav aria-label="Design system">
        {links.map(([name, Icon], index) => (
          <div key={name}>
            {index === 1 && <h2>Foundations</h2>}
            {index === 7 && <h2>Components</h2>}
            <a
              href={slug(name)}
              aria-current={page === name ? "page" : undefined}
              onClick={() => setMenu(false)}
            >
              <Icon size={19} />
              {name}
            </a>
          </div>
        ))}
      </nav>
      <button
        className="ds-settings"
        onClick={() => {
          setMenu(false);
          setSettings(true);
        }}
      >
        <Settings2 size={19} />
        Preferences
      </button>
    </>
  );
  return (
    <>
      <Wallpaper paused={page === "Study tools"} />
      <div className="ds-layout">
        <aside
          className={glass("frosted") + " ds-sidebar"}
          {...specularProps()}
        >
          {nav}
        </aside>
        {menu && (
          <Dialog title="Design system" onDismiss={() => setMenu(false)}>
            {nav}
          </Dialog>
        )}
        <main className="ds-main">
          <header className="ds-header">
            <div className="ds-mobile">
              <IconButton label="Open navigation" onClick={() => setMenu(true)}>
                <Menu size={21} />
              </IconButton>
            </div>
            <div className="ds-heading">
              <h1 tabIndex={-1} ref={heading}>
                {page === "Overview" ? "Design system" : page}
              </h1>
              {page === "Overview" && <span>v2.0</span>}
            </div>
            <AppearanceControls />
          </header>
          <div key={page} className="ds-sections">
            {page === "Overview" ? (
              <>
                <Materials />
                <div className="ds-pair">
                  <Colors copy={copy} />
                  <Typography />
                </div>
                <div className="ds-pair">
                  <Buttons notify={notify} />
                  <Participants />
                </div>
              </>
            ) : links.findIndex(([title]) => title === page) < 7 ? (
              <Foundation page={page} copy={copy} />
            ) : (
              <Examples page={page} notify={notify} />
            )}
          </div>
        </main>
      </div>
      {settings && (
        <Dialog title="Preferences" onDismiss={() => setSettings(false)}>
          <Toggle
            label="Reduce motion"
            checked={prefs.still}
            onChange={(still) => update({ still })}
          />
          <Toggle
            label="Reduce transparency"
            checked={prefs.solid}
            onChange={(solid) => update({ solid })}
          />
          <p>
            These preferences stay in this browser. Your device’s accessibility
            settings also apply.
          </p>
        </Dialog>
      )}
      <Notification text={notice} onDismiss={() => setNotice("")} />
    </>
  );
}
