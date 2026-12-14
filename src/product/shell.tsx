"use client";
import {
  useCallback,
  useEffect,
  useState,
  createContext,
  useContext,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Settings,
  Menu,
  LibraryBig,
  LogIn,
  TrendingUp,
  X,
  AlertCircle,
} from "lucide-react";
import { Wallpaper, specularProps } from "@/design/appearance";
import { AppearanceControls } from "@/design/AppearanceControls";
import {
  Button,
  IconButton,
  Wordmark,
  Notification,
  glass,
} from "@/design/components";
import type { Profile, Config } from "@/lib/contracts";
import { api, configure } from "./client";
import "./product.css";
import "./motion.css";
import "./conversation.css";

type Session = { me: Profile | null; config: Config };
type App = Session & {
  run: (fn: () => Promise<unknown>) => Promise<boolean>;
  busy: boolean;
  notify: (s: string) => void;
  fail: (e: unknown) => void;
  pause: (v: boolean) => void;
  setMe: (me: Profile | null) => void;
};
const Context = createContext<App | null>(null);
export function useApp() {
  const app = useContext(Context);
  if (!app) throw Error("Mount Shell before using useApp");
  return app;
}

export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [menu, setMenu] = useState(false);
  useEffect(() => setMenu(false), [pathname]);
  const [session, setSession] = useState<Session>();
  const [pendingCount, setPendingCount] = useState(0);
  const [error, setError] = useState("");
  const [notice, notify] = useState("");
  const [paused, pause] = useState(false);
  const busy = pendingCount > 0;
  const fail = useCallback(
    (e: unknown) =>
      setError(
        e instanceof Error ? e.message : "Something went wrong. Try again.",
      ),
    [],
  );
  const setMe = useCallback(
    (me: Profile | null) =>
      setSession((current) => (current ? { ...current, me } : current)),
    [],
  );
  const run = useCallback(
    async (fn: () => Promise<unknown>) => {
      setError("");
      setPendingCount((n) => n + 1);
      try {
        await fn();
        return true;
      } catch (e) {
        fail(e);
        return false;
      } finally {
        setPendingCount((n) => Math.max(0, n - 1));
      }
    },
    [fail],
  );
  useEffect(() => {
    let active = true;
    configure()
      .then(async (config) => {
        const { me } = await api<Pick<Session, "me">>("me");
        if (active) setSession({ config, me });
      })
      .catch(fail);
    return () => {
      active = false;
    };
  }, [fail]);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => notify(""), 3200);
      return () => clearTimeout(t);
    }
  }, [notice]);
  const signedIn = session?.me && !session.me.guest;
  const current = (href: string) =>
    pathname === href || pathname?.startsWith(href + "/") ? "page" : undefined;

  return (
    <div className="study">
      <Wallpaper paused={paused} />
      <div className="scroll-edge-top" aria-hidden />
      <header className="mast between">
        <Link href="/" className="mast-brand" aria-label="Colaminar home">
          <Wordmark />
        </Link>
        <IconButton
          className="mast-toggle"
          label="Account and appearance"
          aria-expanded={menu}
          aria-controls="mast-controls"
          onClick={() => setMenu(!menu)}
        >
          {menu ? <X size={18} /> : <Menu size={18} />}
        </IconButton>
        <div className="mast-controls" id="mast-controls">
          <nav
            aria-label="Primary"
            className={glass("frosted") + " nav-pill"}
            {...specularProps()}
          >
            {signedIn ? (
              <>
                <Link
                  href="/memory"
                  className="navlink"
                  aria-current={current("/memory")}
                >
                  <LibraryBig size={17} />
                  <span>Memory</span>
                </Link>
                <Link
                  href="/progress"
                  className="navlink"
                  aria-current={current("/progress")}
                >
                  <TrendingUp size={17} />
                  <span>Progress</span>
                </Link>
                <Link
                  href="/settings"
                  aria-label="Settings"
                  title="Settings"
                  className="navlink navlink-icon"
                  aria-current={current("/settings")}
                >
                  <Settings size={17} />
                </Link>
              </>
            ) : (
              <Link
                href="/auth"
                className="navlink"
                aria-current={current("/auth")}
              >
                <LogIn size={16} />
                <span>{session?.me ? "Claim account" : "Sign in"}</span>
              </Link>
            )}
          </nav>
          <AppearanceControls />
        </div>
      </header>
      {error && (
        <div role="alert" className={glass("frosted") + " issue between"}>
          <span className="issue-body">
            <AlertCircle size={18} />
            <span>{error}</span>
          </span>
          {session ? (
            <IconButton
              variant="ghost"
              label="Dismiss error"
              onClick={() => setError("")}
            >
              <X size={17} />
            </IconButton>
          ) : (
            <Button onClick={() => location.reload()}>Retry</Button>
          )}
        </div>
      )}
      {session ? (
        <Context.Provider
          value={{ ...session, run, busy, notify, fail, pause, setMe }}
        >
          {children}
          <footer className="study-footer">
            <span
              className="release"
              data-environment={session.config.deployment}
            >
              {session.config.deployment} v{session.config.version}
            </span>
            {!session.config.cloud && <span>Local data</span>}
            {!session.config.ai && (
              <span>Practice facilitator, no AI assessment</span>
            )}
          </footer>
        </Context.Provider>
      ) : (
        !error && (
          <main
            className={glass("reading") + " surface compact loading-shell"}
            role="status"
          >
            Opening your study space…
          </main>
        )
      )}
      <Notification text={notice} onDismiss={() => notify("")} />
    </div>
  );
}

export function Page({
  title,
  children,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <main
      className={
        glass("reading") + " surface stack " + (wide ? "wide" : "compact")
      }
    >
      <h1>{title}</h1>
      {children}
    </main>
  );
}

export function Claim({ id }: { id?: string }) {
  return (
    <Link
      className="cl-button cl-primary"
      href={"/auth?claim=1" + (id ? "&memory=" + encodeURIComponent(id) : "")}
    >
      Claim account to save
    </Link>
  );
}
