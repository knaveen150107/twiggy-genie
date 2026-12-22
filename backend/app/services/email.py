"""Transactional email delivery via Brevo REST API (https://api.brevo.com/v3/smtp/email)."""

from __future__ import annotations

import logging

import httpx

from app.config import get_settings

logger = logging.getLogger(__name__)

BREVO_EMAIL_URL = "https://api.brevo.com/v3/smtp/email"
BREVO_SMS_URL = "https://api.brevo.com/v3/transactionalSMS/sms"


async def send_otp_sms(to_phone: str, otp: str, expires_minutes: int = 5) -> bool:
    """Send a 6-digit OTP SMS through Brevo Transactional SMS API. Returns True on success."""
    settings = get_settings()
    if not settings.brevo_api_key:
        logger.warning("Brevo API key missing; skipping real SMS send.")
        return False

    recipient = to_phone.lstrip("+")
    sender = (settings.brevo_sms_sender or "Twiggy")[:11]
    payload = {
        "sender": sender,
        "recipient": recipient,
        "content": f"Your Twiggy login OTP is {otp}. It expires in {expires_minutes} minutes.",
        "type": "transactional",
    }

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            res = await client.post(
                BREVO_SMS_URL,
                headers={
                    "api-key": settings.brevo_api_key,
                    "content-type": "application/json",
                    "accept": "application/json",
                },
                json=payload,
            )
        if res.status_code in (200, 201, 202):
            logger.info("Sent OTP SMS via Brevo to %s", to_phone)
            return True
        logger.error("Brevo SMS failed (%s): %s", res.status_code, res.text)
        return False
    except httpx.HTTPError as exc:
        logger.error("Brevo HTTP error while sending SMS OTP to %s: %s", to_phone, exc)
        return False


async def send_otp_email(to_email: str, otp: str, expires_minutes: int = 5) -> bool:
    """Send a styled 6-digit OTP email through Brevo. Returns True on success."""
    settings = get_settings()
    if not settings.brevo_api_key or not settings.brevo_sender_email:
        logger.warning("Brevo credentials or sender email missing; skipping real email send.")
        return False

    html_content = f"""
    <div style="font-family: Inter, -apple-system, BlinkMacSystemFont, sans-serif; max-width: 480px; margin: 0 auto; padding: 28px; border: 1px solid #f0f0f2; border-radius: 16px;">
      <h1 style="margin: 0 0 6px; font-size: 28px; color: #ff6501;">Twiggy</h1>
      <p style="margin: 0 0 20px; font-size: 14px; color: #52525b;">Your one-time verification code</p>
      <div style="background: #fff8f3; border: 1px solid #ffd6ba; border-radius: 12px; padding: 18px; text-align: center; margin-bottom: 20px;">
        <span style="font-family: monospace; font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #0a0a0c;">{otp}</span>
      </div>
      <p style="margin: 0; font-size: 13px; color: #52525b;">
        This code expires in <strong>{expires_minutes} minutes</strong>. If you didn&apos;t request this, you can safely ignore this email.
      </p>
    </div>
    """

    payload = {
        "sender": {
            "name": settings.brevo_sender_name,
            "email": settings.brevo_sender_email,
        },
        "to": [{"email": to_email}],
        "subject": f"{otp} is your Twiggy login code",
        "htmlContent": html_content,
        "textContent": f"Your Twiggy login OTP is {otp}. It expires in {expires_minutes} minutes.",
    }

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            res = await client.post(
                BREVO_EMAIL_URL,
                headers={
                    "api-key": settings.brevo_api_key,
                    "content-type": "application/json",
                    "accept": "application/json",
                },
                json=payload,
            )
        if res.status_code in (200, 201, 202):
            logger.info("Sent OTP email via Brevo to %s", to_email)
            return True
        logger.error("Brevo email failed (%s): %s", res.status_code, res.text)
        return False
    except httpx.HTTPError as exc:
        logger.error("Brevo HTTP error while sending OTP to %s: %s", to_email, exc)
        return False
