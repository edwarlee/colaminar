"use client";

import Link from "next/link";
import {
  Activity,
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Play,
  Plus,
  UserRound,
} from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/design/components";
import { ROOM_CODE, ROOM_CODE_LENGTH } from "@/lib/config/limits";
import { useI18n } from "../i18n";
import { useApp } from "../shell";
import { OrbitPaths, WavePrint } from "./Linework";
import { OrbitMark } from "./OrbitMark";
import { RoomFeatures } from "./RoomFeatures";
import { StudyTour } from "./StudyTour";
import "@fontsource-variable/newsreader/standard-italic.css";
import "./hero.css";

export function Home() {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const codeId = useId();
  const { me } = useApp();
  const { m, locale } = useI18n();
  const member = me && !me.guest ? me : null;

  return (
    <main className="home-stage" id="home">
      <div className="home-sky">
        <section className="home-hero" aria-label={m.home.consoleLabel}>
          <div className="home-intro">
            {member ? (
              <h1 className="welcome-back">{m.auth.welcome(member.name)}</h1>
            ) : (
              <h1 className="home-title">
                <span>{m.home.heading}</span>
                {locale !== "zh" && " "}
                <em>
                  {m.home.emphasis}
                  <span>{locale === "zh" ? "。" : "."}</span>
                </em>
              </h1>
            )}
            <p className="home-lead">{m.home.lead}</p>
            <div className="entry-console">
              <div className="entry-actions">
                <Link
                  className="cl-button cl-primary entry-create"
                  href="/rooms/new"
                >
                  <Plus size={20} />
                  {m.home.createRoom}
                </Link>
                <Link
                  className="cl-button cl-secondary entry-usage"
                  href="/usage"
                >
                  <Activity size={19} />
                  {m.activity.view}
                </Link>
              </div>

              <form
                className="entry-join"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (/[^A-Z0-9]/.test(code)) return setError(m.home.errChars);
                  if (!ROOM_CODE.test(code)) return setError(m.home.errLength);
                  location.assign("/rooms/" + code);
                }}
              >
                <div className="entry-code-field">
                  <label htmlFor={codeId} className="entry-code-label">
                    {m.home.roomCode}
                  </label>
                  <input
                    id={codeId}
                    className="cl-input entry-code-input"
                    placeholder="ABC123"
                    autoComplete="off"
                    spellCheck={false}
                    value={code}
                    aria-invalid={!!error}
                    aria-describedby={error ? codeId + "-err" : undefined}
                    onChange={(e) => {
                      setCode(
                        e.target.value
                          .toUpperCase()
                          .replace(/\s/g, "")
                          .slice(0, ROOM_CODE_LENGTH),
                      );
                      setError("");
                    }}
                  />
                </div>
                <Button
                  variant="secondary"
                  type="submit"
                  className="entry-join-btn"
                >
                  {m.home.joinRoom}
                  <ArrowRight size={17} />
                </Button>
                {error && (
                  <span
                    id={codeId + "-err"}
                    role="alert"
                    className="entry-error"
                  >
                    {error}
                  </span>
                )}
              </form>
            </div>
            <div className="home-return">
              <Link href="/rooms/new?solo=1">
                <UserRound size={17} aria-hidden />
                {m.create.titleSolo}
              </Link>
              {member && (
                <Link className="home-memory-link" href="/memory">
                  <BookOpen size={17} />
                  {m.home.yourMemories}
                </Link>
              )}
            </div>
          </div>
          <Link className="home-demo" href="/demo">
            <div className="demo-art">
              <div className="orbit-guide">
                <OrbitPaths />
              </div>
              <OrbitMark />
            </div>
            <div className="demo-caption">
              <span className="demo-play">
                <span className="demo-play-icon">
                  <Play size={15} fill="currentColor" aria-hidden />
                </span>
                {m.home.tryDemo}
                <span className="demo-live">{m.home.demoLive}</span>
              </span>
              <span>{m.home.demoPartners}</span>
            </div>
          </Link>
          <a
            className="jump-tour"
            href="#study-tour"
            onClick={(event) => {
              // Keep native link behavior for keyboards, modifiers and reduced motion.
              if (
                !event.detail ||
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.altKey ||
                document.documentElement.dataset.still === "true" ||
                matchMedia("(prefers-reduced-motion: reduce)").matches
              )
                return;
              const tour = document.getElementById("study-tour");
              if (!tour) return;
              event.preventDefault();
              if (location.hash !== "#study-tour")
                history.pushState(null, "", "#study-tour");
              tour.focus({ preventScroll: true });
              tour.scrollIntoView({ behavior: "smooth" });
            }}
          >
            <span className="jump-arrow">
              <ArrowDown size={19} aria-hidden />
            </span>
            {m.home.tour}
          </a>
        </section>
      </div>
      <StudyTour />
      <RoomFeatures />
      <section className="home-outro">
        <WavePrint />
        <h2>{m.home.bring}</h2>
        <div>
          <p>{m.home.materials}</p>
          <Button type="submit" name="materials" value="1" form="room-plan">
            {m.create.addMaterials}
            <ArrowUpRight size={19} aria-hidden />
          </Button>
        </div>
      </section>
    </main>
  );
}
