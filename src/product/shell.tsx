"use client";
import {
  useCallback,
  useRef,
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
import { AppearanceControls } from "@/design/AppearanceControls";
import {
  Button,
  Dialog,
  IconButton,
  Wordmark,
  Notification,
  glass,
} from "@/design/components";
import type { Profile, Config } from "@/lib/contracts";
import { api, configure } from "./client";
import { LanguageSwitcher, useI18n } from "./i18n";
import "./product.css";
import "./library.css";
import "./room/workspace.css";
import "./motion.css";
import "./conversation.css";
import { LegalLinks } from "./legal";

type Session = { me: Profile | null; config: Config };
type App = Session & {
  run: (fn: () => Promise<unknown>) => Promise<boolean>;
  busy: boolean;
  notify: (s: string) => void;
  fail: (e: unknown) => void;
  setMe: (me: Profile | null) => void;
};
const Context = createContext<App | null>(null);
export function useApp() {
  const app = useContext(Context);
  if (!app) throw Error("Mount Shell before using useApp");
  return app;
}

export function Shell({
  children,
  initialConfig,
}: {
  children: ReactNode;
  initialConfig?: Config;
}) {
  const pathname = usePathname();
  const { m } = useI18n();
  const [showReleases, setShowReleases] = useState(false);
  const [menu, setMenu] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const mast = useRef<HTMLElement>(null);
  useEffect(() => setMenu(false), [pathname]);
  useEffect(() => {
    if (!menu) return;
    function closeOutside(event: Event) {
      if (!mast.current?.contains(event.target as Node)) setMenu(false);
    }
    function escape(event: KeyboardEvent) {
      if (
        event.key !== "Escape" ||
        mast.current?.querySelector(":popover-open")
      )
        return;
      setMenu(false);
      menuButton.current?.focus();
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
      document.removeEventListener("keydown", escape);
    };
  }, [menu]);
  const [session, setSession] = useState<Session | undefined>(
    initialConfig ? { config: initialConfig, me: null } : undefined,
  );
  const [pendingCount, setPendingCount] = useState(0);
  const [error, setError] = useState<string | null>("");
  const [notice, notify] = useState("");
  const busy = pendingCount > 0;
  // Resolve the fallback at render time. A language switch must not reload
  // the profile or restart effects that depend on the request handlers.
  const fail = useCallback((e: unknown) => {
    setError(e instanceof Error && e.message ? e.message : null);
  }, []);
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
    if (initialConfig) return;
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
  }, [fail, initialConfig]);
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
    <div className="study" data-page={pathname === "/" ? "home" : undefined}>
      <header className="mast" ref={mast}>
        <Link href="/" className="mast-brand" aria-label={m.nav.homeLabel}>
          <Wordmark />
        </Link>
        <IconButton
          className="mast-toggle"
          variant="ghost"
          ref={menuButton}
          label={m.nav.menuToggle}
          aria-expanded={menu}
          aria-controls="mast-controls"
          onClick={() => setMenu(!menu)}
        >
          {menu ? <X size={18} /> : <Menu size={18} />}
        </IconButton>
        <div className="mast-controls" id="mast-controls">
          <nav aria-label={m.nav.primaryLabel} className="mast-nav">
            {signedIn ? (
              <>
                <Link
                  href="/memory"
                  className="navlink"
                  aria-current={current("/memory")}
                >
                  <LibraryBig size={17} />
                  <span>{m.nav.memory}</span>
                </Link>
                <Link
                  href="/progress"
                  className="navlink"
                  aria-current={current("/progress")}
                >
                  <TrendingUp size={17} />
                  <span>{m.nav.progress}</span>
                </Link>
                <Link
                  href="/settings"
                  aria-label={m.nav.settings}
                  title={m.nav.settings}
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
                <span>{session?.me ? m.nav.claimAccount : m.nav.signIn}</span>
              </Link>
            )}
          </nav>
          <LanguageSwitcher />
          <AppearanceControls labels={m.appearance} />
        </div>
      </header>
      {error !== "" && (
        <div role="alert" className={glass("frosted") + " issue between"}>
          <span className="issue-body">
            <AlertCircle size={18} />
            <span>{error ?? m.nav.genericError}</span>
          </span>
          {session ? (
            <IconButton
              variant="ghost"
              label={m.nav.dismissError}
              onClick={() => setError("")}
            >
              <X size={17} />
            </IconButton>
          ) : (
            <Button onClick={() => location.reload()}>{m.nav.retry}</Button>
          )}
        </div>
      )}
      {session ? (
        <Context.Provider
          value={{ ...session, run, busy, notify, fail, setMe }}
        >
          {children}
          <footer className="study-footer">
            <button
              type="button"
              className="release"
              title={m.releases.title}
              aria-haspopup="dialog"
              onClick={() => setShowReleases(true)}
              data-environment={session.config.deployment}
            >
              {session.config.deployment} v{session.config.version}
            </button>
            {pathname === "/" ? (
              <Link href="/usage">{m.activity.view}</Link>
            ) : (
              session.me && <Link href="/usage">{m.activity.usage}</Link>
            )}
            <LegalLinks />
            {!initialConfig && !session.config.cloud && (
              <span>{m.nav.localData}</span>
            )}
            {!initialConfig && !session.config.ai && (
              <span>{m.nav.practiceFacilitator}</span>
            )}
          </footer>
          {showReleases && (
            <Dialog
              title={m.releases.title}
              onDismiss={() => setShowReleases(false)}
            >
              {m.releases.entries.map(({ version, changes }) => (
                <section key={version} className="release-notes">
                  <h3>v{version}</h3>
                  <ul>
                    {changes.map((change) => (
                      <li key={change}>{change}</li>
                    ))}
                  </ul>
                </section>
              ))}
            </Dialog>
          )}
        </Context.Provider>
      ) : (
        error === "" && (
          <main className="loading-shell" role="status">
            <span className="cl-orb" data-thinking="true" aria-hidden />
            {m.nav.openingSpace}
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
  className = "",
}: {
  title: string;
  children: ReactNode;
  wide?: boolean;
  className?: string;
}) {
  return (
    <main
      className={
        glass("reading") +
        " surface stack " +
        (wide ? "wide " : "compact ") +
        className
      }
    >
      <h1>{title}</h1>
      {children}
    </main>
  );
}

export function Claim({ id }: { id?: string }) {
  const { m } = useI18n();
  return (
    <Link
      className="cl-button cl-primary"
      href={"/auth?claim=1" + (id ? "&memory=" + encodeURIComponent(id) : "")}
    >
      {m.nav.claimToSave}
    </Link>
  );
}
