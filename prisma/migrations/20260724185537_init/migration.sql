-- CreateTable
CREATE TABLE "Employee" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "matricula" TEXT NOT NULL,
    "cpf" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "fullNameNormalized" TEXT NOT NULL,
    "cargo" TEXT,
    "liderancaNome" TEXT,
    "status" TEXT,
    "turno" TEXT,
    "passwordHash" TEXT NOT NULL,
    "failedLoginCount" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" DATETIME,
    "lastLoginAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Forklift" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "code" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "ConsumptionReading" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "forkliftId" INTEGER NOT NULL,
    "employeeId" INTEGER,
    "rawOperatorName" TEXT NOT NULL,
    "recordedAt" DATETIME NOT NULL,
    "turno" TEXT NOT NULL,
    "horimetro" REAL NOT NULL,
    "kwh" REAL NOT NULL,
    "sourceRowId" INTEGER NOT NULL,
    "importedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ConsumptionReading_forkliftId_fkey" FOREIGN KEY ("forkliftId") REFERENCES "Forklift" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ConsumptionReading_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ImportRun" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" DATETIME,
    "employeesUpserted" INTEGER NOT NULL DEFAULT 0,
    "newPasswordsAssigned" INTEGER NOT NULL DEFAULT 0,
    "unmatchedRowsJson" TEXT
);

-- CreateIndex
CREATE UNIQUE INDEX "Employee_matricula_key" ON "Employee"("matricula");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_cpf_key" ON "Employee"("cpf");

-- CreateIndex
CREATE INDEX "Employee_fullNameNormalized_idx" ON "Employee"("fullNameNormalized");

-- CreateIndex
CREATE UNIQUE INDEX "Forklift_code_key" ON "Forklift"("code");

-- CreateIndex
CREATE UNIQUE INDEX "ConsumptionReading_sourceRowId_key" ON "ConsumptionReading"("sourceRowId");

-- CreateIndex
CREATE INDEX "ConsumptionReading_employeeId_idx" ON "ConsumptionReading"("employeeId");

-- CreateIndex
CREATE INDEX "ConsumptionReading_forkliftId_recordedAt_idx" ON "ConsumptionReading"("forkliftId", "recordedAt");
