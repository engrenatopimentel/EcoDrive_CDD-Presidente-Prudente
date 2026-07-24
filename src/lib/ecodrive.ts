import { prisma } from "@/lib/db";

export const OPERATOR_CARGO = "Operador de Empilhadeira";

/** A session (one shift-use of a forklift) can't span longer than this — bigger
 * gaps mean the forklift sat idle / wasn't read, not that someone drove it for days. */
export const MAX_SESSION_HOURS = 14;

/** Minimum sessions in the month before someone can be crowned "Eco Driver do Mês" —
 * keeps a single lucky reading from winning the badge. */
export const MIN_SESSIONS_FOR_BADGE = 3;

export type Turno = "A" | "B" | "C";

export const TURNO_LABELS: Record<Turno, string> = {
  A: "Turno A (06:00–14:20)",
  B: "Turno B (14:00–22:20)",
  C: "Turno C (22:00–06:20)",
};

/** Ranking/meta são comparados dentro de 2 clusters (não 3): A+B (dia/tarde)
 * de um lado, C (noite) do outro — pedido explícito do usuário, já que
 * comparar 1-2 pessoas isoladas por turno não é muito útil. */
export type TurnoCluster = "AB" | "C";

export const CLUSTER_LABELS: Record<TurnoCluster, string> = {
  AB: "Turnos A + B (Manhã/Tarde)",
  C: "Turno C (Noite)",
};

export function clusterFromTurno(turno: Turno | string): TurnoCluster {
  return turno === "C" ? "C" : "AB";
}

/** O turno de cada OPERADOR vem do Cadastro (MANHÃ/TARDE/NOITE) — é isso que
 * decide o cluster dele, não o horário de cada leitura individual (que pode
 * cair fora da janela nominal em dados reais barulhentos, ex.: piloto). */
export function turnoLetterFromEmployeeTurno(
  turno: string | null | undefined
): Turno | null {
  const t = (turno ?? "").toUpperCase();
  if (t.startsWith("MANH")) return "A";
  if (t.startsWith("TARDE")) return "B";
  if (t.startsWith("NOITE")) return "C";
  return null;
}

export function clusterForEmployee(employee: {
  turno: string | null;
}): TurnoCluster | null {
  const letter = turnoLetterFromEmployeeTurno(employee.turno);
  return letter ? clusterFromTurno(letter) : null;
}

/** Shift windows overlap by 20min at handover; A/B are checked first so the
 * overlap resolves to whichever shift is starting. */
export function turnoFromTime(date: Date): Turno {
  const minutes = date.getHours() * 60 + date.getMinutes();
  if (minutes >= 360 && minutes < 860) return "A";
  if (minutes >= 840 && minutes < 1340) return "B";
  return "C";
}

export function monthRange(month: string): { start: Date; end: Date } {
  const [year, monthIndex] = month.split("-").map(Number);
  return {
    start: new Date(year, monthIndex - 1, 1),
    end: new Date(year, monthIndex, 1),
  };
}

export function currentMonthStr(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function previousMonthStr(month: string): string {
  const { start } = monthRange(month);
  start.setMonth(start.getMonth() - 1);
  return currentMonthStr(start);
}

export function nextMonthStr(month: string): string {
  const { start } = monthRange(month);
  start.setMonth(start.getMonth() + 1);
  return currentMonthStr(start);
}

/** Meses cobertos pela base histórica (real + simulada) — abril (2ª
 * quinzena) a julho de 2026. Usado no resumo consolidado de evolução mês a
 * mês. */
export const HISTORY_MONTHS = ["2026-04", "2026-05", "2026-06", "2026-07"];

export function formatMonthShort(month: string): string {
  const { start } = monthRange(month);
  const label = new Intl.DateTimeFormat("pt-BR", { month: "short" }).format(start);
  return label.replace(".", "").charAt(0).toUpperCase() + label.replace(".", "").slice(1);
}

export function formatMonthLabel(month: string): string {
  const { start } = monthRange(month);
  const label = new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
  }).format(start);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

