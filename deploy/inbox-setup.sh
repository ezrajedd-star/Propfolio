#!/usr/bin/env bash
# Propfolio — connect Brevo's inbound email to the console inbox (run once, as root).
#   sudo bash deploy/inbox-setup.sh               for the whole domain (propfolioph.com)
#   sudo bash deploy/inbox-setup.sh test.propfolioph.com   a test subdomain first
# It asks Brevo (with the BREVO_API_KEY on this server) to send every email it receives for the
# domain to Propfolio's secret webhook link. Nothing is printed that contains a key or token.
set -euo pipefail
DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
[[ $EUID -eq 0 ]] || { echo "Please run with sudo."; exit 1; }
get() { grep -E "^$1=" "$DEPLOY_DIR/.env" | tail -1 | cut -d= -f2- | sed -e "s/^['\"]//" -e "s/['\"]$//"; }
APP_URL=$(get APP_URL)
KEY=$(get BREVO_API_KEY)
TOKEN=$(get INBOUND_WEBHOOK_TOKEN)
DOMAIN="${1:-$(get SITE_ADDRESS)}"
[[ -n "$KEY" ]] || { echo "No BREVO_API_KEY yet: follow docs/ops-console/pipeline-setup.md step 2 first."; exit 1; }
[[ -n "$TOKEN" ]] || { echo "No INBOUND_WEBHOOK_TOKEN yet: run sudo bash $DEPLOY_DIR/update.sh first."; exit 1; }
[[ "$DOMAIN" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || { echo "That doesn't look like a domain: $DOMAIN"; exit 1; }

BODY=$(printf '{"type":"inbound","events":["inboundEmailProcessed"],"url":"%s/api/v1/inbound/brevo?token=%s","domain":"%s","description":"Propfolio console inbox"}' "$APP_URL" "$TOKEN" "$DOMAIN")
STATUS=$(curl -sS -o /tmp/brevo-inbound.json -w '%{http_code}' -X POST https://api.brevo.com/v3/webhooks \
  -H "api-key: $KEY" -H "content-type: application/json" -H "accept: application/json" --data "$BODY")
if [[ "$STATUS" == 2* ]]; then
  echo "✔ Brevo will now send email for $DOMAIN to the console inbox."
  echo "  Next: the MX records (docs/ops-console/inbox-setup.md, step 3)."
else
  echo "✘ Brevo said no (HTTP $STATUS):"
  sed -e 's/api-key[^,}]*//g' /tmp/brevo-inbound.json | head -c 500; echo
  echo "Send this message to the developer (it contains no keys)."
fi
rm -f /tmp/brevo-inbound.json
