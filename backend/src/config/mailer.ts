import { env } from './env';

export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

const appsScriptUrl = process.env.APPS_SCRIPT_MAIL_URL?.trim();

export async function sendEmail(
  payload: EmailPayload
): Promise<{ delivered: boolean; mode: 'apps_script' | 'console' }> {
  if (!appsScriptUrl) {
    console.info(
      `📧 [DEV MAILER FALLBACK] To: ${payload.to} | Subject: ${payload.subject}\n${payload.text ?? payload.html}`
    );
    return { delivered: true, mode: 'console' };
  }

  const response = await fetch(appsScriptUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      to: payload.to,
      subject: payload.subject,
      html: payload.html,
      text: payload.text,
    }),
    redirect: 'follow',
  });

  const rawText = await response.text();
  let parsed: { ok?: boolean; error?: string } | null = null;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    parsed = null;
  }

  if (!response.ok || parsed?.ok === false) {
    console.error('Apps Script response:', response.status, rawText.slice(0, 300));
    throw new Error(parsed?.error || `Apps Script mail failed (${response.status})`);
  }

  return { delivered: true, mode: 'apps_script' };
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

export async function sendAdminAlertEmail(
  subject: string,
  detailsHtml: string,
  detailsText: string
): Promise<void> {
  const recipient = env.ADMIN_ALERT_EMAIL.trim() || env.SMTP_USER.trim();
  if (!recipient) {
    console.info(`📧 [DEV ADMIN ALERT FALLBACK] Subject: ${subject}\n${detailsText}`);
    return;
  }

  await sendEmail({
    to: recipient,
    subject: `[تنبيه الإدارة] ${subject}`,
    html: `<div dir="rtl" style="font-family: Tahoma, Arial, sans-serif;">${detailsHtml}</div>`,
    text: detailsText,
  });
}
