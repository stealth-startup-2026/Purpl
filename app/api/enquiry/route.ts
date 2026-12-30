import { createHandler } from '@/lib/enquiry/handle';
import { pickProvider } from '@/lib/enquiry/providers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 15;

/** Whether the site can send enquiries itself. How to switch it on: docs/enquiry/b2/BACKEND.md */
export function GET() {
  const picked = pickProvider();
  if (!picked.provider && picked.problem) console.error(`[enquiry] not configured: ${picked.problem}`);
  return Response.json({ configured: picked.provider !== null }, { headers: { 'Cache-Control': 'no-store' } });
}

export const POST = createHandler({ pick: pickProvider });