type Reading = {
  id: number;
  forkliftId: number;
  employeeId: number | null;
  recordedAt: Date;
  horimetro: number;
  kwh: number;
  turno: string;
};

export type ConsumptionSession = {
  employeeId: number;
  forkliftId: number;
  turno: string;
  recordedAt: Date;
  rateKwhPerHour: number;
  deltaKwh: number;
  deltaHoras: number;
};

/** Turns raw meter readings into per-shift consumption sessions by diffing
 * consecutive readings of the same forklift. A session is attributed to the
 * operator who logged the opening reading (they're the one who used the
 * machine until the next checkpoint). Gaps where the forklift wasn't
 * operated (delta <= 0) or that span too long (missed readings, absence)
 * are silently dropped — exactly the "desconsiderar da média" rule. */
export function buildSessions(readings: Reading[]): ConsumptionSession[] {
  const byForklift = new Map<number, Reading[]>();
  for (const reading of readings) {
    const list = byForklift.get(reading.forkliftId);
    if (list) list.push(reading);
    else byForklift.set(reading.forkliftId, [reading]);
  }

  const sessions: ConsumptionSession[] = [];
  for (const list of byForklift.values()) {
    list.sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime());
    for (let i = 1; i < list.length; i++) {
      const prev = list[i - 1];
      const curr = list[i];
      if (prev.employeeId == null) continue;

      const deltaHoras = curr.horimetro - prev.horimetro;
      const deltaKwh = curr.kwh - prev.kwh;
      if (deltaHoras <= 0 || deltaHoras > MAX_SESSION_HOURS) continue;
      if (deltaKwh < 0) continue;

      sessions.push({
        employeeId: prev.employeeId,
        forkliftId: prev.forkliftId,
        turno: prev.turno,
        recordedAt: prev.recordedAt,
        rateKwhPerHour: deltaKwh / deltaHoras,
        deltaKwh,
        deltaHoras,
      });
    }
  }
  return sessions;
}

async function getAllSessions(): Promise<ConsumptionSession[]> {
  const readings = await prisma.consumptionReading.findMany({
    orderBy: { recordedAt: "asc" },
  });
  return buildSessions(readings);
}

async function getMonthSessions(month: string): Promise<ConsumptionSession[]> {
  const sessions = await getAllSessions();
  const range = monthRange(month);
  return sessions.filter((s) => inRange(s.recordedAt, range));
}

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

function inRange(date: Date, range: { start: Date; end: Date }): boolean {
  return date >= range.start && date < range.end;
}

function mostFrequent<T>(values: T[]): T | null {
  if (values.length === 0) return null;
  const counts = new Map<T, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best: T = values[0];
  let bestCount = 0;
  for (const [v, count] of counts) {
    if (count > bestCount) {
      best = v;
      bestCount = count;
    }
  }
  return best;
}

export type TurnoBreakdown = {
  turno: Turno;
  average: number | null;
  sessionsCount: number;
};

export type OperatorEcoData = {
  average: number | null;
  sessionsCount: number;
  previousAverage: number | null;
  trend: number | null;
  position: number | null;
  totalRankedOperators: number;
  forkliftCodesUsed: string[];
  isEcoDriverOfMonth: boolean;
  byTurno: TurnoBreakdown[];
  cluster: TurnoCluster | null;
  meta: number | null;
  periodMeta: number | null;
};

