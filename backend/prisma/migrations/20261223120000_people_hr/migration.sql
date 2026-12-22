-- People (HR): employment records, HR settings, joining/leaving checklists, employee files and letters.
-- Replaces the unused demo Employee table (it had no rows).

-- CreateEnum
CREATE TYPE "EmploymentType" AS ENUM ('full_time', 'part_time', 'intern', 'contract', 'consultant');

-- CreateEnum
CREATE TYPE "EmploymentStatus" AS ENUM ('probation', 'confirmed', 'notice_period', 'exited');

-- CreateEnum
CREATE TYPE "ExitType" AS ENUM ('resigned', 'terminated', 'contract_ended', 'retired', 'absconded', 'other');

-- CreateEnum
CREATE TYPE "HrChecklistKind" AS ENUM ('onboarding', 'offboarding');

-- DropForeignKey
ALTER TABLE "Employee" DROP CONSTRAINT "Employee_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "Employee" DROP CONSTRAINT "Employee_userId_fkey";

-- DropTable
DROP TABLE "Employee";

-- DropEnum
DROP TYPE "EmployeeStatus";

-- CreateTable
CREATE TABLE "EmploymentRecord" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "employmentType" "EmploymentType" NOT NULL DEFAULT 'full_time',
    "status" "EmploymentStatus" NOT NULL DEFAULT 'probation',
    "probationEndDate" DATE,
    "confirmationDate" DATE,
    "noticePeriodDays" INTEGER,
    "resignationDate" DATE,
    "lastWorkingDay" DATE,
    "exitType" "ExitType",
    "exitReason" TEXT,
    "rehireEligible" BOOLEAN,
    "personalEmail" TEXT,
    "bloodGroup" TEXT,
    "currentAddress" TEXT,
    "permanentAddress" TEXT,
    "aadhaarLast4" TEXT,
    "uan" TEXT,
    "esicNumber" TEXT,
    "ifscCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmploymentRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrSettings" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "probationMonths" INTEGER NOT NULL DEFAULT 6,
    "noticePeriodDays" INTEGER NOT NULL DEFAULT 30,
    "onboardingTasks" JSONB NOT NULL,
    "offboardingTasks" JSONB NOT NULL,
    "letterTemplates" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HrSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrChecklist" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "HrChecklistKind" NOT NULL,
    "anchorDate" DATE NOT NULL,
    "completedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HrChecklist_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrChecklistTask" (
    "id" TEXT NOT NULL,
    "checklistId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "owner" TEXT NOT NULL,
    "assigneeId" TEXT,
    "dueDate" DATE,
    "doneAt" TIMESTAMP(3),
    "doneById" TEXT,
    "note" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "HrChecklistTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeFile" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "note" TEXT,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeLetter" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeLetter_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EmploymentRecord_userId_key" ON "EmploymentRecord"("userId");

-- CreateIndex
CREATE INDEX "EmploymentRecord_organizationId_status_idx" ON "EmploymentRecord"("organizationId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "HrSettings_organizationId_key" ON "HrSettings"("organizationId");

-- CreateIndex
CREATE INDEX "HrChecklist_organizationId_kind_completedAt_idx" ON "HrChecklist"("organizationId", "kind", "completedAt");

-- CreateIndex
CREATE INDEX "HrChecklist_userId_idx" ON "HrChecklist"("userId");

-- CreateIndex
CREATE INDEX "HrChecklist_createdById_idx" ON "HrChecklist"("createdById");

-- CreateIndex
CREATE INDEX "HrChecklistTask_checklistId_idx" ON "HrChecklistTask"("checklistId");

-- CreateIndex
CREATE INDEX "HrChecklistTask_assigneeId_idx" ON "HrChecklistTask"("assigneeId");

-- CreateIndex
CREATE INDEX "HrChecklistTask_doneById_idx" ON "HrChecklistTask"("doneById");

-- CreateIndex
CREATE INDEX "EmployeeFile_organizationId_userId_idx" ON "EmployeeFile"("organizationId", "userId");

-- CreateIndex
CREATE INDEX "EmployeeFile_userId_idx" ON "EmployeeFile"("userId");

-- CreateIndex
CREATE INDEX "EmployeeFile_uploadedById_idx" ON "EmployeeFile"("uploadedById");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeLetter_documentId_key" ON "EmployeeLetter"("documentId");

-- CreateIndex
CREATE INDEX "EmployeeLetter_organizationId_userId_idx" ON "EmployeeLetter"("organizationId", "userId");

-- CreateIndex
CREATE INDEX "EmployeeLetter_userId_idx" ON "EmployeeLetter"("userId");

-- CreateIndex
CREATE INDEX "EmployeeLetter_createdById_idx" ON "EmployeeLetter"("createdById");

-- AddForeignKey
ALTER TABLE "EmploymentRecord" ADD CONSTRAINT "EmploymentRecord_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmploymentRecord" ADD CONSTRAINT "EmploymentRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrSettings" ADD CONSTRAINT "HrSettings_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrChecklist" ADD CONSTRAINT "HrChecklist_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrChecklist" ADD CONSTRAINT "HrChecklist_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrChecklist" ADD CONSTRAINT "HrChecklist_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrChecklistTask" ADD CONSTRAINT "HrChecklistTask_checklistId_fkey" FOREIGN KEY ("checklistId") REFERENCES "HrChecklist"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrChecklistTask" ADD CONSTRAINT "HrChecklistTask_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrChecklistTask" ADD CONSTRAINT "HrChecklistTask_doneById_fkey" FOREIGN KEY ("doneById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeFile" ADD CONSTRAINT "EmployeeFile_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeFile" ADD CONSTRAINT "EmployeeFile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeFile" ADD CONSTRAINT "EmployeeFile_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeLetter" ADD CONSTRAINT "EmployeeLetter_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeLetter" ADD CONSTRAINT "EmployeeLetter_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeLetter" ADD CONSTRAINT "EmployeeLetter_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeLetter" ADD CONSTRAINT "EmployeeLetter_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
