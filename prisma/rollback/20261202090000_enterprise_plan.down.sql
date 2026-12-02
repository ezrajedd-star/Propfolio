-- Undo 20261202090000_enterprise_plan. Postgres can't drop an enum value, and the unused value is
-- harmless to the previous version, so only move any Enterprise accounts back to Premium.
UPDATE "Account" SET "plan" = 'PREMIUM' WHERE "plan" = 'ENTERPRISE';
DELETE FROM "_prisma_migrations" WHERE migration_name = '20261202090000_enterprise_plan';
