import raw from "@/data/build-history/welcome-blossom.json";

/**
 * One build, in client words. The dataset's own labels are the words we
 * used while building ("radii", "contrast"); a shop owner reading the page
 * has never heard them, so every step is renamed here and nowhere else.
 */
export type Step = {
  n: number;
  name: string;      // what a client would call it
  said: string;      // one plain line, no jargon
  stamp: string;     // "02 Jul 13:30"
  day: string;       // "2 July"
  clock: string;     // "1:30 pm"
  desk: string;
  mob: string;
};

const PLAIN: { name: string; said: string }[] = [
  { name: "The bones", said: "Colours, type and the shape of every page." },
  { name: "First draft", said: "A whole homepage, 78 minutes after we started." },
  { name: "Easier to read", said: "Every faint line darkened until it reads in sunlight." },
  { name: "Softer edges", said: "Corners calmed down so the flowers lead, not the boxes." },
  { name: "Flowers arrive", said: "Painted garden panels, made for this shop alone." },
  { name: "The arch", said: "The floral arch takes the whole screen." },
  { name: "Full screen", said: "The hero fills the phone, with a cue to scroll." },
  { name: "Live", said: "Open to customers at welcomeblossom.com.au." },
];

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

function parts(iso: string) {
  const d = new Date(iso);
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, "0");
  const ampm = h < 12 ? "am" : "pm";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return { day: `${d.getDate()} ${MONTHS[d.getMonth()]}`, clock: `${h12}:${m} ${ampm}` };
}

export const steps: Step[] = raw.plates.map((p, i) => {
  const { day, clock } = parts(p.iso);
  return {
    n: i + 1,
    name: PLAIN[i].name,
    said: PLAIN[i].said,
    stamp: p.stamp,
    day,
    clock,
    desk: p.desk.full,
    mob: p.mob.full,
  };
});

export const build = {
  client: raw.client,
  liveUrl: raw.liveUrl,
  host: raw.liveHost,
  days: raw.totals.days,
  versions: raw.totals.plates,
  /** 2 Jul 13:08 to 2 Jul 14:26: the first homepage, same afternoon. */
  firstDraftMinutes: 78,
};
