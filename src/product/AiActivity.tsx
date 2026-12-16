"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { summarizeCalls } from "@/lib/usage";
import { Provider, UsageSummary } from "./UsageSummary";
import { Activity, ArrowUpRight, RefreshCw, Timer } from "lucide-react";
import { Button, Dialog, IconButton, glass } from "@/design/components";
import { specularProps } from "@/design/appearance";
import type { AiCall } from "@/lib/contracts";
import { useI18n } from "./i18n";
import { roomRequest } from "./room/requests";
import "./activity.css";

type Source =
  { code: string; history?: never } | { history: AiCall[]; code?: never };

export function AiActivity(source: Source) {
  const [open, setOpen] = useState(false);
  const { m } = useI18n();
  return (
    <>
      <Button
        className="activity-trigger"
        variant="secondary"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Activity size={15} aria-hidden />
        {m.activity.title}
      </Button>
      {open && (
        <Dialog title={m.activity.title} onDismiss={() => setOpen(false)}>
          <ActivityLog {...source} />
        </Dialog>
      )}
    </>
  );
}

function ActivityLog({ code, history }: Source) {
  const {
    m: { activity: copy },
    locale,
  } = useI18n();
  const [calls, setCalls] = useState(history);
  const [error, setError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (!code) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function read(room: string) {
      try {
        const data = await roomRequest(room, { op: "activity" });
        if (!active) return;
        setCalls(data);
        setError(false);
        timer = setTimeout(() => read(room), 5000);
      } catch {
        if (active) setError(true);
      }
    }
    void read(code);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [code, refresh]);
  const numbers = new Intl.NumberFormat(locale);
  const time = new Intl.DateTimeFormat(locale, {
    timeStyle: "medium",
    hour12: false,
  });
  const count = (value: number | null) =>
    value === null ? "—" : numbers.format(value);
  return (
    <div className="activity-log">
      <div className="between">
        <Provider />
        <Link
          className="usage-link"
          href="/usage"
          target="_blank"
          rel="noopener"
        >
          {copy.total}
          <ArrowUpRight size={15} />
        </Link>
      </div>
      {!!calls?.length && <UsageSummary usage={summarizeCalls(calls)} />}
      {error ? (
        <div role="alert" className="cl-row">
          {copy.failed}
          <IconButton
            label={copy.retry}
            onClick={() => {
              setError(false);
              setRefresh((r) => r + 1);
            }}
          >
            <RefreshCw size={16} />
          </IconButton>
        </div>
      ) : !calls ? (
        <p role="status">{copy.loading}</p>
      ) : calls.length === 0 ? (
        <p>{copy.empty}</p>
      ) : null}
      {!!calls?.length && (
        <ol className={glass("clear") + " activity-calls"} {...specularProps()}>
          {calls.map(({ stage, model, ms, input, output, thinking, at }, i) => (
            <li key={at + "-" + i}>
              <div className="activity-line">
                <strong>{copy.stages[stage]}</strong>
                <span className="activity-duration" title={copy.duration}>
                  <Timer aria-hidden size={14} />
                  {numbers.format(ms)} ms
                </span>
              </div>
              <code>{model}</code>
              <div className="activity-tokens">
                <span>
                  {copy.input} <b>{count(input)}</b>
                </span>
                <span>
                  {copy.output} <b>{count(output)}</b>
                </span>
                <span>
                  {copy.thinking} <b>{count(thinking ?? null)}</b>
                </span>
                <time dateTime={new Date(at).toISOString()}>
                  {time.format(at)}
                </time>
              </div>
            </li>
          ))}
        </ol>
      )}
      {!!calls?.length && <p className="small">{copy.note}</p>}
    </div>
  );
}
