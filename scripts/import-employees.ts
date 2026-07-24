import "dotenv/config";
import path from "node:path";
import fs from "node:fs";
import * as XLSX from "xlsx";
import { prisma } from "../src/lib/db";
import {
  defaultPasswordFor,
  normalizeCpf,
  normalizeName,
} from "../src/lib/normalize";
import { hashPassword } from "../src/lib/auth";

const SOURCE_DIR = process.env.CADASTRO_SOURCE_DIR ?? "";
const FILE = "Cadastro de Colaboradores.xlsx";

/** O campo "Turno" do Cadastro está desatualizado para estes operadores —
 * confirmado com o gestor da frota em 24/07/2026. Sobrescreve o valor lido
 * da planilha para não voltar a ficar errado a cada reimportação. */
const TURNO_OVERRIDE_BY_MATRICULA: Record<string, string> = {
  "33617": "NOITE", // Claudemir Ferreira: era TARDE no Cadastro
  "33270": "MANHÃ", // Matheus Gabriel de Souza Andrade: era TARDE no Cadastro
  "33376": "TARDE", // Julio Cesar Sobral Santos: era NOITE no Cadastro
  "33423": "TARDE", // Reginaldo Borges Perpetuo: era NOITE no Cadastro
};

type Row = Record<string, unknown>;

function readSheet(filename: string): Row[] {
  if (!SOURCE_DIR) {
    console.warn(
      "  aviso: CADASTRO_SOURCE_DIR não configurado no .env — nada para importar."
    );
    return [];
  }
  const filePath = path.join(SOURCE_DIR, filename);
  if (!fs.existsSync(filePath)) {
    console.warn(`  aviso: arquivo não encontrado, pulando: ${filePath}`);
    return [];
  }
  const workbook = XLSX.readFile(filePath, { cellText: false, cellDates: true });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) return [];
  return XLSX.utils.sheet_to_json<Row>(sheet, { defval: null, raw: true });
}

function str(row: Row, key: string): string | null {
  const v = row[key];
  if (v === null || v === undefined) return null;
  return String(v).trim() || null;
}

async function backupDatabase() {
  const dbUrl = process.env.DATABASE_URL ?? "";
  const match = dbUrl.match(/^file:(.+)$/);
  if (!match) return;
  const dbPath = path.resolve(__dirname, "..", match[1]);
  if (!fs.existsSync(dbPath)) return;

  const backupDir = path.resolve(__dirname, "..", "data", "backups");
  fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = path.join(backupDir, `ecodrive-${stamp}.db`);
  fs.copyFileSync(dbPath, backupPath);
  console.log(`Backup criado em ${backupPath}`);
}

async function main() {
  console.log(`Lendo arquivo de origem em: ${SOURCE_DIR || "(não configurado)"}\n`);
  await backupDatabase();

  const rows = readSheet(FILE);
  console.log(`Cadastro de Colaboradores: ${rows.length} linhas`);

  let created = 0;
  let updated = 0;
  let skippedInvalidCpf = 0;

  for (const row of rows) {
    const matricula = str(row, "Matrícula");
    const fullName = str(row, "Colaborador");
    const rawCpf = str(row, "CPF");
    const cpf = rawCpf ? normalizeCpf(rawCpf) : null;

    if (!matricula || !fullName) continue;
    if (!cpf || cpf.length !== 11) {
      skippedInvalidCpf++;
      console.warn(
        `  aviso: CPF inválido/ausente para "${fullName}" (matrícula ${matricula}) — login por CPF não funcionará para essa pessoa`
      );
    }

    const fullNameNormalized = normalizeName(fullName);
    const profileData = {
      fullName,
      fullNameNormalized,
      cargo: str(row, "Cargo"),
      liderancaNome: str(row, "Liderança"),
      status: str(row, "Status"),
      turno: TURNO_OVERRIDE_BY_MATRICULA[matricula] ?? str(row, "Turno"),
    };

    const existing = await prisma.employee.findUnique({
      where: { matricula },
    });

    if (existing) {
      await prisma.employee.update({
        where: { matricula },
        data: {
          ...profileData,
          ...(cpf ? { cpf } : {}),
        },
      });
      updated++;
    } else {
      const passwordHash = await hashPassword(defaultPasswordFor(fullName));
      await prisma.employee.create({
        data: {
          matricula,
          cpf: cpf ?? `SEM-CPF-${matricula}`,
          passwordHash,
          ...profileData,
        },
      });
      created++;
    }
  }

  const report = [
    `Importação de colaboradores finalizada em ${new Date().toLocaleString("pt-BR")}`,
    `Colaboradores upsertados: ${created + updated} (${created} novos, ${updated} atualizados)`,
    `Senhas padrão novas atribuídas: ${created}`,
    `CPFs inválidos/ausentes no Cadastro: ${skippedInvalidCpf}`,
  ].join("\n");

  console.log("\n" + report);
  const reportPath = path.resolve(
    __dirname,
    "..",
    "last-employees-import-report.txt"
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
