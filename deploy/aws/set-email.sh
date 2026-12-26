#!/usr/bin/env bash
# Turns on email (studio registration codes) with a Gmail account. As root:
#
#   sudo bash /opt/digital-album/deploy/aws/set-email.sh
#
# Asks for the Gmail address and its app password (Google Account > Security >
# 2-Step Verification > App passwords). The password is not shown or logged; it
# is saved only in .env.aws on this server.
set -euo pipefail
KIT=/opt/digital-album/deploy/aws
ENVF=$KIT/.env.aws
[ -f "$ENVF" ] || { echo "Run setup.sh first."; exit 1; }

read -rp "Gmail address [madtechsolutions.in@gmail.com]: " user
user=${user:-madtechsolutions.in@gmail.com}
read -rsp "App password (16 letters, it stays hidden): " pass; echo
pass=${pass//[[:space:]]/}
[[ $user =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+$ ]] || { echo "That is not an email address."; exit 1; }
[[ $pass =~ ^[a-zA-Z]{16}$ ]] || { echo "An app password has 16 letters. Nothing was changed."; exit 1; }

echo "Checking with Gmail..."
if ! SMTP_USER=$user SMTP_PASSWORD=$pass python3 - <<'PY'
import os, smtplib, ssl, sys
from email.message import EmailMessage
u, p = os.environ["SMTP_USER"], os.environ["SMTP_PASSWORD"]
m = EmailMessage()
m["From"], m["To"], m["Subject"] = f"Mad Album <{u}>", u, "Mad Album email is working"
m.set_content("Studios can now register on Mad Album with a code sent from this address.")
try:
    with smtplib.SMTP("smtp.gmail.com", 587, timeout=20) as s:
        s.starttls(context=ssl.create_default_context())
        s.login(u, p)
        s.send_message(m)
except smtplib.SMTPAuthenticationError:
    sys.exit("Gmail refused this address and app password.")
except OSError as e:
    sys.exit(f"Could not reach Gmail ({e.__class__.__name__}).")
PY
then echo "Nothing was changed."; exit 1; fi

umask 077
tmp=$(mktemp "$KIT/.env.aws.XXXXXX")
grep -vE '^(SMTP_USER|SMTP_PASSWORD)=' "$ENVF" > "$tmp"
printf 'SMTP_USER=%s\nSMTP_PASSWORD=%s\n' "$user" "$pass" >> "$tmp"
chown --reference="$ENVF" "$tmp"; chmod --reference="$ENVF" "$tmp"; mv "$tmp" "$ENVF"
cd "$KIT" && docker compose --env-file .env.aws up -d
echo "Done. A test email is in $user, and registration is open."
