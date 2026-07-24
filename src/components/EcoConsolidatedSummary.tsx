import { Fragment } from "react";
import {
  CLUSTER_LABELS,
  formatMonthShort,
  type OperatorMonthlySummary,
  type TurnoCluster,
} from "@/lib/ecodrive";

function rowMax(values: (number | null)[]): number {
  const nums = values.filter((v): v is number => v !== null);
  return nums.length ? Math.max(...nums) : 1;
}

export default function EcoConsolidatedSummary({
  summary,
  months,
}: {
  summary: OperatorMonthlySummary[];
  months: string[];
}) {
  const clusters: TurnoCluster[] = ["AB", "C"];

  return (
    <div className="ranking-card" style={{ marginTop: 20 }}>
      <h2>Resumo do período</h2>
      <span className="muted">
        Evolução mês a mês, {formatMonthShort(months[0])}–
        {formatMonthShort(months[months.length - 1])} de 2026
      </span>

      <table className="ranking-table summary-table" style={{ marginTop: 12 }}>
        <thead>
          <tr>
            <th>Operador</th>
            {months.map((m) => (
              <th key={m} style={{ textAlign: "center" }}>
                {formatMonthShort(m)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {clusters.map((cluster) => {
            const rows = summary.filter((s) => s.cluster === cluster);
            if (rows.length === 0) return null;
            return (
              <Fragment key={cluster}>
                <tr>
                  <td
                    colSpan={months.length + 1}
                    className="summary-cluster-header"
                  >
                    {CLUSTER_LABELS[cluster]}
                  </td>
                </tr>
                {rows.map((row) => {
                  const max = rowMax(row.monthlyAverages);
                  return (
                    <tr key={row.employeeId}>
                      <td>{row.fullName}</td>
                      {row.monthlyAverages.map((value, i) => (
                        <td key={months[i]} style={{ minWidth: 88 }}>
                          {value !== null ? (
                            <div className="summary-cell">
                              <span className="summary-value">
                                {value.toFixed(2)}
                              </span>
                              <div className="bar-track summary-bar-track">
                                <div
                                  className="bar-fill"
                                  style={{ width: `${(value / max) * 100}%` }}
                                />
                              </div>
                            </div>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
