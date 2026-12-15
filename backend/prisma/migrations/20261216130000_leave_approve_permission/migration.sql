-- New permission: leaves.approve (receive leave request emails, approve or reject leave).
-- Leave requests go to HR, Managers and the Owner only. The Owner role (isSystem) always has
-- every permission; existing HR and Manager roles get it here (new organizations get it from
-- DEFAULT_ROLES).
UPDATE "Role"
SET "permissions" = array_append("permissions", 'leaves.approve')
WHERE NOT "isSystem"
  AND "name" IN ('HR', 'Manager')
  AND NOT ('leaves.approve' = ANY("permissions"));
