"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { Button, Segmented, glass } from "@/design/components";
import { specularProps } from "@/design/appearance";
import type { UsageReport } from "@/lib/usage";
import { Provider, UsageSummary } from "../UsageSummary";
import { Page, useApp } from "../shell";
import { useI18n } from "../i18n";
import { api } from "../client";

export function Usage() {
  const { me } = useApp();
  const { m, locale } = useI18n();
  const copy = m.activity;
  const [scope, setScope] = useState<"site" | "mine">("site");
  const [report, setReport] = useState<UsageReport>();
  const [failed, setFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true;
    setFailed(false);
    setReport(undefined);
    api<UsageReport>(scope === "site" ? "usage/site" : "usage")
      .then((data) => {
        if (active) setReport(data);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [scope, refresh]);
  const numbers = new Intl.NumberFormat(locale);
  const count = (n: number | null) => (n === null ? "—" : numbers.format(n));
  return (
    <Page wide title={copy.total}>
      {me && (
        <div>
          <Segmented<"site" | "mine">
            label={copy.usage}
            value={scope}
            onChange={(next) => {
              if (next !== scope) {
                setReport(undefined);
                setScope(next);
              }
            }}
            options={[
              { value: "site", label: copy.site },
              { value: "mine", label: copy.mine },
            ]}
          />
        </div>
      )}
      <div className={glass("frosted") + " usage-hero"} {...specularProps()}>
        <div className="between">
          <Provider />
          <Button
            variant="ghost"
            disabled={!report && !failed}
            onClick={() => setRefresh((r) => r + 1)}
          >
            <RefreshCw size={15} />
            {copy.refresh}
          </Button>
        </div>
        {failed ? (
          <p role="alert">{copy.failed}</p>
        ) : !report ? (
          <p role="status">{copy.loading}</p>
        ) : (
          <>
            {scope === "site" && report.history && (
              <ProjectUsage history={report.history} />
            )}
            <UsageSummary usage={report.total} sessions={report.sessions} />
            {(report.cached != null || report.failed > 0) && (
              <div className="activity-tokens">
                {report.cached != null && (
                  <span>
                    {copy.cached} <b>{count(report.cached)}</b>
                  </span>
                )}
                {report.failed > 0 && (
                  <span>
                    {copy.failedAttempts} <b>{count(report.failed)}</b>
                  </span>
                )}
              </div>
            )}
          </>
        )}
        <p className="small">
          {scope === "site" ? copy.siteScope : copy.scope}
        </p>
      </div>
      {report &&
        (report.total.requests ? (
          <div className="usage-grid">
            <section>
              <h2>{copy.models}</h2>
              {report.models.map(({ model, usage }) => (
                <div className="usage-row" key={model}>
                  <code>{model}</code>
                  <strong>
                    {copy.tokens} · {count(usage.tokens)}
                  </strong>
                  <div className="activity-tokens">
                    <span>
                      {copy.input} <b>{count(usage.input)}</b>
                    </span>
                    <span>
                      {copy.output} <b>{count(usage.output)}</b>
                    </span>
                    <span>
                      {copy.thinking} <b>{count(usage.thinking)}</b>
                    </span>
                    <span>
                      {copy.requests} <b>{count(usage.requests)}</b>
                    </span>
                  </div>
                </div>
              ))}
            </section>
            <section>
              <h2>{copy.tasks}</h2>
              {report.tasks.map(({ stage, requests }) => (
                <div className="usage-row" key={stage}>
                  <div className="between">
                    <span>{copy.stages[stage]}</span>
                    <b>{count(requests)}</b>
                  </div>
                  <div className="usage-track" aria-hidden>
                    <span
                      style={{
                        width: (100 * requests) / report.total.requests + "%",
                      }}
                    />
                  </div>
                </div>
              ))}
            </section>
          </div>
        ) : (
          <div className="stack">
            <p>{copy.none}</p>
            <div>
              <Link className="cl-button cl-primary" href="/rooms/new">
                {copy.start}
              </Link>
            </div>
          </div>
        ))}
    </Page>
  );
}

function ProjectUsage({
  history,
}: {
  history: NonNullable<UsageReport["history"]>;
}) {
  const {
    m: { activity: copy },
    locale,
  } = useI18n();
  const numbers = new Intl.NumberFormat(locale);
  const date = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(history.through));
  const billed = history.models.reduce(
    (total, row) => total + row.input + row.cached + row.output,
    0,
  );
  return (
    <>
      <div className="usage-summary">
        <div className="usage-total">
          <strong>{numbers.format(billed + history.subsequent)}</strong>{" "}
          {copy.projectTokens}
        </div>
        <details>
          <summary>
            {copy.billingThrough} {date} UTC · <b>{numbers.format(billed)}</b>
          </summary>
          {history.models.map((row) => (
            <div className="usage-row" key={row.model}>
              <code>{row.model}</code>
              <div className="activity-tokens">
                <span>
                  {copy.input} <b>{numbers.format(row.input + row.cached)}</b>
                </span>
                <span>
                  {copy.cached} <b>{numbers.format(row.cached)}</b>
                </span>
                <span>
                  {copy.output} <b>{numbers.format(row.output)}</b>
                </span>
              </div>
            </div>
          ))}
        </details>
        <p>
          {copy.subsequent} · <b>{numbers.format(history.subsequent)}</b>
        </p>
        <p className="small">{copy.historyHint}</p>
      </div>
      <h2 className="ruled">{copy.appUsage}</h2>
    </>
  );
}
