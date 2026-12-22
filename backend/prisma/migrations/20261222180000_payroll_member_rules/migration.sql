-- Per-member payroll rules: null means the organization's rule applies.
ALTER TABLE "EmployeeSalary"
  ADD COLUMN "weeklyOff" TEXT,
  ADD COLUMN "countAbsences" BOOLEAN,
  ADD COLUMN "halfDayHours" DECIMAL(4,2),
  ADD COLUMN "sandwichRule" BOOLEAN;
