-- Premium is now one person; teams are Enterprise. Accounts put on Premium by hand (no trial,
-- no paid period: the first customers and comps) that already have more than one active person
-- move to Enterprise, so nobody on their team loses access. Separate from the migration that adds
-- the value, because Postgres can't use a new enum value in the transaction that adds it.
UPDATE "Account" a SET "plan" = 'ENTERPRISE'
WHERE a."plan" = 'PREMIUM'
  AND a."trialEndsAt" IS NULL
  AND a."paidUntil" IS NULL
  AND (SELECT count(*) FROM "Membership" m WHERE m."accountId" = a."id" AND m."isActive") > 1;
