"use client";

import Image from "next/image";
import { useState } from "react";
import { ArrowRight, Maximize2 } from "lucide-react";
import { Button, Dialog } from "@/design/components";
import { SessionPlan } from "../SessionPlan";
import { useI18n } from "../i18n";
import "./room-features.css";

const features = {
  en: {
    quote: "“What if we double the amplitude?”",
    notebook:
      "Reply to the exact step you’re stuck on. Write equations in LaTeX or talk it through over voice.",
    image:
      "Leo asks about doubling a spring’s amplitude. Mina writes the energy equation and Sofia shows why the maximum speed doubles.",
    enlarge: "Enlarge conversation screenshot",
    plan: "How will you study?",
    setup:
      "Practice with friends or take a mock exam on your own. Pick your settings here, then add a topic.",
    continue: "Choose a topic",
  },
  de: {
    quote: "„Was passiert, wenn wir die Amplitude verdoppeln?“",
    notebook:
      "Schreib eine Gleichung in LaTeX, antworte direkt auf einen Rechenschritt oder besprecht den Lösungsweg im Sprachchat.",
    image:
      "Leo fragt nach der doppelten Amplitude eines Federpendels. Mina schreibt die Energiegleichung auf. Sofia zeigt, warum sich die maximale Geschwindigkeit verdoppelt.",
    enlarge: "Screenshot des Chats vergrößern",
    plan: "Wie möchtest du lernen?",
    setup:
      "Übe mit Freunden oder teste dich allein im Prüfungsmodus. Du kannst deine Auswahl im nächsten Schritt noch ändern.",
    continue: "Thema wählen",
  },
  zh: {
    quote: "“如果振幅变成两倍呢？”",
    notebook:
      "用 LaTeX 写出公式，直接回复某一步推导，或和同伴在语音聊天里一起讨论解法。",
    image:
      "Leo 问弹簧振子的振幅变成两倍会怎样。Mina 写出能量方程，Sofia 解释为什么最大速率也变成两倍。",
    enlarge: "放大对话截图",
    plan: "想怎么学？",
    setup:
      "和同学一起练习，或独自模拟考试。下一步选择主题时，仍可修改这些设置。",
    continue: "选择主题",
  },
};

function ConversationExample() {
  const { locale, m } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const copy = features[locale];
  const screenshot = (
    <Image
      src="/tour/notebook.webp"
      width={992}
      height={1206}
      alt={copy.image}
      unoptimized
    />
  );
  return (
    <section className="home-chat">
      <div className="feature-spread">
        <div className="feature-copy">
          <h2>{copy.quote}</h2>
          <p>{copy.notebook}</p>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setExpanded(true)}
          >
            <Maximize2 size={16} aria-hidden />
            {copy.enlarge}
          </button>
        </div>
        <figure className="notebook-print">
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={copy.enlarge}
            title={m.chat.title}
            onClick={() => setExpanded(true)}
          >
            {screenshot}
          </button>
        </figure>
      </div>
      {expanded && (
        <Dialog title={m.chat.title} onDismiss={() => setExpanded(false)}>
          <div className="notebook-zoom" tabIndex={0}>
            {screenshot}
          </div>
        </Dialog>
      )}
    </section>
  );
}

export function RoomFeatures() {
  const { locale } = useI18n();
  const copy = features[locale];
  return (
    <>
      <ConversationExample />
      <section className="home-plan feature-spread">
        <div className="feature-copy">
          <h2 id="plan-title">{copy.plan}</h2>
          <p>{copy.setup}</p>
        </div>
        <form
          id="room-plan"
          aria-labelledby="plan-title"
          action="/rooms/new"
          method="get"
        >
          <SessionPlan />
          <Button type="submit">
            {copy.continue}
            <ArrowRight size={18} aria-hidden />
          </Button>
        </form>
      </section>
    </>
  );
}
