import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { prisma } from "../src/lib/db";

/**
 * Applies each prisma/migrations/<folder>/migration.sql directly through the
 * libsql driver adapter instead of `prisma migrate dev`/`db execute`.
 *
 * Why this exists: this project's folder path contains accented characters
 * ("Gestão", "combustível", "Média"), and Node's child_process.spawn fails
 * with ENOENT for the Prisma schema-engine binary on Windows for this kind
 * of path (confirmed independent of Prisma — a plain `spawn()` call to the
 * same .exe reproduces it). Every prisma CLI command that touches the actual
 * database (`migrate dev`, `migrate deploy`, `db execute`, `db push`) goes
 * through that spawned binary and is blocked here. Runtime queries via
 * PrismaClient + adapter-libsql do NOT spawn anything (confirmed working),
 * so this script applies the same DDL a migration would, then records it in
 * _prisma_migrations so `prisma migrate status` on a machine without this
 * path issue (CI, production, a teammate) recognizes it as already applied.
 *
 * If you add new models/fields: edit prisma/schema.prisma, hand-write the
 * matching SQL in a new prisma/migrations/<timestamp>_name/migration.sql
 * folder (or run `prisma migrate dev` on a machine where this path issue
 * doesn't apply to generate it), then run this script again — it skips
 * migrations already recorded in _prisma_migrations.
 */

const MIGRATIONS_DIR = path.resolve(__dirname, "..", "prisma", "migrations");

async function main() {
  const folders = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => fs.statSync(path.join(MIGRATIONS_DIR, f)).isDirectory())
    .sort();

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "checksum" TEXT NOT NULL,
      "finished_at" DATETIME,
      "migration_name" TEXT NOT NULL,
      "logs" TEXT,
      "rolled_back_at" DATETIME,
      "started_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "applied_steps_count" INTEGER NOT NULL DEFAULT 0
    )
  `);

  for (const folder of folders) {
    const alreadyApplied = await prisma.$queryRawUnsafe<{ c: number }[]>(
      `SELECT COUNT(*) as c FROM "_prisma_migrations" WHERE migration_name = ?`,
      folder
    );
    if (Number(alreadyApplied[0]?.c) > 0) {
      console.log(`Já aplicada: ${folder}`);
      continue;
    }

    const sqlPath = path.join(MIGRATIONS_DIR, folder, "migration.sql");
    const sql = fs.readFileSync(sqlPath, "utf-8");
    const checksum = crypto.createHash("sha256").update(sql).digest("hex");

    const withoutComments = sql
      .split("\n")
      .filter((line) => !line.trim().startsWith("--"))
      .join("\n");
    const statements = withoutComments
      .split(";")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    console.log(`Aplicando ${folder} (${statements.length} statements)...`);
    for (const statement of statements) {
      await prisma.$executeRawUnsafe(statement);
    }

    const id = crypto.randomUUID();
    await prisma.$executeRawUnsafe(
      `INSERT INTO "_prisma_migrations" (id, checksum, finished_at, migration_name, started_at, applied_steps_count)
       VALUES (?, ?, CURRENT_TIMESTAMP, ?, CURRENT_TIMESTAMP, ?)`,
      id,
      checksum,
      folder,
      statements.length
    );
    console.log(`Migração aplicada e registrada: ${folder}`);
  }

  console.log("\nBanco pronto.");
}

main()
  .catch((err) => {
    console.error("Erro ao aplicar migração:", err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
