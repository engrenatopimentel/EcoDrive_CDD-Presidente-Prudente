import {
  CLUSTER_LABELS,
  type ClusterRanking,
  type TurnoCluster,
} from "@/lib/ecodrive";

const CLUSTER_ORDER: TurnoCluster[] = ["AB", "C"];

export default function EcoRankingByCluster({
  byCluster,
}: {
  byCluster: Record<TurnoCluster, ClusterRanking>;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, marginTop: 20 }}>
      {CLUSTER_ORDER.map((cluster) => {
        const { entries, meta } = byCluster[cluster];
        if (entries.length === 0) return null;

        return (
          <div className="ranking-card" key={cluster}>
            <h2>{CLUSTER_LABELS[cluster]}</h2>
            <span className="muted">
              Meta (média realizada no mês anterior):{" "}
              {meta !== null ? `${meta.toFixed(2)} kWh/h` : "sem histórico"}
            </span>

            <table className="ranking-table" style={{ marginTop: 12 }}>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Operador</th>
                  <th>Média (kWh/h)</th>
                  <th>Sessões</th>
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
                        <span
                          className="badge-trophy"
                          style={{ marginLeft: 8 }}
                        >
                          🏆 Eco Driver do Mês
                        </span>
                      )}
                      {meta !== null && entry.average !== null && (
                        <span
                          className={`trend ${
                            entry.average < meta ? "is-good" : "is-bad"
                          }`}
                          style={{ marginLeft: 8 }}
                        >
                          {entry.average < meta ? "↓" : "↑"} vs meta
                        </span>
                      )}
                    </td>
                    <td>
                      {entry.average !== null ? entry.average.toFixed(2) : "—"}
                    </td>
                    <td>{entry.sessionsCount}</td>
                    <td>{entry.mostUsedForkliftCode ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}
