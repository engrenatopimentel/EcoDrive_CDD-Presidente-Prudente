import "dotenv/config";
import path from "node:path";
import fs from "node:fs";
import * as XLSX from "xlsx";
import { prisma } from "../src/lib/db";
import { normalizeName } from "../src/lib/normalize";
import { OPERATOR_CARGO, turnoFromTime } from "../src/lib/ecodrive";

const SOURCE_DIR = process.env.READINGS_SOURCE_DIR ?? "";

const FILE = "Consumo Armazém(1-32).xlsx";

type Row = Record<string, unknown>;

function readSheet(filename: string, sheetName?: string): Row[] {
  if (!SOURCE_DIR) {
    console.warn(
      "  aviso: READINGS_SOURCE_DIR não configurado no .env — nada para importar."
    );
    return [];
  }
  const filePath = path.join(SOURCE_DIR, filename);
  if (!fs.existsSync(filePath)) {
    console.warn(`  aviso: arquivo não encontrado, pulando: ${filePath}`);
    return [];
  }
  const workbook = XLSX.readFile(filePath, { cellDates: true });
  const sheet = workbook.Sheets[sheetName ?? workbook.SheetNames[0]];
  if (!sheet) return [];
  return XLSX.utils.sheet_to_json<Row>(sheet, { defval: null, raw: true });
}

function str(row: Row, key: string): string | null {
  const v = row[key];
  if (v === null || v === undefined) return null;
  return String(v).trim() || null;
}

function num(row: Row, key: string): number | null {
  const v = row[key];
  if (v === null || v === undefined || v === "") return null;
  const n = Number(String(v).trim().replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/** Some pilot rows recorded the plate without the "EMP" prefix (e.g. "4805"
 * instead of "EMP4805") — normalize so they land on the same Forklift. */
function normalizePlaca(raw: string): string {
  const trimmed = raw.trim().toUpperCase();
  return /^\d+$/.test(trimmed) ? `EMP${trimmed}` : trimmed;
}

/** Excel's date epoch is 1899-12-30; used only if a cell wasn't auto-parsed
 * as a Date (cellDates:true normally handles it). */
function excelSerialToDate(serial: number): Date {
  return new Date(Math.round((serial - 25569) * 86400 * 1000));
}

async function main() {
  console.log(`Lendo arquivo de origem em: ${SOURCE_DIR || "(não configurado)"}\n`);

  const rows = readSheet(FILE);
  console.log(`Consumo Armazém: ${rows.length} linhas`);

  const operators = await prisma.employee.findMany({
    where: { cargo: OPERATOR_CARGO },
    select: { id: true, fullName: true, fullNameNormalized: true },
  });

  let created = 0;
  let updated = 0;
  let skippedInvalid = 0;
  const unmatchedOperators: { rowId: number; rawName: string }[] = [];
  const forkliftCache = new Map<string, number>();

  for (const row of rows) {
    const sourceRowId = num(row, "ID");
    const rawOperatorName = str(row, "Nome do Operador");
    const rawPlaca = str(row, "Placa");
    const recordedAtRaw = row["Hora de início"];
    const horimetro = num(row, "Horimetro");
    const kwh = num(row, "kw/h");

    if (
      !sourceRowId ||
      !rawOperatorName ||
      !rawPlaca ||
      horimetro == null ||
      kwh == null
    ) {
      skippedInvalid++;
      continue;
    }

    let recordedAt: Date;
    if (recordedAtRaw instanceof Date) {
      recordedAt = recordedAtRaw;
    } else {
      const serial = Number(recordedAtRaw);
      if (!Number.isFinite(serial)) {
        skippedInvalid++;
        continue;
      }
      recordedAt = excelSerialToDate(serial);
    }

    const placaCode = normalizePlaca(rawPlaca);
    let forkliftId = forkliftCache.get(placaCode);
    if (!forkliftId) {
      const forklift = await prisma.forklift.upsert({
        where: { code: placaCode },
        create: { code: placaCode },
        update: {},
      });
      forkliftId = forklift.id;
      forkliftCache.set(placaCode, forkliftId);
    }

    const operatorNormalized = normalizeName(rawOperatorName);
    const matchedOperator = operators.find(
      (op) =>
        op.fullNameNormalized === operatorNormalized ||
        op.fullNameNormalized.startsWith(`${operatorNormalized} `)
    );
    if (!matchedOperator) {
      unmatchedOperators.push({ rowId: sourceRowId, rawName: rawOperatorName });
    }

    const data = {
      forkliftId,
      employeeId: matchedOperator?.id ?? null,
      rawOperatorName,
      recordedAt,
      turno: turnoFromTime(recordedAt),
      horimetro,
      kwh,
      sourceRowId,
    };

    const existing = await prisma.consumptionReading.findUnique({
      where: { sourceRowId },
    });
    if (existing) {
      await prisma.consumptionReading.update({
        where: { sourceRowId },
        data,
      });
      updated++;
    } else {
      await prisma.consumptionReading.create({ data });
      created++;
    }
  }

  const report = [
    `Importação de leituras finalizada em ${new Date().toLocaleString("pt-BR")}`,
    `Linhas lidas: ${rows.length}`,
    `Leituras criadas: ${created}, atualizadas: ${updated}`,
    `Linhas inválidas/incompletas ignoradas: ${skippedInvalid}`,
    `Operadores não identificados: ${unmatchedOperators.length}/${created + updated}`,
    "",
    unmatchedOperators.length
      ? `NÃO IDENTIFICADOS (revisar nome na planilha — provável linha de teste ou erro de digitação):\n${unmatchedOperators
          .map((u) => `  - [linha ${u.rowId}] "${u.rawName}"`)
          .join("\n")}`
      : "Todas as linhas casaram com um operador do Cadastro.",
  ].join("\n");

  console.log("\n" + report);
  const reportPath = path.resolve(
    __dirname,
    "..",
    "last-readings-import-report.txt"
  );
  fs.writeFileSync(reportPath, report, "utf-8");
  console.log(`\nRelatório salvo em: ${reportPath}`);
}

main()
  .catch((err) => {
    console.error("Erro na importação:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
