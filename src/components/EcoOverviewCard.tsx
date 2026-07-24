import type { PeriodOverview } from "@/lib/ecodrive";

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

      <p className="muted" style={{ marginTop: 10, fontSize: 13 }}>
        Média do período (abr–jul):{" "}
        <strong>
          {overview.periodAverage !== null
            ? `${overview.periodAverage.toFixed(2)} kWh/h`
            : "—"}
        </strong>
      </p>
    </div>
  );
}
