-- Discussion points: the time they were discussed (several meetings a day: morning, evening, EOD…)
-- and the employee assigned to follow up.
ALTER TABLE "DiscussionPoint" ADD COLUMN "time" VARCHAR(5);
ALTER TABLE "DiscussionPoint" ADD COLUMN "assigneeId" TEXT;

-- DropIndex
DROP INDEX "DiscussionPoint_dayId_position_idx";

-- CreateIndex
CREATE INDEX "DiscussionPoint_dayId_time_position_idx" ON "DiscussionPoint"("dayId", "time", "position");

-- CreateIndex
CREATE INDEX "DiscussionPoint_assigneeId_idx" ON "DiscussionPoint"("assigneeId");

-- AddForeignKey
ALTER TABLE "DiscussionPoint" ADD CONSTRAINT "DiscussionPoint_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
