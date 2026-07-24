import type { PeriodOverview } from "@/lib/ecodrive";

function metaBadge(current: number | null, meta: number | null) {
  if (current === null || !meta) return null;
  const diffPercent = ((current - meta) / meta) * 100;
  return (
    <span
      className={`trend ${diffPercent < 0 ? "is-good" : "is-bad"}`}
      style={{ marginLeft: 6 }}
    >
      {diffPercent < 0 ? "↓" : "↑"} {Math.abs(diffPercent).toFixed(1)}%
    </span>
  );
}

export default function EcoOverviewCard({
  title,
  overview,
}: {
  title: string;
  overview: PeriodOverview;
}) {
  const trendPercent = overview.trendPercent;

  return (
    <div className="score-card">
      <h2 style={{ fontSize: 15, marginBottom: 8 }}>{title}</h2>
      <div className="score-main">
        <span className="score-value" style={{ fontSize: 32 }}>
          {overview.currentAverage !== null
            ? overview.currentAverage.toFixed(2)
            : "—"}
        </span>
        <span className="score-unit">kWh/h média no mês</span>
        {trendPercent !== null && (
          <span
            className={`trend ${
              trendPercent < 0
                ? "is-good"
                : trendPercent > 0
                  ? "is-bad"
                  : "is-neutral"
            }`}
          >
            {trendPercent < 0 ? "↓" : trendPercent > 0 ? "↑" : "→"}{" "}
            {Math.abs(trendPercent).toFixed(1)}% vs mês anterior
          </span>
        )}
      </div>

      {(overview.previousAverage !== null || overview.periodAverage !== null) && (
        <div className="stats-row" style={{ marginTop: 12 }}>
          {overview.previousAverage !== null && (
            <div className="stat">
              <span className="stat-value">
                {overview.previousAverage.toFixed(2)}
                {metaBadge(overview.currentAverage, overview.previousAverage)}
              </span>
              <span className="stat-label">Meta do mês (mês anterior)</span>
            </div>
          )}
          {overview.periodAverage !== null && (
            <div className="stat">
              <span className="stat-value">
                {overview.periodAverage.toFixed(2)}
                {metaBadge(overview.currentAverage, overview.periodAverage)}
              </span>
              <span className="stat-label">Meta do período (abr–jul)</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
