"""Optional SMTP email delivery service for password recovery."""

from __future__ import annotations

import smtplib
from email.message import EmailMessage

from flask import current_app


def is_smtp_configured() -> bool:
    return bool(
        current_app.config.get("MAIL_SERVER")
        and current_app.config.get("MAIL_FROM")
    )


def send_password_reset_email(recipient_email: str, reset_url: str) -> bool:
    """Send password reset link over SMTP if configured.

    Returns True if delivered, False if SMTP is not configured or fails.
    Never logs passwords or reset tokens.
    """
    if not is_smtp_configured():
        return False

    msg = EmailMessage()
    msg["Subject"] = "InfraGuard — Password Reset Request"
    msg["From"] = current_app.config["MAIL_FROM"]
    msg["To"] = recipient_email
    msg.set_content(
        "You requested a password reset for your InfraGuard account.\n\n"
        f"Open the single-use link below to choose a new password:\n{reset_url}\n\n"
        "This link expires shortly. If you did not request a reset, you can ignore this message.\n"
    )

    try:
        with smtplib.SMTP(
            current_app.config["MAIL_SERVER"],
            int(current_app.config["MAIL_PORT"]),
            timeout=10,
        ) as smtp:
            if current_app.config.get("MAIL_USE_TLS", True):
                smtp.starttls()
            username = current_app.config.get("MAIL_USERNAME")
            password = current_app.config.get("MAIL_PASSWORD")
            if username and password:
                smtp.login(username, password)
            smtp.send_message(msg)
        return True
    except Exception:
        return False
