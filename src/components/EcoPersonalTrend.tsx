import { formatMonthShort, type OperatorMonthlySummary } from "@/lib/ecodrive";

export default function EcoPersonalTrend({
  summary,
  months,
}: {
  summary: OperatorMonthlySummary;
  months: string[];
}) {
  const values = summary.monthlyAverages.filter((v): v is number => v !== null);
  const max = values.length ? Math.max(...values) : 1;

  return (
    <div className="score-card" style={{ marginTop: 16 }}>
      <h2 style={{ fontSize: 16, marginBottom: 4 }}>Sua evolução no período</h2>
      <span className="muted" style={{ display: "block", marginBottom: 14 }}>
        {formatMonthShort(months[0])}–{formatMonthShort(months[months.length - 1])}{" "}
        de 2026
      </span>

      <div style={{ display: "flex", gap: 16 }}>
        {months.map((m, i) => {
          const value = summary.monthlyAverages[i];
          return (
            <div key={m} style={{ flex: 1, textAlign: "center" }}>
              <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>
                {formatMonthShort(m)}
              </div>
              {value !== null ? (
                <>
                  <div className="summary-value" style={{ marginBottom: 6 }}>
                    {value.toFixed(2)}
                  </div>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{ width: `${(value / max) * 100}%` }}
                    />
                  </div>
                </>
              ) : (
                <span className="muted">—</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
