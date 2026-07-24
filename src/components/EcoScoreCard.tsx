import { CLUSTER_LABELS, TURNO_LABELS, type OperatorEcoData } from "@/lib/ecodrive";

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

export default function EcoScoreCard({ data }: { data: OperatorEcoData }) {
  const trendPercent =
    data.trend !== null && data.previousAverage
      ? (data.trend / data.previousAverage) * 100
      : null;

  const turnosComSessoes = data.byTurno.filter((t) => t.sessionsCount > 0);

  return (
    <div className="score-card">
      <div className="score-main">
        <span className="score-value">
          {data.average !== null ? data.average.toFixed(2) : "—"}
        </span>
        <span className="score-unit">kWh/h média no mês</span>
        {data.isEcoDriverOfMonth && (
          <span className="badge-trophy">🏆 Eco Driver do Mês</span>
        )}
        {trendPercent !== null && (
          <span
            className={`trend ${
              trendPercent < 0 ? "is-good" : trendPercent > 0 ? "is-bad" : "is-neutral"
            }`}
          >
            {trendPercent < 0 ? "↓" : trendPercent > 0 ? "↑" : "→"}{" "}
            {Math.abs(trendPercent).toFixed(1)}% vs mês anterior
          </span>
        )}
      </div>

      {data.average === null && (
        <p className="muted" style={{ marginTop: 10 }}>
          Sem leituras suficientes neste mês para calcular sua média.
        </p>
      )}

      {data.cluster && (data.meta !== null || data.periodMeta !== null) && (
        <div className="stats-row" style={{ marginTop: 14 }}>
          {data.meta !== null && (
            <div className="stat">
              <span className="stat-value">
                {data.meta.toFixed(2)}
                {metaBadge(data.average, data.meta)}
              </span>
              <span className="stat-label">
                Meta do mês ({CLUSTER_LABELS[data.cluster]}, mês anterior)
              </span>
            </div>
          )}
          {data.periodMeta !== null && (
            <div className="stat">
              <span className="stat-value">
                {data.periodMeta.toFixed(2)}
                {metaBadge(data.average, data.periodMeta)}
              </span>
              <span className="stat-label">Meta do período (abr–jul)</span>
            </div>
          )}
        </div>
      )}

      <div className="stats-row" style={{ marginTop: 14 }}>
        <div className="stat">
          <span className="stat-value">{data.sessionsCount}</span>
          <span className="stat-label">turnos considerados</span>
        </div>
        <div className="stat">
          <span className="stat-value">
            {data.position ? `${data.position}º` : "—"}
            <span className="muted" style={{ fontSize: 13, fontWeight: 400 }}>
              {" "}
              de {data.totalRankedOperators}
            </span>
          </span>
          <span className="stat-label">posição no cluster</span>
        </div>
        <div className="stat">
          <span className="stat-value">
            {data.forkliftCodesUsed.length
              ? data.forkliftCodesUsed.join(", ")
              : "—"}
          </span>
          <span className="stat-label">empilhadeiras operadas</span>
        </div>
      </div>

      {turnosComSessoes.length > 0 && (
        <div className="stats-row" style={{ marginTop: 4 }}>
          {turnosComSessoes.map((t) => (
            <div className="stat" key={t.turno}>
              <span className="stat-value">
                {t.average !== null ? t.average.toFixed(2) : "—"}
              </span>
              <span className="stat-label">
                {TURNO_LABELS[t.turno].split(" (")[0]} ({t.sessionsCount})
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
