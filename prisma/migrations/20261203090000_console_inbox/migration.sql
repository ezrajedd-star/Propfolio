-- AlterEnum
ALTER TYPE "LeadSource" ADD VALUE IF NOT EXISTS 'EMAIL';

-- CreateEnum
CREATE TYPE "MailThreadStatus" AS ENUM ('OPEN', 'DONE', 'SPAM');

-- CreateEnum
CREATE TYPE "MailDirection" AS ENUM ('IN', 'OUT');



-- CreateTable
CREATE TABLE "MailThread" (
    "id" UUID NOT NULL,
    "subject" TEXT NOT NULL,
    "mailbox" TEXT NOT NULL,
    "contactEmail" TEXT NOT NULL,
    "contactName" TEXT,
    "status" "MailThreadStatus" NOT NULL DEFAULT 'OPEN',
    "unread" BOOLEAN NOT NULL DEFAULT true,
    "leadId" UUID,
    "accountId" UUID,
    "lastMessageAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MailThread_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MailMessage" (
    "id" UUID NOT NULL,
    "threadId" UUID NOT NULL,
    "direction" "MailDirection" NOT NULL,
    "messageId" TEXT,
    "inReplyTo" TEXT,
    "fromEmail" TEXT NOT NULL,
    "fromName" TEXT,
    "toEmails" TEXT[],
    "ccEmails" TEXT[],
    "subject" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "spamScore" DECIMAL(6,2),
    "externalId" TEXT,
    "sentById" UUID,
    "sentByName" TEXT,
    "sentAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "MailMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MailAttachment" (
    "id" UUID NOT NULL,
    "messageId" UUID NOT NULL,
    "fileName" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "storageKey" TEXT,
    "notKept" TEXT,

    CONSTRAINT "MailAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MailThread_status_lastMessageAt_idx" ON "MailThread"("status", "lastMessageAt");

-- CreateIndex
CREATE INDEX "MailThread_contactEmail_idx" ON "MailThread"("contactEmail");

-- CreateIndex
CREATE INDEX "MailThread_leadId_idx" ON "MailThread"("leadId");

-- CreateIndex
CREATE UNIQUE INDEX "MailMessage_messageId_key" ON "MailMessage"("messageId");

-- CreateIndex
CREATE UNIQUE INDEX "MailMessage_externalId_key" ON "MailMessage"("externalId");

-- CreateIndex
CREATE INDEX "MailMessage_threadId_sentAt_idx" ON "MailMessage"("threadId", "sentAt");

-- AddForeignKey
ALTER TABLE "MailMessage" ADD CONSTRAINT "MailMessage_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "MailThread"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MailAttachment" ADD CONSTRAINT "MailAttachment_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "MailMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- System-only: staff reach these through the console, never customers.
ALTER TABLE "MailThread" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "MailThread" FROM propfolio_tenant;
ALTER TABLE "MailMessage" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "MailMessage" FROM propfolio_tenant;
ALTER TABLE "MailAttachment" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "MailAttachment" FROM propfolio_tenant;
