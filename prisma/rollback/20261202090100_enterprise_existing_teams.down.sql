-- Undo 20261202090100_enterprise_existing_teams: covered by 20261202090000_enterprise_plan's
-- rollback, which moves every Enterprise account back to Premium.
DELETE FROM "_prisma_migrations" WHERE migration_name = '20261202090100_enterprise_existing_teams';
