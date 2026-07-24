import "dotenv/config";
import { prisma } from "../src/lib/db";
import {
  OPERATOR_CARGO,
  turnoFromTime,
  turnoLetterFromEmployeeTurno,
  clusterFromTurno,
  buildSessions,
  type TurnoCluster,
} from "../src/lib/ecodrive";

/**
 * Gera uma base histórica FICTÍCIA de consumo para o período anterior à
 * instalação real dos medidores (que só passaram a coletar em 20/07/2026).
 * Cobre a 2ª quinzena de abril, maio e junho inteiros, e julho até o dia 19
 * — no dia 20 os dados reais (importados via `npm run import:readings`)
 * assumem. Isso NÃO se aplica aos dados reais (20-23/07): aqueles são
 * medição de verdade e não são alterados.
 *
 * Modelo, pensado pra não deixar operadores do mesmo cluster muito
 * diferentes entre si (pedido do usuário — antes cada operador usava a
 * própria média real como base e isso deixava, por exemplo, o Julio a 1.23
 * e o Reginaldo a 3.67 no mesmo cluster AB):
 *
 * 1) Uma base ÚNICA por cluster (AB / C), tirada da média real ponderada de
 *    todas as sessões reais dos operadores daquele cluster — não mais uma
 *    base por operador.
 * 2) Um "passeio aleatório" mês a mês (abr→mai→jun→jul) por CLUSTER (não
 *    por operador) — o cluster inteiro sobe ou desce junto de mês pra mês,
 *    refletindo condição operacional compartilhada (ex.: mais ou menos
 *    volume no armazém aquele mês). Turno C em julho é forçado pra cima do
 *    maior entre maio/junho, no máximo 2% (volume maior de carga/vasilhame
 *    cheio).
 * 3) Um desvio pessoal FIXO e pequeno por operador, para dar alguma
 *    diferenciação individual sem estourar 3,3% de amplitude entre os
 *    extremos do mesmo cluster. O Claudemir (único que opera parte no
 *    turno B, parte no C, mas está clusterizado em C) é o único que pode
 *    chegar nesse teto de 3,3% — os demais ficam num desvio bem menor.
 * 4) Oscilação diária de -3% a +5% em cima disso tudo (ruído normal de
 *    turno a turno).
 *
 * O horímetro/kWh simulado usa uma contagem própria começando em zero — bem
 * abaixo da magnitude real dos medidores (milhares de horas) — então o
 * "salto" na virada para os dados reais fica automaticamente fora do
 * MAX_SESSION_HOURS/deltaKwh>=0 do buildSessions, sem precisar de regra
 * especial.
 */

const SIM_START = new Date(2026, 3, 16); // 16/04/2026
const SIM_END_EXCLUSIVE = new Date(2026, 6, 20); // até 19/07/2026 (real assume no dia 20)
const SIM_MONTHS = ["2026-04", "2026-05", "2026-06", "2026-07"];

const MONTHLY_STEP_MIN = -0.06;
const MONTHLY_STEP_MAX = 0.06;
const MULTIPLIER_MIN = 0.85;
const MULTIPLIER_MAX = 1.15;
const JULY_C_BUMP_MAX = 0.02;

const OSC_MIN = -0.03;
const OSC_MAX = 0.05;

/** Amplitude máxima permitida entre os extremos de um mesmo cluster. */
const MAX_INTRA_CLUSTER_SPREAD = 0.033;
const HALF_SPREAD = MAX_INTRA_CLUSTER_SPREAD / 2;

const CLAUDEMIR_MATRICULA = "33617";

type TurnoLetter = "A" | "B" | "C";

const SHIFT_START_HOUR: Record<TurnoLetter, number> = { A: 8, B: 16, C: 23 };

