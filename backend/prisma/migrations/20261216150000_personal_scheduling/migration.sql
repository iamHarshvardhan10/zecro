-- AlterEnum
ALTER TYPE "EventType" ADD VALUE 'work';
ALTER TYPE "EventType" ADD VALUE 'personal';

-- CreateEnum
CREATE TYPE "EventRecurrence" AS ENUM ('none', 'daily', 'weekdays', 'weekly', 'monthly');

-- AlterTable
ALTER TABLE "CalendarEvent" ADD COLUMN     "allDay" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "completedAt" TIMESTAMP(3),
ADD COLUMN     "description" TEXT,
ADD COLUMN     "meetingUrl" TEXT,
ADD COLUMN     "recurrence" "EventRecurrence" NOT NULL DEFAULT 'none',
ADD COLUMN     "recurrenceUntil" TIMESTAMP(3),
ADD COLUMN     "reminders" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
ADD COLUMN     "sendInvite" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "sequence" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "timeZone" TEXT NOT NULL DEFAULT 'UTC';

-- CreateTable
CREATE TABLE "EventReminderLog" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "occurrenceStart" TIMESTAMP(3) NOT NULL,
    "minutesBefore" INTEGER NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventReminderLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EventReminderLog_eventId_occurrenceStart_minutesBefore_key" ON "EventReminderLog"("eventId", "occurrenceStart", "minutesBefore");

-- CreateIndex
CREATE INDEX "CalendarEvent_createdById_startsAt_idx" ON "CalendarEvent"("createdById", "startsAt");

-- AddForeignKey
ALTER TABLE "EventReminderLog" ADD CONSTRAINT "EventReminderLog_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "CalendarEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
