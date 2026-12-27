import type { Project } from "./projects";

/**
 * The meaning behind the desktop project grid.
 *
 * Distance from the centre is priority: the order of WORK_ORDER in
 * `projects.tsx` decides who sits in the core, the inner ring and the outer
 * ring. Direction is subject: `place` puts related work on the same side.
 *
 * Picking a topic ranks its projects first, so they move into the centre and
 * everything else moves out. Placing cards by subject and then snapping them to
 * cells follows the idea in ShuffleSnap (arxiv.org/abs/2612.06808). That paper
 * solves it for 100,000 points; a ring here holds a few cards, so every
 * arrangement can simply be tried. The rings are our addition.
 */
export type TopicId = "all" | "websites" | "apps" | "shelving" | "volleyball";

export const TOPICS: { id: TopicId; label: string; caption: string }[] = [
  { id: "all", label: "everything", caption: "Our picks sit in the middle. Choose a topic to rearrange them." },
  { id: "websites", label: "websites", caption: "Client sites, a launch page and a Shopify storefront." },
  { id: "apps", label: "apps", caption: "Tools and apps, for clients and of our own." },
  { id: "shelving", label: "shelving", caption: "The MAXe work: a website, a 3D planner and a launch site." },
  { id: "volleyball", label: "volleyball", caption: "A shop, two clubs and a results app." },
];

interface Meaning {
  topics: TopicId[];
  /** x: websites (-1) to apps (1). y: volleyball (-1) to everything else (1). */
  place: [number, number];
}

const MEANING: Record<string, Meaning> = {
  maxe: { topics: ["websites", "shelving"], place: [-0.5, 0.1] },
  "maxe-visualiser": { topics: ["apps", "shelving"], place: [0.5, 0.1] },
  "3d-configurator": { topics: ["websites", "apps", "shelving"], place: [0, 0.1] },
  framed: { topics: ["websites", "shelving"], place: [-0.9, 0.2] },
  prosporter: { topics: ["websites", "volleyball"], place: [-0.3, -0.9] },
  provolley: { topics: ["websites", "volleyball"], place: [0.2, -0.7] },
  innerwest: { topics: ["websites", "volleyball"], place: [0.1, -0.8] },
  "welcome-blossom": { topics: ["websites"], place: [-0.5, 0.8] },
  volleytube: { topics: ["apps", "volleyball"], place: [0.8, -0.9] },
  caat: { topics: ["apps"], place: [0.9, 0.7] },
  moup: { topics: ["apps"], place: [0.7, 0.4] },
  "lunch-dossier": { topics: ["apps"], place: [0.6, 0.9] },
  terminl: { topics: ["apps"], place: [0.9, 0.5] },
  "purpl-hq": { topics: ["apps"], place: [0.9, 0.6] },
};

const UNPLACED: Meaning = { topics: [], place: [0, 0] };
const meaning = (id: string) => MEANING[id] ?? UNPLACED;

export type Ring = "core" | "inner" | "outer";

export interface Slot {
  /** Matches a `[data-slot]` rule in SemanticGrid.module.css. */
  name: string;
  ring: Ring;
  at: [number, number];
}

const RINGS: Slot[][] = [
  [
    { name: "core-left", ring: "core", at: [-0.4, 0] },
    { name: "core-right", ring: "core", at: [0.4, 0] },
  ],
  [
    { name: "top", ring: "inner", at: [0, -1] },
    { name: "left", ring: "inner", at: [-1, 0] },
    { name: "right", ring: "inner", at: [1, 0] },
    { name: "bottom", ring: "inner", at: [0, 1] },
  ],
  [
    { name: "top-left", ring: "outer", at: [-1, -1] },
    { name: "top-right", ring: "outer", at: [1, -1] },
    { name: "bottom-left", ring: "outer", at: [-1, 1] },
    { name: "bottom-right", ring: "outer", at: [1, 1] },
  ],
];

const cost = (id: string, slot: Slot) => {
  const [x, y] = meaning(id).place;
  return (x - slot.at[0]) ** 2 + (y - slot.at[1]) ** 2;
};

/** Cheapest one-to-one seating of a ring. At most four cards, so 24 tries. */
function seat(ids: string[], slots: Slot[]): { total: number; slots: Slot[] } {
  const [id, ...rest] = ids;
  if (!id) return { total: 0, slots: [] };
  let best: { total: number; slots: Slot[] } = { total: Infinity, slots: [] };
  for (const slot of slots) {
    const tail = seat(rest, slots.filter((other) => other !== slot));
    const total = cost(id, slot) + tail.total;
    if (total < best.total) best = { total, slots: [slot, ...tail.slots] };
  }
  return best;
}

export const hasTopic = (id: string, topic: TopicId) =>
  topic === "all" || meaning(id).topics.includes(topic);

export const related = (a: string, b: string) =>
  a === b || meaning(a).topics.some((topic) => hasTopic(b, topic));

/** Where every project sits for a topic. Projects past the tenth trail below. */
export function arrange(projects: Project[], topic: TopicId): Map<string, Slot> {
  const ids = projects.map((project) => project.id);
  const queue = [
    ...ids.filter((id) => hasTopic(id, topic)),
    ...ids.filter((id) => !hasTopic(id, topic)),
  ];
  const seats = new Map<string, Slot>();
  for (const slots of RINGS) {
    const group = queue.splice(0, slots.length);
    seat(group, slots).slots.forEach((slot, index) => seats.set(group[index], slot));
  }
  for (const id of queue) seats.set(id, { name: "extra", ring: "outer", at: [0, 2] });
  return seats;
}
