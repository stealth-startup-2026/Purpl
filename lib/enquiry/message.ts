/** A checked enquiry as the email purpl receives. The words are the page's own, from sentence.ts. */
import { message, subject, type Answers } from '@/components/enquiry/b2/sentence';

export type Message = { subject: string; text: string; html: string; /** The visitor, so pressing reply answers them. */ replyTo: string };

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, character => ENTITIES[character]);

export function buildMessage(enquiry: Answers): Message {
  const text = message(enquiry);
  const html = text.split('\n\n').map(part => `<p dir="auto">${escapeHtml(part).replace(/\n/g, '<br>')}</p>`).join('\n');
  return { subject: subject(enquiry), text, html, replyTo: enquiry.email };
}
