/**
 * Picks how enquiries are sent, from the environment. Nothing set means "not
 * configured", and the page keeps opening the visitor's own email app.
 */
import { ADDRESS } from '@/components/enquiry/b2/sentence';
import { isAddress } from '../schema';
import { resend } from './resend';
import type { Provider } from './types';
import { webhook } from './webhook';

type Env = Record<string, string | undefined>;
export type Picked = { provider: Provider } | { provider: null; /** What is wrong, in variable names only. Unset when nothing was tried. */ problem?: string };

const FROM = 'purpl enquiry <enquiry@purpl.au>';

/** "name <address>" or just the address. */
const isFrom = (value: string) => isAddress(/^[^<>]*<([^<>]+)>$/.exec(value)?.[1] ?? value);

/** https only, because visitors' details go there. Plain http is for trying things on this machine. */
function isWebhookUrl(value: string) {
  if (!URL.canParse(value)) return false;
  const { protocol, hostname } = new URL(value);
  return protocol === 'https:' || (protocol === 'http:' && (hostname === 'localhost' || hostname === '127.0.0.1'));
}

export function pickProvider(env: Env = process.env): Picked {
  const read = (name: string) => env[name]?.trim() ?? '';
  // RESEND_API_KEY is what helm calls it.
  const key = read('ENQUIRY_API_KEY') || read('RESEND_API_KEY');
  const name = read('ENQUIRY_PROVIDER').toLowerCase() || (key ? 'resend' : '');
  const broken = (problem: string): Picked => ({ provider: null, problem });

  if (!name) return { provider: null };
  if (name === 'webhook') {
    const url = read('ENQUIRY_WEBHOOK_URL');
    return isWebhookUrl(url) ? { provider: webhook({ url }) } : broken('ENQUIRY_WEBHOOK_URL is missing or not an https address');
  }
  if (name !== 'resend') return broken('ENQUIRY_PROVIDER is not one of resend, webhook');

  const from = read('ENQUIRY_FROM') || FROM, to = read('ENQUIRY_TO') || ADDRESS;
  if (!key) return broken('ENQUIRY_API_KEY is missing');
  if (!isFrom(from)) return broken('ENQUIRY_FROM is not an email address');
  if (!isAddress(to)) return broken('ENQUIRY_TO is not one email address');
  return { provider: resend({ key, from, to }) };
}
