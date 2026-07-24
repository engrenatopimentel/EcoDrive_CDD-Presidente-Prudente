import type { FleetRankingEntry } from "@/lib/ecodrive";

export default function EcoRankingTable({
  entries,
  monthLabel,
}: {
  entries: FleetRankingEntry[];
  monthLabel: string;
}) {
  return (
    <div className="ranking-card">
      <h2>Ranking da frota</h2>
      <span className="muted">
        Menor média de kWh/h = operação mais eficiente · {monthLabel}
      </span>

      <table className="ranking-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Operador</th>
            <th>Média (kWh/h)</th>
            <th>Turnos</th>
            <th>Empilhadeira +usada</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry, index) => (
            <tr key={entry.employeeId}>
              <td className="rank-position">{index + 1}º</td>
              <td>
                {entry.fullName}
                {entry.isEcoDriverOfMonth && (
                  <span className="badge-trophy" style={{ marginLeft: 8 }}>
                    🏆 Eco Driver do Mês
                  </span>
                )}
              </td>
              <td>{entry.average !== null ? entry.average.toFixed(2) : "—"}</td>
              <td>{entry.sessionsCount}</td>
              <td>{entry.mostUsedForkliftCode ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
