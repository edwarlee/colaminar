import Link from "next/link";
import type { ReactNode } from "react";
import { Plus } from "lucide-react";
import { Claim, useApp } from "../shell";
import { useI18n } from "../i18n";

// The two fans of pages meet at the binding. The linework follows the
// Colaminar mark, using the current theme's ink and paper in both schemes.
export function OpenBook() {
  return (
    <svg viewBox="0 -22 220 154" className="open-book" fill="none" aria-hidden>
      <circle cx="113" cy="20" r="31" fill="var(--honey)" />
      <g stroke="currentColor" strokeLinejoin="round">
        {[1, -1].map((side) => (
          <g key={side} transform={`translate(110 0) scale(${side} 1)`}>
            <path
              d="M0 121 Q38 98 98 110 L89 45 Q38 32 0 54Z"
              fill="var(--surface)"
              strokeWidth="2"
            />
            {Array.from({ length: 7 }, (_, i) => (
              <path
                key={i}
                d={`M0 118 Q38 ${96 - i * 6.5} ${94 - i * 5} ${106 - i * 5} l-6 -62 Q36 ${30 - i * 6.5} 0 55Z`}
                fill="var(--panel)"
                strokeWidth="1.5"
              />
            ))}
            {Array.from({ length: 6 }, (_, i) => (
              <path
                key={i}
                d={`M9 ${58 + i * 7} q18 -23 39 -31`}
                strokeOpacity=".46"
              />
            ))}
          </g>
        ))}
      </g>
    </svg>
  );
}

export function StudyInvitation({ children }: { children: ReactNode }) {
  const { m } = useI18n();
  const { me } = useApp();
  return (
    <div className="study-invitation">
      <div className="stack">
        {children}
        <div>
          {me && !me.guest ? (
            <Link className="cl-button cl-primary" href="/rooms/new">
              <Plus size={17} aria-hidden />
              {m.home.createRoom}
            </Link>
          ) : me ? (
            <Claim />
          ) : (
            <Link className="cl-button cl-primary" href="/auth">
              {m.nav.signIn}
            </Link>
          )}
        </div>
      </div>
      <OpenBook />
    </div>
  );
}
