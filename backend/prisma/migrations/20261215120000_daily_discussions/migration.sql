-- CreateTable
CREATE TABLE "DiscussionDay" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "scribeId" TEXT,
    "summarySentAt" TIMESTAMP(3),
    "summaryRecipients" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DiscussionDay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DiscussionPoint" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "dayId" TEXT NOT NULL,
    "authorId" TEXT,
    "content" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DiscussionPoint_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DiscussionDay_scribeId_idx" ON "DiscussionDay"("scribeId");

-- CreateIndex
CREATE UNIQUE INDEX "DiscussionDay_organizationId_date_key" ON "DiscussionDay"("organizationId", "date");

-- CreateIndex
CREATE INDEX "DiscussionPoint_dayId_position_idx" ON "DiscussionPoint"("dayId", "position");

-- CreateIndex
CREATE INDEX "DiscussionPoint_organizationId_idx" ON "DiscussionPoint"("organizationId");

-- CreateIndex
CREATE INDEX "DiscussionPoint_authorId_idx" ON "DiscussionPoint"("authorId");

-- AddForeignKey
ALTER TABLE "DiscussionDay" ADD CONSTRAINT "DiscussionDay_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiscussionDay" ADD CONSTRAINT "DiscussionDay_scribeId_fkey" FOREIGN KEY ("scribeId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiscussionPoint" ADD CONSTRAINT "DiscussionPoint_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiscussionPoint" ADD CONSTRAINT "DiscussionPoint_dayId_fkey" FOREIGN KEY ("dayId") REFERENCES "DiscussionDay"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiscussionPoint" ADD CONSTRAINT "DiscussionPoint_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Grant the new permissions to roles that already exist (new organizations get them from
-- DEFAULT_ROLES). The Owner role (isSystem) always has every permission, so it is skipped.
-- Everyone can read the day's points: the summary is emailed to the whole team anyway.
UPDATE "Role"
SET "permissions" = array_append("permissions", 'discussions.view')
WHERE NOT "isSystem" AND NOT ('discussions.view' = ANY("permissions"));

-- Choosing the note-taker and sending summaries: roles that manage tasks and can see the
-- member list (the default Admin, HR and Manager roles, not Employee).
UPDATE "Role"
SET "permissions" = array_append("permissions", 'discussions.manage')
WHERE NOT "isSystem"
  AND 'tasks.manage' = ANY("permissions")
  AND 'members.view' = ANY("permissions")
  AND NOT ('discussions.manage' = ANY("permissions"));
