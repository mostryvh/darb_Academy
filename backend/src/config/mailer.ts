import nodemailer, { Transporter } from 'nodemailer';
import { env, isSmtpConfigured } from './env';

export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

let transporter: Transporter | null = null;

function getTransporter(): Transporter | null {
  if (!isSmtpConfigured()) {
    return null;
  }

  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS
      }
    });
  }

  return transporter;
}

export async function sendEmail(payload: EmailPayload): Promise<{ delivered: boolean; mode: 'smtp' | 'console' }> {
  const activeTransporter = getTransporter();

  if (!activeTransporter) {
    console.info(
      `📧 [DEV MAILER FALLBACK] To: ${payload.to} | Subject: ${payload.subject}\n${payload.text ?? payload.html}`
    );
    return { delivered: true, mode: 'console' };
  }

  await activeTransporter.sendMail({
    from: `"أكاديمية درب القرآن" <${env.SMTP_USER}>`,
    to: payload.to,
    subject: payload.subject,
    text: payload.text,
    html: payload.html
  });

  return { delivered: true, mode: 'smtp' };
}

export async function sendOtpEmail(email: string, fullName: string, otpCode: string): Promise<void> {
  const subject = 'رمز التحقق - أكاديمية درب القرآن';
  const text = `السلام عليكم ${fullName}، رمز التحقق الخاص بك هو: ${otpCode} (صالح لمدة 15 دقيقة).`;
  const html = `
    <div dir="rtl" style="font-family: Tahoma, Arial, sans-serif; background:#F6F4EC; padding:24px; color:#16241B;">
      <div style="max-width:520px; margin:0 auto; background:#FFFFFF; border:1px solid #DFDACA; border-radius:14px; padding:24px;">
        <h2 style="color:#0D3B22; margin-top:0;">أكاديمية درب القرآن</h2>
        <p>السلام عليكم ورحمة الله وبركاته <strong>${fullName}</strong>،</p>
        <p>رمز التحقق الخاص بتفعيل حسابك هو:</p>
        <div style="background:#EDEADE; color:#0D3B22; font-size:28px; font-weight:700; letter-spacing:6px; text-align:center; padding:14px; border-radius:10px; margin:16px 0;">
          ${otpCode}
        </div>
        <p style="color:#5C6960; font-size:13px;">الرمز صالح لمدة 15 دقيقة فقط. لا تشاركه مع أي شخص.</p>
      </div>
    </div>
  `;

  await sendEmail({ to: email, subject, html, text });
}

export async function sendAdminAlertEmail(subject: string, detailsHtml: string, detailsText: string): Promise<void> {
  const recipient = env.ADMIN_ALERT_EMAIL.trim() || env.SMTP_USER.trim();
  if (!recipient) {
    console.info(`📧 [DEV ADMIN ALERT FALLBACK] Subject: ${subject}\n${detailsText}`);
    return;
  }

  await sendEmail({
    to: recipient,
    subject: `[تنبيه الإدارة] ${subject}`,
    html: `<div dir="rtl" style="font-family: Tahoma, Arial, sans-serif;">${detailsHtml}</div>`,
    text: detailsText
  });
}
