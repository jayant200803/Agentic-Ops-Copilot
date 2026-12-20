"""Send the approved reply to the customer over SMTP (any provider: Gmail, Outlook, Resend, SES...).

Off until SMTP_HOST is set: the reply is then only recorded, and the UI says so. This never
raises: a mail problem must not undo an approval, so the outcome is returned as a status.
"""
import logging
import smtplib
from email.message import EmailMessage

from app.core.config import settings

log = logging.getLogger(__name__)


def send_email(to: str, subject: str, body: str) -> str:
    """Return 'sent', 'not_configured' or 'failed'."""
    if not settings.smtp_host:
        return "not_configured"
    try:
        msg = EmailMessage()                    # rejects newlines in headers, so a ticket subject can't inject headers
        msg["From"] = settings.smtp_from or settings.smtp_user
        msg["To"] = to
        msg["Subject"] = subject
        msg.set_content(body)
        smtp_class = smtplib.SMTP_SSL if settings.smtp_port == 465 else smtplib.SMTP
        with smtp_class(settings.smtp_host, settings.smtp_port, timeout=10) as smtp:
            if smtp_class is smtplib.SMTP:
                smtp.starttls()
            if settings.smtp_user:
                smtp.login(settings.smtp_user, settings.smtp_password)
            smtp.send_message(msg)
        return "sent"
    except Exception:
        log.exception("could not send email to %s", to)
        return "failed"
