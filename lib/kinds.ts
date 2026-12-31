import type { Kind } from '@/components/enquiry/b2/sentence';
import { UPGRADES } from '@/lib/upgrades';

/** Which of the six things each project is an example of. */
export const KIND_OF: Record<string, Kind> = {
  maxe: 'website',
  framed: 'website',
  provolley: 'website',
  'welcome-blossom': 'website',
  innerwest: 'website',
  'beta-one': 'website',
  'portfolio-examples': 'website',
  prosporter: 'store',
  volleytube: 'app',
  moup: 'app',
  caat: 'app',
  'lunch-dossier': 'app',
  'maxe-visualiser': 'planner',
  '3d-rendering': 'renders',
};

/** The one job that stands for each kind: its picture is on the clay, and it leaves the folder first. */
export const LEAD: Record<Kind, string | null> = {
  website: 'provolley',
  store: 'prosporter',
  app: 'volleytube',
  planner: 'maxe-visualiser',
  renders: '3d-rendering',
  other: null,
};

/** The picture on the clay for a job. ProVolley's is another page than its card shows; the one that is carried is the page its card can keep. */
export const faceOf = (job: string) => UPGRADES.carry && job === 'provolley' ? '/projects/provolley/face.webp' : `/projects/faces/${job}.webp`;

/**
 * The work with the asked-for kind first: its lead job, others like it, then the
 * rest, each in their usual order. On the four-column grid the sheet that leaves
 * the folder first lands second in the top row, so the lead job goes there.
 */
export function orderFor<T extends { id: string }>(kind: Kind | null, columns: number, items: T[]): T[] {
  const lead = kind && items.find(({ id }) => id === LEAD[kind]);
  if (!lead) return items;
  const others = items.filter(item => item !== lead);
  const rest = [
    ...others.filter(({ id }) => KIND_OF[id] === kind),
    ...others.filter(({ id }) => KIND_OF[id] !== kind),
  ];
  return columns === 4 ? [...rest.slice(0, 1), lead, ...rest.slice(1)] : [lead, ...rest];
}
