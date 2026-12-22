-- CRM: clients with contacts, deals (Lead) with won/lost details, activities & follow-ups, and projects
-- linked to clients (and to the deal they came from) instead of a typed client name.

-- CreateEnum
CREATE TYPE "CrmActivityType" AS ENUM ('call', 'meeting', 'email', 'note', 'task');

-- AlterTable
ALTER TABLE "Client" DROP COLUMN "company",
DROP COLUMN "lifetimeValue",
ADD COLUMN     "billingAddress" TEXT,
ADD COLUMN     "city" TEXT,
ADD COLUMN     "country" TEXT,
ADD COLUMN     "gstin" TEXT,
ADD COLUMN     "legalName" TEXT,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "source" TEXT,
ADD COLUMN     "state" TEXT,
ADD COLUMN     "website" TEXT,
ALTER COLUMN "email" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "closedAt" TIMESTAMP(3),
ADD COLUMN     "contactEmail" TEXT,
ADD COLUMN     "contactPhone" TEXT,
ADD COLUMN     "lostReason" TEXT,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "source" TEXT,
ALTER COLUMN "company" DROP NOT NULL,
ALTER COLUMN "contact" DROP NOT NULL,
ALTER COLUMN "probability" SET DEFAULT 10;

-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "dealId" TEXT;

-- CreateTable
CREATE TABLE "ClientContact" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "designation" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClientContact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CrmActivity" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "type" "CrmActivityType" NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT,
    "clientId" TEXT,
    "dealId" TEXT,
    "dueAt" TIMESTAMP(3),
    "doneAt" TIMESTAMP(3),
    "assigneeId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CrmActivity_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ClientContact_clientId_idx" ON "ClientContact"("clientId");

-- CreateIndex
CREATE INDEX "CrmActivity_organizationId_dueAt_idx" ON "CrmActivity"("organizationId", "dueAt");

-- CreateIndex
CREATE INDEX "CrmActivity_clientId_idx" ON "CrmActivity"("clientId");

-- CreateIndex
CREATE INDEX "CrmActivity_dealId_idx" ON "CrmActivity"("dealId");

-- CreateIndex
CREATE INDEX "CrmActivity_assigneeId_doneAt_idx" ON "CrmActivity"("assigneeId", "doneAt");

-- CreateIndex
CREATE INDEX "CrmActivity_createdById_idx" ON "CrmActivity"("createdById");

-- CreateIndex
CREATE INDEX "Client_organizationId_name_idx" ON "Client"("organizationId", "name");

-- CreateIndex
CREATE INDEX "Lead_clientId_idx" ON "Lead"("clientId");

-- CreateIndex
CREATE INDEX "Project_dealId_idx" ON "Project"("dealId");

-- AddForeignKey
ALTER TABLE "ClientContact" ADD CONSTRAINT "ClientContact_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrmActivity" ADD CONSTRAINT "CrmActivity_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrmActivity" ADD CONSTRAINT "CrmActivity_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrmActivity" ADD CONSTRAINT "CrmActivity_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrmActivity" ADD CONSTRAINT "CrmActivity_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrmActivity" ADD CONSTRAINT "CrmActivity_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Projects had the client typed as text. Make one client per distinct name (per organization, ignoring
-- case and surrounding spaces) and link the projects to it, then drop the text column.
INSERT INTO "Client" ("id", "organizationId", "name", "status", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, p."organizationId", MIN(btrim(p."clientName")), 'active', now(), now()
FROM "Project" p
WHERE p."clientId" IS NULL AND p."clientName" IS NOT NULL AND btrim(p."clientName") <> ''
  AND NOT EXISTS (
    SELECT 1 FROM "Client" c WHERE c."organizationId" = p."organizationId" AND lower(c."name") = lower(btrim(p."clientName"))
  )
GROUP BY p."organizationId", lower(btrim(p."clientName"));

UPDATE "Project" p
SET "clientId" = c."id"
FROM "Client" c
WHERE p."clientId" IS NULL AND p."clientName" IS NOT NULL
  AND c."organizationId" = p."organizationId" AND lower(c."name") = lower(btrim(p."clientName"));

ALTER TABLE "Project" DROP COLUMN "clientName";

-- New permission crm.all (see and manage every client and deal; without it, only the ones you own).
-- Existing roles that could manage CRM keep seeing everything.
UPDATE "Role"
SET "permissions" = "permissions" || ARRAY['crm.all']
WHERE NOT "isSystem" AND 'crm.manage' = ANY("permissions") AND NOT ('crm.all' = ANY("permissions"));
