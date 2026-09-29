import nodemailer, { Transporter } from 'nodemailer';
import { config } from '../config';

// One SMTP transporter per Ethereal sender account
const transporters = new Map<string, Transporter>();
for (const s of config.senders) {
  transporters.set(
    s.user,
    nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      auth: { user: s.user, pass: s.pass },
    })
  );
}

export function pickSender(index: number): string {
  if (config.senders.length === 0) throw new Error('No SENDERS configured in .env');
  return config.senders[index % config.senders.length].user;
}

export async function sendMail(opts: { from: string; to: string; subject: string; body: string }) {
  const t = transporters.get(opts.from);
  if (!t) throw new Error(`Unknown sender ${opts.from}`);
  const info = await t.sendMail({
    from: opts.from,
    to: opts.to,
    subject: opts.subject,
    text: opts.body,
  });
  const previewUrl = nodemailer.getTestMessageUrl(info);
  console.log(`📧 Sent to ${opts.to} | preview: ${previewUrl}`);
  return previewUrl;
}