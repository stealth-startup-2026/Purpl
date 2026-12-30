/**
 * Resend, called the way helm calls it (lib/email-out.ts there).
 * https://resend.com/docs/api-reference/emails/send-email
 * A User-Agent is required: https://resend.com/docs/api-reference/introduction
 * (postJson sets it). Checked 30 Dec 2026.
 */
import { postJson, type Provider } from './types';

export const resend = ({ key, from, to }: { key: string; from: string; to: string }): Provider => ({
  name: 'resend',
  send: ({ message, id }) => postJson(
    'https://api.resend.com/emails',
    // The same key within 24 hours is one email, so a retry cannot send twice.
    { Authorization: `Bearer ${key}`, 'Idempotency-Key': id },
    { from, to: [to], subject: message.subject, text: message.text, html: message.html, reply_to: [message.replyTo] },
  ),
});
