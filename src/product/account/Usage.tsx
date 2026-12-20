"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { Button, Segmented } from "@/design/components";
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
    <Page wide title={copy.total} className="usage-page">
      <div className="between usage-controls">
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
        {!me && <Provider />}
        <Button
          variant="ghost"
          disabled={!report && !failed}
          onClick={() => setRefresh((r) => r + 1)}
        >
          <RefreshCw size={15} />
          {copy.refresh}
        </Button>
      </div>
      <div className="usage-hero">
        {failed ? (
          <p role="alert">{copy.failed}</p>
        ) : !report ? (
          <p role="status" className="library-loading">
            {copy.loading}
          </p>
        ) : (
          <>
            <UsageSummary
              usage={report.total}
              sessions={report.sessions}
              project={scope === "site"}
            />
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
        {me && <Provider />}
        <p className="small">
          {scope === "mine"
            ? copy.scope
            : report?.billingThrough
              ? copy.projectScope
              : copy.siteScope}
        </p>
      </div>
      {report &&
        (report.models.length ? (
          <div className="usage-grid">
            <section>
              <h2>{copy.models}</h2>
              {report.models.map(({ model, usage, cached }) => (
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
                    {cached != null && (
                      <span>
                        {copy.cached} <b>{count(cached)}</b>
                      </span>
                    )}
                    {usage.thinking != null && (
                      <span>
                        {copy.thinking} <b>{count(usage.thinking)}</b>
                      </span>
                    )}
                    {usage.requests > 0 && (
                      <span>
                        {copy.requests} <b>{count(usage.requests)}</b>
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </section>
            {report.tasks.length > 0 && (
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
            )}
          </div>
        ) : (
          <div className="between usage-empty">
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
