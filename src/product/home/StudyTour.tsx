"use client";

import Image from "next/image";
import { Maximize2, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button, Dialog } from "@/design/components";
import { useI18n } from "../i18n";
import "./study-tour.css";

const captures = ["predict", "discuss", "memory"] as const;
const tour = {
  en: {
    title: "Inside a study session",
    open: "View full screenshot",
    zoom: "Actual size",
    fit: "Fit to screen",
    steps: [
      [
        "Predict",
        "Think for",
        "yourself.",
        "Start with the same question as your classmates. Pick an answer and rate your confidence in private.",
      ],
      [
        "Explain",
        "Teach each",
        "other.",
        "Explain your reasoning in the group chat. Ask a classmate about a specific step or tag @AI for a hint.",
      ],
      [
        "Review",
        "See what",
        "stuck.",
        "Session Memory brings the questions and worked answers together. Your private review shows what to practice next.",
      ],
    ],
  },
  de: {
    title: "So läuft eine Lernrunde ab",
    open: "Ganzes Bild ansehen",
    zoom: "Originalgröße",
    fit: "An Fenster anpassen",
    steps: [
      [
        "Lösen",
        "Deine",
        "Antwort.",
        "Alle bekommen dieselbe Aufgabe. Wähle deine Antwort, gib an, wie sicher du bist, und sende beides privat ab.",
      ],
      [
        "Erklären",
        "Gemeinsam",
        "erklären.",
        "Zeig der Gruppe deinen Lösungsweg im Chat. Frag bei einem Schritt nach oder hol dir mit @AI einen Tipp.",
      ],
      [
        "Vertiefen",
        "Dein",
        "Rückblick.",
        "Im Session-Memory findest du die Aufgaben mit Lösungswegen. Deine persönliche Auswertung zeigt, was du noch üben kannst.",
      ],
    ],
  },
  zh: {
    title: "一场学习如何展开",
    open: "查看完整截图",
    zoom: "原始大小",
    fit: "适应屏幕",
    steps: [
      [
        "独立作答",
        "先说说",
        "你的判断。",
        "大家解同一道题。选出你的答案，标记自己有多大把握，然后私下提交。",
      ],
      [
        "互相讲解",
        "把思路",
        "讲清楚。",
        "在群聊里解释你的思路。针对某一步向同学提问，或输入 @AI 获取提示。",
      ],
      [
        "课后复习",
        "回顾你的",
        "解题思路。",
        "学习记录汇总了题目和解题过程。只有你能看到的个人反馈会告诉你接下来可以练习什么。",
      ],
    ],
  },
};

function Screenshot({ index, close }: { index: number; close: () => void }) {
  const { locale } = useI18n();
  const copy = tour[locale];
  const [zoomed, setZoomed] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = frame.current!;
    el.scrollLeft = [655, 1224, 1070][index] - el.clientWidth / 2;
    el.scrollTop = (el.scrollHeight - el.clientHeight) / 2;
  }, [zoomed, index]);
  return (
    <Dialog title={copy.steps[index][0]} onDismiss={close}>
      <div className="tour-viewer">
        <div
          ref={frame}
          className="tour-viewport"
          data-zoom={zoomed}
          tabIndex={zoomed ? 0 : -1}
        >
          <Image
            src={`/tour/${captures[index]}.webp`}
            alt={copy.steps[index][3]}
            width={1440}
            height={900}
            unoptimized
          />
        </div>
        <Button variant="secondary" onClick={() => setZoomed(!zoomed)}>
          {zoomed ? <ZoomOut size={18} /> : <ZoomIn size={18} />}
          {zoomed ? copy.fit : copy.zoom}
        </Button>
      </div>
    </Dialog>
  );
}

// A family of Bézier curves twists into a ribbon behind the captures.
// Generate the engraving once. Its projection changes as a single layer.
const folds = (
  <svg viewBox="0 0 1000 670" className="tour-folds" fill="none">
    <defs>
      <linearGradient id="fold-ink" x1="0" y1="0" x2="0.9" y2="1">
        <stop stopColor="#71ceff" />
        <stop offset=".29" stopColor="#474dff" />
        <stop offset=".54" stopColor="#2510af" />
        <stop offset=".83" stopColor="#6551ff" />
        <stop offset="1" stopColor="#2999ff" />
      </linearGradient>
    </defs>
    <g stroke="url(#fold-ink)" strokeWidth="2.5">
      {Array.from({ length: 68 }, (_, i) => {
        const t = i / 67;
        return (
          <path
            key={i}
            d={`M -62 355
          C -62 ${-245 + t * 220} ${566 - t * 530} ${202 - t * 660} 932 68
          S ${1205 - t * 160} ${1125 - t * 960} 600 727
          S -62 ${942 - t * 455} -62 355Z`}
          />
        );
      })}
    </g>
  </svg>
);

