/**
 * Any address that takes JSON: Formspree, Zapier, Make, Slack or an app of our own.
 * Formspree uses `email` as reply-to, and `subject` and `message` as they sound:
 * https://help.formspree.io/articles/building-your-form/special-fields
 * Slack wants one `text`, with & < > escaped:
 * https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/
 * Checked 30 Dec 2026.
 */
import { labelOf } from '@/components/enquiry/b2/sentence';
import { postJson, type Provider } from './types';

const isSlack = (url: string) => /^hooks\.slack(-gov)?\.com$/.test(new URL(url).hostname);
/** Without this, "<!channel>" typed by a visitor would ping everyone. */
const forSlack = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const webhook = ({ url }: { url: string }): Provider => ({
  name: 'webhook',
  send: ({ enquiry, message, id }) => postJson(url, {}, isSlack(url)
    ? { text: forSlack(message.text) }
    : {
      id,
      name: enquiry.name,
      email: enquiry.email,
      subject: message.subject,
      message: message.text,
      what: labelOf(enquiry.what),
      who: enquiry.who,
      hard_part: enquiry.slow,
    }),
});
