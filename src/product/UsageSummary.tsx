import { Activity } from "lucide-react";
import type { UsageSummary as Summary } from "@/lib/usage";
import { useI18n } from "./i18n";
import "./activity.css";

export function Provider() {
  const { m } = useI18n();
  return (
    <div className="activity-provider">
      <span className="activity-lens" aria-hidden>
        <Activity size={23} />
      </span>
      <span>
        {m.activity.powered} <strong>Nebius Token Factory</strong>
      </span>
    </div>
  );
}

export function UsageSummary({
  usage,
  sessions,
  project = false,
}: {
  usage: Summary;
  sessions?: number;
  project?: boolean;
}) {
  const {
    m: { activity: copy },
    locale,
  } = useI18n();
  const numbers = new Intl.NumberFormat(locale);
  const count = (n: number | null) => (n === null ? "—" : numbers.format(n));
  return (
    <div className="usage-summary">
      <div className="usage-total">
        <strong>{count(usage.tokens)}</strong>{" "}
        {project ? copy.projectTokens : copy.tokens}
      </div>
      {!!usage.tokens && (
        <div className="usage-split" aria-hidden>
          <span
            style={{ width: ((usage.input ?? 0) / usage.tokens) * 100 + "%" }}
          />
        </div>
      )}
      <dl className="usage-stats">
        <div>
          <dt>{copy.input}</dt>
          <dd>{count(usage.input)}</dd>
        </div>
        <div>
          <dt>{copy.output}</dt>
          <dd>{count(usage.output)}</dd>
        </div>
        <div>
          <dt>{copy.thinking}</dt>
          <dd>{count(usage.thinking)}</dd>
        </div>
        <div>
          <dt>{copy.requests}</dt>
          <dd>{count(usage.requests)}</dd>
        </div>
        {sessions !== undefined && (
          <div>
            <dt>{copy.sessions}</dt>
            <dd>{count(sessions)}</dd>
          </div>
        )}
      </dl>
      {usage.requests > 0 && (
        <p className="small">
          {copy.included}{" "}
          {usage.thinkingReports < usage.requests &&
            copy.coverage(usage.thinkingReports, usage.requests)}
        </p>
      )}
      {usage.partial && <p className="small">{copy.partial}</p>}
    </div>
  );
}
