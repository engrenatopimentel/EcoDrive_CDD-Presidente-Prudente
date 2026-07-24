import { CLUSTER_LABELS, TURNO_LABELS, type OperatorEcoData } from "@/lib/ecodrive";

export default function EcoScoreCard({ data }: { data: OperatorEcoData }) {
  const trendPercent =
    data.trend !== null && data.previousAverage
      ? (data.trend / data.previousAverage) * 100
      : null;

  const metaDiffPercent =
    data.average !== null && data.meta
      ? ((data.average - data.meta) / data.meta) * 100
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

      {data.meta !== null && data.cluster && (
        <p className="muted" style={{ marginTop: 8, fontSize: 13 }}>
          Meta ({CLUSTER_LABELS[data.cluster]}, média realizada no mês
          anterior): <strong>{data.meta.toFixed(2)} kWh/h</strong>
          {metaDiffPercent !== null && (
            <span
              className={`trend ${metaDiffPercent < 0 ? "is-good" : "is-bad"}`}
              style={{ marginLeft: 8 }}
            >
              {metaDiffPercent < 0 ? "↓" : "↑"}{" "}
              {Math.abs(metaDiffPercent).toFixed(1)}% vs meta
            </span>
          )}
        </p>
      )}

      <div className="stats-row">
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