export async function getOperatorEcoData(
  employeeId: number,
  month: string
): Promise<OperatorEcoData> {
  const monthSessions = (await getMonthSessions(month)).filter(
    (s) => s.employeeId === employeeId
  );
  const previousMonthSessions = (
    await getMonthSessions(previousMonthStr(month))
  ).filter((s) => s.employeeId === employeeId);

  const monthAverage = average(monthSessions.map((s) => s.rateKwhPerHour));
  const previousAverage = average(
    previousMonthSessions.map((s) => s.rateKwhPerHour)
  );

  const byTurno: TurnoBreakdown[] = (["A", "B", "C"] as Turno[]).map(
    (turno) => {
      const turnoSessions = monthSessions.filter((s) => s.turno === turno);
      return {
        turno,
        average: average(turnoSessions.map((s) => s.rateKwhPerHour)),
        sessionsCount: turnoSessions.length,
      };
    }
  );

  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: { turno: true },
  });
  const cluster = employee ? clusterForEmployee(employee) : null;

  const [clusterRanking, meta, periodMeta] = await Promise.all([
    cluster ? getFleetRankingByCluster(month) : null,
    cluster ? getClusterMeta(month, cluster) : Promise.resolve(null),
    cluster ? getClusterPeriodAverage(cluster) : Promise.resolve(null),
  ]);

  const ranking = cluster && clusterRanking ? clusterRanking[cluster].entries : [];
  const positionIndex = ranking.findIndex((r) => r.employeeId === employeeId);
  const rankingEntry = ranking.find((r) => r.employeeId === employeeId);

  const forkliftIds = [...new Set(monthSessions.map((s) => s.forkliftId))];
  const forklifts = forkliftIds.length
    ? await prisma.forklift.findMany({ where: { id: { in: forkliftIds } } })
    : [];

  return {
    average: monthAverage,
    sessionsCount: monthSessions.length,
    previousAverage,
    trend:
      monthAverage != null && previousAverage != null
        ? monthAverage - previousAverage
        : null,
    position: positionIndex >= 0 ? positionIndex + 1 : null,
    totalRankedOperators: ranking.length,
    forkliftCodesUsed: forklifts.map((f) => f.code),
    isEcoDriverOfMonth: rankingEntry?.isEcoDriverOfMonth ?? false,
    byTurno,
    cluster,
    meta,
    periodMeta,
  };
}

export type FleetRankingEntry = {
  employeeId: number;
  fullName: string;
  average: number | null;
  sessionsCount: number;
  mostUsedForkliftCode: string | null;
  isEcoDriverOfMonth: boolean;
};

function rankEntries(
  operators: { id: number; fullName: string }[],
  sessions: ConsumptionSession[],
  forkliftCodeById: Map<number, string>
): FleetRankingEntry[] {
  const entries: FleetRankingEntry[] = operators.map((operator) => {
    const operatorSessions = sessions.filter(
      (s) => s.employeeId === operator.id
    );
    const mostUsedForkliftId = mostFrequent(
      operatorSessions.map((s) => s.forkliftId)
    );
    return {
      employeeId: operator.id,
      fullName: operator.fullName,
      average: average(operatorSessions.map((s) => s.rateKwhPerHour)),
      sessionsCount: operatorSessions.length,
      mostUsedForkliftCode:
        mostUsedForkliftId != null
          ? forkliftCodeById.get(mostUsedForkliftId) ?? null
          : null,
      isEcoDriverOfMonth: false,
    };
  });

  entries.sort((a, b) => {
    if (a.average == null && b.average == null) return 0;
    if (a.average == null) return 1;
    if (b.average == null) return -1;
    return a.average - b.average;
  });

  const winner = entries.find(
    (e) => e.average != null && e.sessionsCount >= MIN_SESSIONS_FOR_BADGE
  );
  if (winner) winner.isEcoDriverOfMonth = true;

  return entries;
}

export async function getFleetRanking(
  month: string
): Promise<FleetRankingEntry[]> {
  const [operators, monthSessions, forklifts] = await Promise.all([
    prisma.employee.findMany({
      where: { cargo: OPERATOR_CARGO, status: "ATIVO" },
      select: { id: true, fullName: true },
    }),
    getMonthSessions(month),
    prisma.forklift.findMany(),
  ]);

  const forkliftCodeById = new Map(forklifts.map((f) => [f.id, f.code]));
  return rankEntries(operators, monthSessions, forkliftCodeById);
}

async function getOperatorsByCluster(): Promise<
  Record<TurnoCluster, { id: number; fullName: string }[]>
