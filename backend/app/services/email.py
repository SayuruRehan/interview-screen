import logging
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

from app.config import settings

logger = logging.getLogger(__name__)

_INVITE_BODY = """\
Hi {name},

You have been invited to complete a screening interview for the following position:

    {role}

Click the link below to begin your interview:

    {url}

This link is valid for 7 days. No account or password is required — the link is your access.

Good luck!
"""

_INVITE_HTML = """\
<!DOCTYPE html>
<html>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #0f172a; max-width: 560px; margin: 40px auto; padding: 0 20px;">
  <div style="border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
    <div style="background: #0f172a; padding: 24px 32px;">
      <p style="color: #94a3b8; font-size: 11px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; margin: 0 0 4px;">Interview Screen</p>
      <p style="color: #f8fafc; font-size: 18px; font-weight: 700; margin: 0;">You've been invited to interview</p>
    </div>
    <div style="padding: 32px;">
      <p style="font-size: 15px; color: #334155; margin: 0 0 8px;">Hi <strong>{name}</strong>,</p>
      <p style="font-size: 15px; color: #334155; margin: 0 0 24px;">
        You have been invited to complete a screening interview for the following position:
      </p>
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px 20px; margin-bottom: 28px;">
        <p style="font-size: 13px; color: #64748b; margin: 0 0 4px; text-transform: uppercase; letter-spacing: 0.08em; font-weight: 600;">Role</p>
        <p style="font-size: 16px; font-weight: 700; color: #0f172a; margin: 0;">{role}</p>
      </div>
      <a href="{url}" style="display: inline-block; background: #14b8a6; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-weight: 700; font-size: 14px; letter-spacing: 0.02em;">
        Begin Interview →
      </a>
      <p style="font-size: 12px; color: #94a3b8; margin: 24px 0 0;">
        This link is valid for <strong>7 days</strong>. No account or password is required.
      </p>
      <p style="font-size: 12px; color: #cbd5e1; margin: 8px 0 0;">
        Or copy this URL: {url}
      </p>
    </div>
  </div>
</body>
</html>
"""


def send_invite_email(to_email: str, to_name: str, interview_title: str, invite_url: str) -> None:
    if not settings.MAIL_FROM or not settings.MAIL_USERNAME or not settings.MAIL_PASSWORD:
        logger.warning("Email not configured — skipping invite email send. Set MAIL_* env vars.")
        return

    msg = MIMEMultipart("alternative")
    msg["Subject"] = f"Interview invitation: {interview_title}"
    msg["From"] = settings.MAIL_FROM
    msg["To"] = to_email

    plain = _INVITE_BODY.format(name=to_name, role=interview_title, url=invite_url)
    html = _INVITE_HTML.format(name=to_name, role=interview_title, url=invite_url)

    msg.attach(MIMEText(plain, "plain"))
    msg.attach(MIMEText(html, "html"))

    try:
        with smtplib.SMTP(settings.MAIL_SERVER, settings.MAIL_PORT, timeout=10) as smtp:
            smtp.ehlo()
            smtp.starttls()
            smtp.login(settings.MAIL_USERNAME, settings.MAIL_PASSWORD)
            smtp.sendmail(settings.MAIL_FROM, to_email, msg.as_string())
        logger.info("Invite email sent to %s", to_email)
    except Exception:
        logger.exception("Failed to send invite email to %s", to_email)
