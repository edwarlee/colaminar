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
import { Settings, LibraryBig, LogIn, TrendingUp, X } from "lucide-react";
import { Wallpaper } from "@/design/appearance";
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
      <header className="mast between">
        <Link href="/" aria-label="Colaminar home">
          <Wordmark />
        </Link>
        <nav className="cl-row">
          {signedIn ? (
            <>
              <Link
                href="/memory"
                className="navlink"
                aria-current={current("/memory")}
              >
                <LibraryBig size={19} />
                Memory
              </Link>
              <Link
                href="/progress"
                className="navlink"
                aria-current={current("/progress")}
              >
                <TrendingUp size={19} />
                Progress
              </Link>
              <Link
                href="/settings"
                aria-label="Settings"
                className="navlink"
                aria-current={current("/settings")}
              >
                <Settings size={19} />
              </Link>
            </>
          ) : (
            <Link
              href="/auth"
              className="navlink"
              aria-current={current("/auth")}
            >
              <LogIn size={18} />
              {session?.me ? "Claim account" : "Sign in"}
            </Link>
          )}
          <AppearanceControls />
        </nav>
      </header>
      {error && (
        <div role="alert" className={glass("reading") + " issue between"}>
          {error}
          {session ? (
            <IconButton label="Dismiss error" onClick={() => setError("")}>
              <X size={18} />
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
          {(!session.config.ai || !session.config.cloud) && (
            <footer>
              {!session.config.cloud && "Local data"}
              {!session.config.ai && (!session.config.cloud ? " · " : "")}
              {!session.config.ai && "Practice facilitator · no AI assessment"}
            </footer>
          )}
        </Context.Provider>
      ) : (
        !error && (
          <main className="surface compact" role="status">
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