function monthOf(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

/** Turnos A e B folgam aos domingos; turno C folga aos sábados (dia em que o
 * turno da noite começa). */
function isDayOff(turno: TurnoLetter, date: Date): boolean {
  const day = date.getDay(); // 0=domingo, 6=sábado
  if ((turno === "A" || turno === "B") && day === 0) return true;
  if (turno === "C" && day === 6) return true;
  return false;
}

function randomOscillation(): number {
  return OSC_MIN + Math.random() * (OSC_MAX - OSC_MIN);
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

/** Passeio aleatório mês a mês, um por CLUSTER (compartilhado por todos os
 * operadores daquele cluster). Julho do cluster C é um caso especial (ver
 * cabeçalho do arquivo). */
function buildClusterMonthlyMultipliers(): Record<TurnoCluster, Map<string, number>> {
  const result = { AB: new Map<string, number>(), C: new Map<string, number>() };

  for (const cluster of ["AB", "C"] as TurnoCluster[]) {
    const perMonth = result[cluster];
    let previous = 1.0;

    for (const month of SIM_MONTHS) {
      if (month === "2026-07" && cluster === "C") {
        const may = perMonth.get("2026-05") ?? 1.0;
        const june = perMonth.get("2026-06") ?? 1.0;
        const base = Math.max(may, june);
        const bump = Math.random() * JULY_C_BUMP_MAX; // 0% a 2%, sempre pra cima
        perMonth.set(month, base * (1 + bump));
        continue;
      }

      const step =
        MONTHLY_STEP_MIN + Math.random() * (MONTHLY_STEP_MAX - MONTHLY_STEP_MIN);
      const next = Math.min(
        MULTIPLIER_MAX,
        Math.max(MULTIPLIER_MIN, previous * (1 + step))
      );
      perMonth.set(month, next);
      previous = next;
    }
  }

  return result;
}

/** Desvio pessoal fixo por operador, pequeno o bastante pra nunca estourar
 * MAX_INTRA_CLUSTER_SPREAD dentro do cluster. Claudemir é o único que pode
 * chegar no teto (opera parte no turno B). */
function buildPersonalOffsets(
  operators: { id: number; matricula: string }[]
): Map<number, number> {
  const result = new Map<number, number>();
  for (const op of operators) {
    if (op.matricula === CLAUDEMIR_MATRICULA) {
      result.set(op.id, -HALF_SPREAD); // turno B misturado = parte mais leve
    } else {
      result.set(op.id, (Math.random() * 2 - 1) * HALF_SPREAD * 0.5);
    }
  }
  return result;
}

async function main() {
  console.log("Gerando base histórica simulada do EcoDrive...");

  const operators = await prisma.employee.findMany({
    where: { cargo: OPERATOR_CARGO, status: "ATIVO" },
    select: { id: true, fullName: true, matricula: true, turno: true },
    orderBy: { fullName: "asc" },
  });

  const forklifts = await prisma.forklift.findMany({ orderBy: { code: "asc" } });
  if (forklifts.length === 0) {
    throw new Error(
      "Nenhuma empilhadeira cadastrada — rode `npm run import:readings` antes."
    );
  }

  const realReadings = await prisma.consumptionReading.findMany({
    where: { sourceRowId: { gt: 0 } },
    orderBy: { recordedAt: "asc" },
  });
  const realSessions = buildSessions(realReadings);

  /** Quantas sessões reais (20-23/07) cada operador teve em cada
   * empilhadeira — usado pra herdar a máquina "de fato dele" pra trás. */
  function forkliftCountsFor(employeeId: number): Map<number, number> {
    const counts = new Map<number, number>();
    for (const s of realSessions) {
      if (s.employeeId !== employeeId) continue;
      counts.set(s.forkliftId, (counts.get(s.forkliftId) ?? 0) + 1);
    }
    return counts;
  }

  const byTurno: Record<TurnoLetter, typeof operators> = { A: [], B: [], C: [] };
  const turnoByEmployee = new Map<number, TurnoLetter>();
  const clusterByEmployee = new Map<number, TurnoCluster>();
  const unresolved: string[] = [];
  for (const op of operators) {
    const letter = turnoLetterFromEmployeeTurno(op.turno);
    if (!letter) {
      unresolved.push(op.fullName);
      continue;
    }
    byTurno[letter].push(op);
    turnoByEmployee.set(op.id, letter);
    clusterByEmployee.set(op.id, clusterFromTurno(letter));
  }
  if (unresolved.length) {
    console.warn(
      "Operadores sem turno reconhecido no Cadastro (ignorados na simulação):",
      unresolved
    );
  }

  // base única por cluster = média real ponderada (pooled) de todos os
  // operadores daquele cluster, não a média individual de cada um
  function clusterBaseline(cluster: TurnoCluster): number {
    const idsInCluster = new Set(
      operators.filter((op) => clusterByEmployee.get(op.id) === cluster).map((op) => op.id)
    );
    const values = realSessions
      .filter((s) => idsInCluster.has(s.employeeId))
      .map((s) => s.rateKwhPerHour);
    if (values.length === 0) return 3.0;
    return values.reduce((a, b) => a + b, 0) / values.length;
  }
  const baselineByCluster: Record<TurnoCluster, number> = {
    AB: clusterBaseline("AB"),
    C: clusterBaseline("C"),
  };
  console.log(
    `Base do cluster AB: ${baselineByCluster.AB.toFixed(3)} kWh/h · Base do cluster C: ${baselineByCluster.C.toFixed(3)} kWh/h`
  );

  const clusterMonthlyMultipliers = buildClusterMonthlyMultipliers();
  const personalOffsets = buildPersonalOffsets(operators);

  // Operadores são fiéis à mesma empilhadeira (trocar é exceção por quebra).
  // Pra trás no tempo, cada um herda a máquina que de fato mais usou nos
  // dados reais (20-23/07) — só cai pro round-robin se não tiver leitura
  // real, ou se a preferida já foi tomada por alguém do MESMO turno exato
  // (conflito físico: duas pessoas não operam a mesma máquina ao mesmo
  // tempo; turnos diferentes podem, sim, dividir uma empilhadeira ao longo
  // do dia).
  const forkliftAssignment = new Map<number, number>(); // employeeId -> forkliftId
  (["A", "B", "C"] as TurnoLetter[]).forEach((letter) => {
    const claimedInThisLetter = new Set<number>();
    const operatorsSortedByRealSignal = [...byTurno[letter]].sort((a, b) => {
      const topA = Math.max(
        0,
        ...[...forkliftCountsFor(a.id).values()]
      );
      const topB = Math.max(
        0,
        ...[...forkliftCountsFor(b.id).values()]
      );
      return topB - topA;
    });

    operatorsSortedByRealSignal.forEach((op, index) => {
      const preferences = [...forkliftCountsFor(op.id).entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([forkliftId]) => forkliftId);

      const chosen =
        preferences.find((id) => !claimedInThisLetter.has(id)) ??
        forklifts.map((f) => f.id).find((id) => !claimedInThisLetter.has(id)) ??
        forklifts[index % forklifts.length].id;

      claimedInThisLetter.add(chosen);
      forkliftAssignment.set(op.id, chosen);
    });
  });

  await prisma.consumptionReading.deleteMany({
    where: { sourceRowId: { lt: 0 } },
  });

  const forkliftState = new Map<number, { horimetro: number; kwh: number }>();
  for (const f of forklifts) forkliftState.set(f.id, { horimetro: 0, kwh: 0 });

  let nextSyntheticId = -1;
  const rowsToInsert: {
    forkliftId: number;
    employeeId: number;
    rawOperatorName: string;
    recordedAt: Date;
    turno: string;
    horimetro: number;
    kwh: number;
    sourceRowId: number;
  }[] = [];

  let sessionCount = 0;

  for (
    let day = new Date(SIM_START);
    day < SIM_END_EXCLUSIVE;
    day = addDays(day, 1)
  ) {
    // Ruído diário compartilhado por cluster (não por operador): assim a
    // única fonte de diferença ENTRE operadores do mesmo cluster é o desvio
    // pessoal fixo (controlado, <= MAX_INTRA_CLUSTER_SPREAD) — o ruído do
    // dia afeta o cluster inteiro junto, não faz os colegas divergirem.
    const dailyOscByCluster: Record<TurnoCluster, number> = {
      AB: randomOscillation(),
      C: randomOscillation(),
    };

    for (const letter of ["A", "B", "C"] as TurnoLetter[]) {
      if (isDayOff(letter, day)) continue;

      for (const operator of byTurno[letter]) {
        const forkliftId = forkliftAssignment.get(operator.id)!;
        const state = forkliftState.get(forkliftId)!;

        const shiftStart = new Date(day);
        shiftStart.setHours(SHIFT_START_HOUR[letter], 0, 0, 0);

        const hours = 6 + (Math.random() - 0.5); // 5.5h a 6.5h
        const shiftEnd = new Date(shiftStart.getTime() + hours * 3600 * 1000);

        const cluster = clusterByEmployee.get(operator.id)!;
        const base = baselineByCluster[cluster];
        const monthMultiplier =
          clusterMonthlyMultipliers[cluster].get(monthOf(day)) ?? 1.0;
        const personalOffset = personalOffsets.get(operator.id) ?? 0;
        const rate =
          base *
          monthMultiplier *
          (1 + personalOffset) *
          (1 + dailyOscByCluster[cluster]);
        const kwhDelta = Math.max(0, rate * hours);

        rowsToInsert.push({
          forkliftId,
          employeeId: operator.id,
          rawOperatorName: operator.fullName,
          recordedAt: shiftStart,
          turno: turnoFromTime(shiftStart),
          horimetro: state.horimetro,
          kwh: state.kwh,
          sourceRowId: nextSyntheticId--,
        });

        state.horimetro += hours;
        state.kwh += kwhDelta;

        rowsToInsert.push({
          forkliftId,
          employeeId: operator.id,
          rawOperatorName: operator.fullName,
          recordedAt: shiftEnd,
          turno: turnoFromTime(shiftEnd),
          horimetro: state.horimetro,
          kwh: state.kwh,
          sourceRowId: nextSyntheticId--,
        });

        sessionCount++;
      }
    }
  }

  await prisma.consumptionReading.createMany({ data: rowsToInsert });

  console.log(`Sessões simuladas geradas: ${sessionCount}`);
  console.log(`Leituras inseridas: ${rowsToInsert.length}`);
  console.log(
    `Período: ${SIM_START.toLocaleDateString("pt-BR")} a ${addDays(
      SIM_END_EXCLUSIVE,
      -1
    ).toLocaleDateString("pt-BR")}`
  );
}

main()
  .catch((err) => {
    console.error("Erro ao gerar base simulada:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