> {
  const operators = await prisma.employee.findMany({
    where: { cargo: OPERATOR_CARGO, status: "ATIVO" },
    select: { id: true, fullName: true, turno: true },
  });
  const result: Record<TurnoCluster, { id: number; fullName: string }[]> = {
    AB: [],
    C: [],
  };
  for (const op of operators) {
    const cluster = clusterForEmployee(op);
    if (cluster) result[cluster].push({ id: op.id, fullName: op.fullName });
  }
  return result;
}

export type PeriodOverview = {
  currentAverage: number | null;
  previousAverage: number | null;
  trendPercent: number | null;
  periodAverage: number | null;
  sessionsCount: number;
};

async function buildOverview(
  month: string,
  includesEmployee: (employeeId: number) => boolean
): Promise<PeriodOverview> {
  const sessions = (await getAllSessions()).filter((s) =>
    includesEmployee(s.employeeId)
  );
  const range = monthRange(month);
  const previousRange = monthRange(previousMonthStr(month));

  const currentValues = sessions
    .filter((s) => inRange(s.recordedAt, range))
    .map((s) => s.rateKwhPerHour);
  const previousValues = sessions
    .filter((s) => inRange(s.recordedAt, previousRange))
    .map((s) => s.rateKwhPerHour);

  const currentAverage = average(currentValues);
  const previousAverage = average(previousValues);

  return {
    currentAverage,
    previousAverage,
    trendPercent:
      currentAverage !== null && previousAverage
        ? ((currentAverage - previousAverage) / previousAverage) * 100
        : null,
    periodAverage: average(sessions.map((s) => s.rateKwhPerHour)),
    sessionsCount: currentValues.length,
  };
}

/** Visão geral do mês selecionado para a frota inteira (todos os clusters),
 * com comparação vs mês anterior e a média do período todo (abr-jul) como
 * referência de longo prazo — pro gestor, no mesmo formato do card do
 * operador. */
export async function getGlobalOverview(month: string): Promise<PeriodOverview> {
  return buildOverview(month, () => true);
}

/** Mesma visão geral, só que restrita a um cluster (AB ou C). */
export async function getClusterOverview(
  month: string,
  cluster: TurnoCluster
): Promise<PeriodOverview> {
  const operatorsByCluster = await getOperatorsByCluster();
  const idsInCluster = new Set(operatorsByCluster[cluster].map((op) => op.id));
  return buildOverview(month, (employeeId) => idsInCluster.has(employeeId));
}

/** Previous month's pooled average for a cluster (all sessions belonging to
 * operators nominally assigned to that cluster) — used as the "meta"
 * (target) since there's no fixed goal: the bar is what the cluster itself
 * already achieved last month. */
export async function getClusterMeta(
  month: string,
  cluster: TurnoCluster
): Promise<number | null> {
  const operatorsByCluster = await getOperatorsByCluster();
  const idsInCluster = new Set(operatorsByCluster[cluster].map((op) => op.id));
  const prevMonthSessions = await getMonthSessions(previousMonthStr(month));
  const clusterSessions = prevMonthSessions.filter((s) =>
    idsInCluster.has(s.employeeId)
  );
  return average(clusterSessions.map((s) => s.rateKwhPerHour));
}

/** Média do cluster no período histórico inteiro (abr-jul) — a "meta de
 * longo prazo", diferente da meta do mês (que é só o mês anterior). */
export async function getClusterPeriodAverage(
  cluster: TurnoCluster
): Promise<number | null> {
  const operatorsByCluster = await getOperatorsByCluster();
  const idsInCluster = new Set(operatorsByCluster[cluster].map((op) => op.id));
  const sessions = (await getAllSessions()).filter((s) =>
    idsInCluster.has(s.employeeId)
  );
  return average(sessions.map((s) => s.rateKwhPerHour));
}

export type ClusterRanking = {
  meta: number | null;
  entries: FleetRankingEntry[];
};

