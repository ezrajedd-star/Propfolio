-- Undo 20261203090000_console_inbox (deletes the inbox's emails).
DROP TABLE IF EXISTS "MailAttachment";
DROP TABLE IF EXISTS "MailMessage";
DROP TABLE IF EXISTS "MailThread";
DROP TYPE IF EXISTS "MailDirection";
DROP TYPE IF EXISTS "MailThreadStatus";
DELETE FROM "_prisma_migrations" WHERE migration_name = '20261203090000_console_inbox';
