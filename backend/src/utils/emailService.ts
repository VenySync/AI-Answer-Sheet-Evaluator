/**
 * Email Service
 *
 * In development (no SMTP configured) the reset link is printed to the console.
 * In production supply SMTP_HOST, SMTP_USER, SMTP_PASS in .env.
 */

import nodemailer from "nodemailer";
import { config } from "../config";
import { logger } from "./logger";

function createTransporter() {
  if (!config.email.host) {
    // Development: use Nodemailer's built-in test account stub
    return null;
  }
  return nodemailer.createTransport({
    host: config.email.host,
    port: config.email.port,
    secure: config.email.port === 465,
    auth: {
      user: config.email.user,
      pass: config.email.pass,
    },
  });
}

export async function sendPasswordResetEmail(
  to: string,
  fullName: string,
  resetToken: string
): Promise<void> {
  const resetUrl = `${config.frontendUrl}/reset-password?token=${resetToken}`;

  if (!config.email.host) {
    // Development fallback – print to console
    logger.info("─────────────────────────────────────────────");
    logger.info("PASSWORD RESET EMAIL (dev mode – no SMTP configured)");
    logger.info(`To:   ${to}`);
    logger.info(`Link: ${resetUrl}`);
    logger.info("─────────────────────────────────────────────");
    return;
  }

  const transporter = createTransporter();
  if (!transporter) return;

  await transporter.sendMail({
    from: config.email.from,
    to,
    subject: "Password Reset – Answer Sheet Evaluator",
    text: `Hi ${fullName},\n\nClick the link below to reset your password:\n${resetUrl}\n\nThis link expires in ${config.passwordReset.expiresMinutes} minutes.\n\nIf you did not request this, ignore this email.`,
    html: `
      <p>Hi <strong>${fullName}</strong>,</p>
      <p>Click the button below to reset your password:</p>
      <a href="${resetUrl}" style="
        display:inline-block;padding:12px 24px;
        background:#2563eb;color:#fff;border-radius:6px;
        text-decoration:none;font-weight:600;">
        Reset Password
      </a>
      <p>This link expires in <strong>${config.passwordReset.expiresMinutes} minutes</strong>.</p>
      <p>If you did not request this, ignore this email.</p>
    `,
  });
}
