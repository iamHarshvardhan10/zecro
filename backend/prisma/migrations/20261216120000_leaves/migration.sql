-- CreateEnum
CREATE TYPE "LeaveDuration" AS ENUM ('full_day', 'half_day');

-- CreateEnum
CREATE TYPE "HalfDayPeriod" AS ENUM ('first_half', 'second_half');

-- AlterEnum
ALTER TYPE "LeaveStatus" ADD VALUE 'cancelled';

-- DropForeignKey
ALTER TABLE "LeaveRequest" DROP CONSTRAINT "LeaveRequest_employeeId_fkey";

-- DropIndex
DROP INDEX "LeaveRequest_employeeId_idx";

-- AlterTable
ALTER TABLE "LeaveRequest" DROP COLUMN "employeeId",
ADD COLUMN     "duration" "LeaveDuration" NOT NULL DEFAULT 'full_day',
ADD COLUMN     "halfDayPeriod" "HalfDayPeriod",
ADD COLUMN     "reason" TEXT NOT NULL,
ADD COLUMN     "reviewNote" TEXT,
ADD COLUMN     "reviewedAt" TIMESTAMP(3),
ADD COLUMN     "reviewedById" TEXT,
ADD COLUMN     "userId" TEXT NOT NULL,
ALTER COLUMN "days" SET DATA TYPE DECIMAL(4,1);

-- CreateTable
CREATE TABLE "LeaveAllowance" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "totalDays" DECIMAL(5,1) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeaveAllowance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LeaveAllowance_organizationId_year_idx" ON "LeaveAllowance"("organizationId", "year");

-- CreateIndex
CREATE UNIQUE INDEX "LeaveAllowance_userId_year_key" ON "LeaveAllowance"("userId", "year");

-- CreateIndex
CREATE INDEX "LeaveRequest_userId_from_idx" ON "LeaveRequest"("userId", "from");

-- CreateIndex
CREATE INDEX "LeaveRequest_reviewedById_idx" ON "LeaveRequest"("reviewedById");

-- AddForeignKey
ALTER TABLE "LeaveRequest" ADD CONSTRAINT "LeaveRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeaveRequest" ADD CONSTRAINT "LeaveRequest_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeaveAllowance" ADD CONSTRAINT "LeaveAllowance_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeaveAllowance" ADD CONSTRAINT "LeaveAllowance_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
