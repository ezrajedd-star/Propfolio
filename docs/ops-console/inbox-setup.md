# Set up the console inbox

After this, every email to any **@propfolioph.com** address (hello@, support@, ezra@, anything)
appears in the console under **Inbox**. You read it, reply, and write new emails there. Replies
go from the address they wrote to. Emails from leads show on the lead's timeline. You also get
a copy of each incoming email in your Gmail, as a backup.

About 20 minutes. Until step 3, nothing changes: email keeps forwarding to your Gmail.

## 1. Update the server (10 minutes)

In the DigitalOcean console:

```bash
sudo bash /opt/propfolio/deploy/update.sh
```

## 2. Tell Brevo to pass email to Propfolio (2 minutes)

Needs the Brevo API key on the server (`docs/ops-console/pipeline-setup.md`, step 2). Check:

```bash
sudo grep -c '^BREVO_API_KEY=' /opt/propfolio/deploy/.env
```

`1` means it's there. Then:

```bash
sudo bash /opt/propfolio/deploy/inbox-setup.sh
```

It should say **✔ Brevo will now send email for propfolioph.com to the console inbox**. If it
says ✘, send the developer the message it shows (it contains no keys).

## 3. Point your domain's email at Brevo (5 minutes, then up to an hour)

This is the switch: from now on email to @propfolioph.com goes to the console instead of being
forwarded.

1. Get **Brevo's inbound MX records** (two server names with priorities). They're in Brevo's
   guide "Parse inbound email" (developers.brevo.com → Inbound parsing → MX records). If you
   can't find them, ask Brevo's chat support: "What MX records do I use for inbound parsing?"
2. In Namecheap: **Domain List → propfolioph.com → Manage → Advanced DNS → Mail Settings**,
   choose **Custom MX**.
3. Add each MX record Brevo gave you: **Host** `@`, **Value** the server name, **Priority** as
   given. Save.
4. Your Email Forwarding (hello and Catch-All) stops; that's expected.

## 4. Test it

1. From another email account (not your own Gmail), send an email to hello@propfolioph.com.
2. Within a few minutes: it's in the console → **Inbox**, and a copy "[Inbox] …" arrives in
   your Gmail.
3. Open it, write a reply, **Send reply**. Check the other account receives it from
   hello@propfolioph.com.

**If nothing arrives after an hour:** go back to Namecheap → Mail Settings → **Email Forwarding**
(your forwarders come back), and tell the developer. Nothing is lost on Brevo's side: its inbound
logs keep the emails for a while.

## Day to day

- **To do / Done / Spam**: mark a conversation done when it's answered; a reply from them brings
  it back to To do. Brevo's spam score sends obvious spam to Spam (still kept, check it now and
  then).
- **Add to the pipeline**: one click on a conversation from someone new.
- **Write an email**: **Inbox → New email**, or **Write an email** on a lead's page. Choose
  hello@ or support@ (add more addresses in `src/config/ops.ts`, `INBOX.sendAs`).
- **Attachments**: PDF, JPG, PNG and Word files are kept (20 MB each); others show their name
  and why they weren't kept.
- **Privacy**: conversations are deleted 24 months after the last email. Read-only staff can
  read; only Owners and Support can reply. Every opened conversation is in the staff log.
