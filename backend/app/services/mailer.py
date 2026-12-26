"""
Email through MadTech's Gmail account (smtplib; no extra packages).

SMTP_USER is the Gmail address and SMTP_PASSWORD a Google "app password", not
the account's own password. deploy/aws/set-email.sh saves both on the server.
Without them mail_ready() is False and registration stays closed.
"""

import asyncio
import logging
import os
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formataddr
from html import escape

logger = logging.getLogger(__name__)


def _account() -> tuple[str, str]:
    return os.environ.get("SMTP_USER", "").strip(), os.environ.get("SMTP_PASSWORD", "").replace(" ", "")


def mail_ready() -> bool:
    return all(_account())


def _send(msg: EmailMessage) -> None:
    user, password = _account()
    host = os.environ.get("SMTP_HOST", "smtp.gmail.com")
    port = int(os.environ.get("SMTP_PORT", "587"))
    with smtplib.SMTP(host, port, timeout=20) as smtp:
        smtp.starttls(context=ssl.create_default_context())
        smtp.login(user, password)
        smtp.send_message(msg)


async def send_mail(to: str, subject: str, text: str, html: str | None = None) -> bool:
    """True when Gmail accepted the message. Never raises."""
    if not mail_ready():
        return False
    msg = EmailMessage()
    msg["From"] = formataddr(("Mad Album", _account()[0]))
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(text)
    if html:
        msg.add_alternative(html, subtype="html")
    try:
        await asyncio.to_thread(_send, msg)
        return True
    except (OSError, smtplib.SMTPException) as e:
        # The class only: SMTP errors can quote the address or the login
        logger.error(f"Email not sent: {e.__class__.__name__} {getattr(e, 'smtp_code', '')}")
        return False


def _page(body: str) -> str:
    return (
        '<div style="background:#eef3fc;padding:32px 16px;font-family:Arial,sans-serif;color:#0b1a33">'
        '<div style="max-width:440px;margin:0 auto;background:#fff;border-radius:16px;padding:32px">'
        '<p style="margin:0 0 24px;font-size:20px;font-weight:bold">MAD <span style="font-size:14px">ALBUM</span></p>'
        f'{body}'
        '<p style="margin:28px 0 0;font-size:12px;color:#5b6880">MadTech Solutions, Hyderabad<br>'
        'madalbum.madtechsolutions.tech</p></div></div>'
    )


async def send_signup_code(to: str, studio_name: str, code: str, minutes: int) -> bool:
    return await send_mail(
        to, f"{code} is your Mad Album code",
        f"Your Mad Album code is {code}\n\nEnter it to finish registering {studio_name}. It works for {minutes} minutes.\n\n"
        "If you did not ask for this, ignore this email. No account will be made.\n\nMadTech Solutions",
        _page(f'<p style="margin:0 0 8px;font-size:15px">Enter this code to finish registering <b>{escape(studio_name)}</b>:</p>'
              f'<p style="margin:16px 0;font-size:34px;font-weight:bold;letter-spacing:8px">{code}</p>'
              f'<p style="margin:0;font-size:14px;color:#5b6880">It works for {minutes} minutes. If you did not ask for this, '
              'ignore this email. No account will be made.</p>'),
    )


async def send_already_registered(to: str, base_url: str) -> bool:
    return await send_mail(
        to, "You already have a Mad Album account",
        f"Someone tried to register this email on Mad Album, but it already has an account.\n\nSign in: {base_url}/login\n\n"
        "If you forgot the password, reply to this email. If this was not you, ignore it.\n\nMadTech Solutions",
        _page('<p style="margin:0 0 12px;font-size:15px">This email already has a Mad Album account, so you can simply sign in.</p>'
              f'<p style="margin:0 0 12px"><a href="{escape(base_url)}/login" style="color:#1f4fe0;font-weight:bold">Sign in</a></p>'
              '<p style="margin:0;font-size:14px;color:#5b6880">Forgot the password? Reply to this email. '
              'If this was not you, ignore it.</p>'),
    )


async def tell_owner_new_studio(studio_name: str, slug: str, name: str, email: str) -> bool:
    to = os.environ.get("PLATFORM_OWNER_EMAIL", "") or _account()[0]
    return await send_mail(
        to, f"New studio registered: {studio_name}".replace("\n", " ").replace("\r", " "),
        f"{studio_name} just registered on Mad Album.\n\nName: {name or '-'}\nEmail: {email}\nLink name: {slug}\n\n"
        "They are on the free trial. When they buy a plan, change their storage in the owner panel (/platform).",
    )
