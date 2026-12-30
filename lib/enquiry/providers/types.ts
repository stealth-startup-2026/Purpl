import type { Answers } from '@/components/enquiry/b2/sentence';
import type { Message } from '../message';

export type Delivery = { enquiry: Answers; message: Message; /** The same on a retry of the same press. */ id: string };

export type Sent = { ok: true } | { ok: false; reason: 'timeout' | 'network-error' | 'api-error'; /** The provider's HTTP status, when it answered. */ status?: number };

export type Provider = { name: string; send: (delivery: Delivery) => Promise<Sent> };

const TIMEOUT = 8000;

/**
 * One JSON POST. The answer's body is never read: providers can repeat the
 * visitor's details in their errors, and those must not reach the logs.
 */
export async function postJson(url: string, headers: Record<string, string>, body: unknown): Promise<Sent> {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': 'enquiry-form/1.0', ...headers },
      body: JSON.stringify(body),
      // A redirect would carry the visitor's details somewhere nobody chose.
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT),
    });
    return response.ok ? { ok: true } : { ok: false, reason: 'api-error', status: response.status };
  } catch (error) {
    return { ok: false, reason: error instanceof Error && error.name === 'TimeoutError' ? 'timeout' : 'network-error' };
  }
}