/** Ranking clustered as A+B vs C (not 3 separate turnos — comparing 1-2
 * people alone per turno isn't useful), grouped by each operator's assigned
 * turno in the Cadastro — not by the clock-time of each reading, which can
 * be noisy in real data (e.g. pilot-testing readings logged off-shift).
 * Includes the "meta" (previous month's cluster-wide average) as the
 * reference line. */
export async function getFleetRankingByCluster(
  month: string
): Promise<Record<TurnoCluster, ClusterRanking>> {
  const [operatorsByCluster, monthSessions, forklifts] = await Promise.all([
    getOperatorsByCluster(),
    getMonthSessions(month),
    prisma.forklift.findMany(),
  ]);

  const forkliftCodeById = new Map(forklifts.map((f) => [f.id, f.code]));

  const result = {} as Record<TurnoCluster, ClusterRanking>;
  for (const cluster of ["AB", "C"] as TurnoCluster[]) {
    const operatorsInCluster = operatorsByCluster[cluster];
    const operatorIds = new Set(operatorsInCluster.map((op) => op.id));
    const clusterSessions = monthSessions.filter((s) =>
      operatorIds.has(s.employeeId)
    );
    result[cluster] = {
      meta: await getClusterMeta(month, cluster),
      entries: rankEntries(operatorsInCluster, clusterSessions, forkliftCodeById),
    };
  }
  return result;
}

export type OperatorMonthlySummary = {
  employeeId: number;
  fullName: string;
  cluster: TurnoCluster | null;
  monthlyAverages: (number | null)[]; // alinhado com HISTORY_MONTHS
};

/** Evolução mês a mês (abr-jul) de cada operador, pra dar uma visão do
 * período inteiro de uma vez — não só do mês selecionado. */
export async function getConsolidatedSummary(): Promise<OperatorMonthlySummary[]> {
  const [operators, sessions] = await Promise.all([
    prisma.employee.findMany({
      where: { cargo: OPERATOR_CARGO, status: "ATIVO" },
      select: { id: true, fullName: true, turno: true },
    }),
    getAllSessions(),
  ]);

  const summaries: OperatorMonthlySummary[] = operators.map((op) => {
    const monthlyAverages = HISTORY_MONTHS.map((month) => {
      const range = monthRange(month);
      const values = sessions
        .filter((s) => s.employeeId === op.id && inRange(s.recordedAt, range))
        .map((s) => s.rateKwhPerHour);
      return average(values);
    });
    return {
      employeeId: op.id,
      fullName: op.fullName,
      cluster: clusterForEmployee(op),
      monthlyAverages,
    };
  });

  summaries.sort((a, b) => {
    const clusterCompare = (a.cluster ?? "").localeCompare(b.cluster ?? "");
    return clusterCompare !== 0 ? clusterCompare : a.fullName.localeCompare(b.fullName);
  });

  return summaries;
}

export function isForkliftOperator(employee: { cargo: string | null }): boolean {
  return employee.cargo === OPERATOR_CARGO;
}

/** Cargos exatos (conferidos contra o Cadastro real — sem "de": "Supervisor
 * Frota", não "Supervisor de Frota") liberados pra ver o painel de gestão.
 * Match exato, não substring — um "Supervisor de RH" ou "Gerente
 * Comercial" de outra área NÃO deve ver dados da frota. */
const MANAGER_CARGOS = new Set([
  "SUPERVISOR FROTA",
  "GERENTE OPERAÇÕES",
  "COORDENADOR OPERAÇÕES",
  "SUPERVISOR OPERAÇÕES",
]);

export function isFleetManager(employee: { cargo: string | null }): boolean {
  return MANAGER_CARGOS.has((employee.cargo ?? "").toUpperCase());
}

/** Trava de acesso: só quem é operador de empilhadeira ou um dos cargos de
 * gestão da frota acima pode logar no EcoDrive — os outros ~130
 * colaboradores do Cadastro (outras áreas) ficam de fora, mesmo com a
 * senha padrão certa. */
export function isAllowedToLogin(employee: { cargo: string | null }): boolean {
  return isForkliftOperator(employee) || isFleetManager(employee);
}
