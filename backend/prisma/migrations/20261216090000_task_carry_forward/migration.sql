-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "plannedDate" DATE;

-- Existing tasks were planned for the day they are on.
UPDATE "Task" SET "plannedDate" = "dueDate" WHERE "plannedDate" IS NULL;
