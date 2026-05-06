import nodemailer, { Transporter } from 'nodemailer';
import { env } from '../config/env';

class EmailService {
  private transporter: Transporter;
  private static instance: EmailService;

  private constructor() {
    this.transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    });
  }

  static getInstance(): EmailService {
    if (!EmailService.instance) EmailService.instance = new EmailService();
    return EmailService.instance;
  }

  private async send(to: string, subject: string, html: string): Promise<void> {
    await this.transporter.sendMail({
      from: env.EMAIL_FROM,
      to,
      subject,
      html,
    });
  }

  // ─── Email Verification ───────────────────────────────
  async sendEmailVerification(
    to: string,
    firstName: string,
    token: string,
  ): Promise<void> {
    const link = `${env.FRONTEND_URL}/verify-email?token=${token}`;
    await this.send(
      to,
      `Verify your email – ${env.APP_NAME}`,
      `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:20px">
        <h2>Hi ${firstName},</h2>
        <p>Verify your email address to activate your account.</p>
        <a href="${link}" style="display:inline-block;padding:12px 24px;background:#6366f1;color:white;text-decoration:none;border-radius:6px;margin:16px 0">
          Verify Email
        </a>
        <p style="color:#666;font-size:14px">Link expires in 24 hours. If you didn't register, ignore this email.</p>
        <p style="color:#999;font-size:12px">Or copy: ${link}</p>
      </div>
      `,
    );
  }

  // ─── Password Reset ───────────────────────────────────
  async sendPasswordReset(
    to: string,
    firstName: string,
    token: string,
  ): Promise<void> {
    const link = `${env.FRONTEND_URL}/reset-password?token=${token}`;
    await this.send(
      to,
      `Reset your password – ${env.APP_NAME}`,
      `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:20px">
        <h2>Hi ${firstName},</h2>
        <p>We received a request to reset your password.</p>
        <a href="${link}" style="display:inline-block;padding:12px 24px;background:#ef4444;color:white;text-decoration:none;border-radius:6px;margin:16px 0">
          Reset Password
        </a>
        <p style="color:#666;font-size:14px">Link expires in 1 hour. If you didn't request this, your account is safe.</p>
      </div>
      `,
    );
  }

  // ─── Login Alert ──────────────────────────────────────
  async sendLoginAlert(
    to: string,
    firstName: string,
    ip: string,
    device: string,
    time: Date,
  ): Promise<void> {
    await this.send(
      to,
      `New login detected – ${env.APP_NAME}`,
      `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:20px">
        <h2>Hi ${firstName},</h2>
        <p>We detected a new sign-in to your account.</p>
        <table style="border-collapse:collapse;width:100%;margin:16px 0">
          <tr><td style="padding:8px;background:#f9fafb;font-weight:bold">Time</td><td style="padding:8px">${time.toUTCString()}</td></tr>
          <tr><td style="padding:8px;background:#f9fafb;font-weight:bold">IP</td><td style="padding:8px">${ip}</td></tr>
          <tr><td style="padding:8px;background:#f9fafb;font-weight:bold">Device</td><td style="padding:8px">${device}</td></tr>
        </table>
        <p style="color:#666">If this wasn't you, <a href="${env.FRONTEND_URL}/account/sessions">revoke all sessions</a> immediately.</p>
      </div>
      `,
    );
  }

  // ─── Password Changed Alert ───────────────────────────
  async sendPasswordChangedAlert(to: string, firstName: string): Promise<void> {
    await this.send(
      to,
      `Password changed – ${env.APP_NAME}`,
      `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:20px">
        <h2>Hi ${firstName},</h2>
        <p>Your password was recently changed. If this was you, no action is needed.</p>
        <p>If you didn't change your password, <a href="${env.FRONTEND_URL}/forgot-password">reset it immediately</a>.</p>
      </div>
      `,
    );
  }
}

export const emailService = EmailService.getInstance();
