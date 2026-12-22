-- CreateEnum
CREATE TYPE "PayslipStatus" AS ENUM ('draft', 'sent');

-- CreateTable
CREATE TABLE "PayrollSettings" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "components" JSONB NOT NULL,
    "paidLeaveTypes" "LeaveType"[] DEFAULT ARRAY['vacation', 'sick', 'parental']::"LeaveType"[],
    "countAbsences" BOOLEAN NOT NULL DEFAULT true,
    "halfDayHours" DECIMAL(4,2) NOT NULL DEFAULT 4,
    "weeklyOff" TEXT NOT NULL DEFAULT 'sat_sun',
    "sandwichRule" BOOLEAN NOT NULL DEFAULT false,
    "templateId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PayrollSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeSalary" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "amounts" JSONB NOT NULL DEFAULT '{}',
    "employeeCode" TEXT,
    "pan" TEXT,
    "bankName" TEXT,
    "bankAccount" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeSalary_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payslip" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "documentId" TEXT,
    "status" "PayslipStatus" NOT NULL DEFAULT 'draft',
    "grossEarnings" DECIMAL(14,2) NOT NULL,
    "totalDeductions" DECIMAL(14,2) NOT NULL,
    "netPay" DECIMAL(14,2) NOT NULL,
    "lopDays" DECIMAL(5,1) NOT NULL,
    "lopAmount" DECIMAL(14,2) NOT NULL,
    "breakdown" JSONB NOT NULL,
    "sentAt" TIMESTAMP(3),
    "generatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Payslip_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PayrollSettings_organizationId_key" ON "PayrollSettings"("organizationId");

-- CreateIndex
CREATE INDEX "PayrollSettings_templateId_idx" ON "PayrollSettings"("templateId");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeSalary_userId_key" ON "EmployeeSalary"("userId");

-- CreateIndex
CREATE INDEX "EmployeeSalary_organizationId_idx" ON "EmployeeSalary"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "Payslip_documentId_key" ON "Payslip"("documentId");

-- CreateIndex
CREATE INDEX "Payslip_organizationId_year_month_idx" ON "Payslip"("organizationId", "year", "month");

-- CreateIndex
CREATE INDEX "Payslip_generatedById_idx" ON "Payslip"("generatedById");

-- CreateIndex
CREATE UNIQUE INDEX "Payslip_userId_year_month_key" ON "Payslip"("userId", "year", "month");

-- AddForeignKey
ALTER TABLE "PayrollSettings" ADD CONSTRAINT "PayrollSettings_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollSettings" ADD CONSTRAINT "PayrollSettings_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "DocumentTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeSalary" ADD CONSTRAINT "EmployeeSalary_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeSalary" ADD CONSTRAINT "EmployeeSalary_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payslip" ADD CONSTRAINT "Payslip_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payslip" ADD CONSTRAINT "Payslip_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payslip" ADD CONSTRAINT "Payslip_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payslip" ADD CONSTRAINT "Payslip_generatedById_fkey" FOREIGN KEY ("generatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- New permissions: payroll.view (see everyone's salaries and salary slips) and payroll.manage (salary
-- structures, payroll settings, generating and sending slips). The Owner role (isSystem) always has
-- every permission; existing Admin and HR roles get both here (new organizations get them from
-- DEFAULT_ROLES). Every member can always see their own sent slips.
UPDATE "Role"
SET "permissions" = "permissions" || ARRAY(
  SELECT p FROM unnest(ARRAY['payroll.view', 'payroll.manage']) AS p
  WHERE NOT (p = ANY("Role"."permissions"))
)
WHERE NOT "isSystem"
  AND "name" IN ('Admin', 'HR');