export function StudyTour() {
  const { locale } = useI18n();
  const copy = tour[locale];
  const [selected, setSelected] = useState(0);
  const lastChapter = useRef(0);
  const [viewer, setViewer] = useState<number | null>(null);
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);

  // Scrolling only chooses a chapter. Its transitions can settle even if
  // the reader stops halfway, or reverses direction during the reveal.
  useEffect(() => {
    const root = section.current!;
    const pin = stage.current!;
    let frame = 0;
    const update = () => {
      frame = 0;
      const bounds = root.getBoundingClientRect();
      const length = bounds.height - pin.offsetHeight;
      if (length < 1 || bounds.top > innerHeight || bounds.bottom < 0) return;
      const progress = Math.min(1, Math.max(0, -bounds.top / length));
      const chapter = Math.round(progress * (captures.length - 1));
      if (chapter !== lastChapter.current) {
        lastChapter.current = chapter;
        setSelected(chapter);
      }
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    // A short window or very large text must never trap content below
    // the sticky fold. Leave the three selectors usable in normal flow.
    const resize = new ResizeObserver(() => {
      root.toggleAttribute("data-static", pin.offsetHeight > innerHeight);
      schedule();
    });
    resize.observe(root);
    resize.observe(pin);
    window.addEventListener("scroll", schedule, { passive: true });
    return () => {
      resize.disconnect();
      window.removeEventListener("scroll", schedule);
      cancelAnimationFrame(frame);
    };
  }, []);

  function choose(index: number) {
    const bounds = section.current!.getBoundingClientRect();
    const length = bounds.height - stage.current!.offsetHeight;
    if (length >= 1) {
      window.scrollTo({
        top:
          window.scrollY +
          bounds.top +
          (length * index) / (captures.length - 1),
        behavior: "instant",
      });
    }
    lastChapter.current = index;
    setSelected(index);
  }

  return (
    <section
      id="study-tour"
      tabIndex={-1}
      className="study-tour"
      ref={section}
      aria-labelledby="tour-heading"
    >
      <div className="tour-pin" ref={stage}>
        <div className="tour-layout" data-chapter={captures[selected]}>
          <div className="tour-story">
            <h2 id="tour-heading">{copy.title}</h2>
            <div
              className="tour-steps"
              role="group"
              aria-labelledby="tour-heading"
            >
              {copy.steps.map(([label], i) => (
                <button
                  type="button"
                  key={i}
                  aria-pressed={selected === i}
                  onClick={() => choose(i)}
                >
                  <span aria-hidden>0{i + 1}</span>
                  {label}
                </button>
              ))}
              <i
                aria-hidden
                style={{ transform: `translateX(${selected * 100}%)` }}
              />
            </div>
            <div className="tour-script" aria-live="polite">
              {copy.steps.map(([, line, emphasis, description], i) => (
                <div
                  key={i}
                  aria-hidden={i !== selected}
                  data-before={i < selected}
                >
                  <h3>
                    <span>
                      <span>{line}</span>
                    </span>
                    {locale !== "zh" && " "}
                    <span>
                      <span>{emphasis}</span>
                    </span>
                  </h3>
                  <p>{description}</p>
                </div>
              ))}
            </div>
          </div>
          <button
            type="button"
            className="tour-capture"
            aria-haspopup="dialog"
            onClick={() => setViewer(selected)}
          >
            <span className="tour-orbit" aria-hidden>
              {folds}
              <svg
                viewBox="0 0 1000 670"
                className="tour-satellite"
                fill="none"
              >
                <ellipse
                  cx="500"
                  cy="335"
                  rx="657"
                  ry="340"
                  stroke="currentColor"
                  strokeWidth="2"
                />
                <circle cx="34" cy="575" r="13" fill="currentColor" />
              </svg>
            </span>
            <span className="tour-deck" aria-hidden>
              {captures.map((name, i) => (
                <span
                  key={name}
                  data-screen={name}
                  data-position={
                    i === selected
                      ? "active"
                      : i < selected
                        ? "before"
                        : "after"
                  }
                >
                  <Image
                    src={`/tour/${name}.webp`}
                    alt=""
                    width={1440}
                    height={900}
                    unoptimized
                  />
                </span>
              ))}
            </span>
            <span className="tour-open">
              <Maximize2 size={16} aria-hidden />
              {copy.open}
            </span>
          </button>
        </div>
      </div>
      {viewer !== null && (
        <Screenshot index={viewer} close={() => setViewer(null)} />
      )}
    </section>
  );
}
