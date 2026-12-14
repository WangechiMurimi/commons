import type { Item } from "@/features/items/item-schema";
import { addDays } from "@/features/items/rules";
import { formatNoteEntry } from "@/features/space-notes/note-entry";
import type { NoteEntry } from "@/features/space-notes/note-entry";
import type { SpaceNote } from "@/features/space-notes/space-note-schema";
import type { Space } from "@/features/spaces/space-schema";

// Sample content from the design canvas, so the in-memory build has something
// to click through. Replaced by per-user data when Supabase lands.

const uuid = (prefix: string, n: number) =>
  `00000000-0000-4000-8000-${prefix}${String(n).padStart(12 - prefix.length, "0")}`;

const CREATED = "2026-12-01T09:00:00.000Z";

export const DEMO_SPACE_IDS = {
  design: uuid("a", 1),
  read: uuid("a", 2),
  world: uuid("a", 3),
  joys: uuid("a", 4),
  travels: uuid("a", 5),
} as const;

export const DEMO_SPACES: Space[] = [
  {
    id: DEMO_SPACE_IDS.design,
    name: "Design",
    colour: "sage",
    createdAt: CREATED,
  },
  {
    id: DEMO_SPACE_IDS.read,
    name: "Things to read",
    colour: "sand",
    createdAt: CREATED,
  },
  {
    id: DEMO_SPACE_IDS.world,
    name: "Around the world",
    colour: "mist",
    createdAt: CREATED,
  },
  {
    id: DEMO_SPACE_IDS.joys,
    name: "Little joys",
    colour: "heather",
    createdAt: CREATED,
  },
  {
    id: DEMO_SPACE_IDS.travels,
    name: "Our travels",
    colour: "clay",
    createdAt: CREATED,
    shared: true,
    role: "owner",
  },
];

type SpaceKey = keyof typeof DEMO_SPACE_IDS;
const SPACE_KEYS: SpaceKey[] = ["design", "read", "world", "joys", "travels"];

type Sample = Pick<Item, "source" | "kind" | "title" | "meta"> &
  Partial<Pick<Item, "excerpt" | "stop">> & {
    /** Becomes an entry in the space's note, under this item's title and link. */
    note?: string;
    /** Days until expiry, counted from when the demo loads. */
    daysLeft: number;
  };

const WAITING: Record<keyof typeof DEMO_SPACE_IDS, Sample[]> = {
  design: [
    {
      source: "YouTube",
      kind: "video",
      title: "The art of slowing down",
      meta: "12 min",
      daysLeft: 24,
      note: "Revisit the idea of intentional design.",
    },
    {
      source: "Instagram",
      kind: "visual",
      title: "Type pairings for quiet interfaces",
      meta: "9 slides",
      daysLeft: 18,
    },
    {
      source: "RSS",
      kind: "article",
      title: "Designing for finite feeds",
      meta: "8 min read",
      daysLeft: 11,
      note: "Compare with the card deck idea.",
      excerpt:
        "What changes when a feed has a last item, and the person can see it coming?",
    },
    {
      source: "Podcast",
      kind: "audio",
      title: "Calm technology, revisited",
      meta: "41 min",
      daysLeft: 27,
    },
    {
      source: "TikTok",
      kind: "video",
      title: "Paper prototyping in 60 seconds",
      meta: "1 min",
      daysLeft: 3,
    },
    {
      source: "RSS",
      kind: "article",
      title: "Defaults are decisions",
      meta: "6 min read",
      daysLeft: 6,
      excerpt:
        "Every default in an interface is a choice someone made on your behalf.",
    },
  ],
  read: [
    {
      source: "RSS",
      kind: "article",
      title: "Notes on attention as a commons",
      meta: "15 min read",
      daysLeft: 20,
      excerpt:
        "Attention behaves less like a resource and more like a shared space.",
    },
    {
      source: "RSS",
      kind: "article",
      title: "Why we save things we never read",
      meta: "7 min read",
      daysLeft: 9,
      note: "Read-later guilt — thesis?",
      excerpt: "Saving feels like progress, which is exactly the problem.",
    },
    {
      source: "RSS",
      kind: "article",
      title: "The case for small software",
      meta: "12 min read",
      daysLeft: 26,
      excerpt: "Small tools can be finished, understood and trusted.",
    },
    {
      source: "Podcast",
      kind: "audio",
      title: "Algorithms and everyday agency",
      meta: "38 min",
      daysLeft: 14,
    },
  ],
  world: [
    {
      source: "YouTube",
      kind: "video",
      title: "Night markets of Taipei",
      meta: "18 min",
      daysLeft: 21,
    },
    {
      source: "Instagram",
      kind: "visual",
      title: "A walk through Lamu old town",
      meta: "Reel · 2 min",
      daysLeft: 5,
    },
    {
      source: "Podcast",
      kind: "audio",
      title: "Slow trains across Europe",
      meta: "35 min",
      daysLeft: 29,
    },
  ],
  joys: [
    {
      source: "TikTok",
      kind: "video",
      title: "Sourdough scoring patterns",
      meta: "1 min",
      daysLeft: 6,
    },
    {
      source: "Instagram",
      kind: "visual",
      title: "A tiny garden on a fire escape",
      meta: "4 slides",
      daysLeft: 17,
    },
    {
      source: "Podcast",
      kind: "audio",
      title: "Birdsong field recording",
      meta: "22 min",
      daysLeft: 25,
    },
  ],
  travels: [
    {
      source: "YouTube",
      kind: "video",
      title: "Packing light for two weeks",
      meta: "14 min",
      daysLeft: 19,
    },
    {
      source: "RSS",
      kind: "article",
      title: "Ferry routes on the Kenyan coast",
      meta: "6 min read",
      daysLeft: 8,
      note: "For the April trip.",
      excerpt: "Timetables change with the tides, so plan a day either side.",
    },
  ],
};

const DESIGN_SHELF: Sample[] = [
  {
    source: "YouTube",
    kind: "video",
    title: "Designing for attention",
    meta: "32 min",
    daysLeft: 40,
    stop: "Stopped at 08:21",
  },
  {
    source: "RSS",
    kind: "article",
    title: "A quieter internet",
    meta: "14 min read",
    daysLeft: 35,
    excerpt: "Notes on building tools that ask less of us.",
    stop: "Halfway through",
  },
  {
    source: "Podcast",
    kind: "audio",
    title: "The things we pay attention to",
    meta: "42 min",
    daysLeft: 30,
    stop: "Stopped at 19:05",
  },
  {
    source: "RSS",
    kind: "article",
    title: "On unfinished things",
    meta: "10 min read",
    daysLeft: 33,
    excerpt: "Why the open loop stays with us.",
    stop: "Second section",
  },
  {
    source: "YouTube",
    kind: "video",
    title: "A tour of a type foundry",
    meta: "24 min",
    daysLeft: 28,
    stop: "Stopped at 03:40",
  },
  {
    source: "Instagram",
    kind: "visual",
    title: "Grids from old newspapers",
    meta: "6 slides",
    daysLeft: 31,
    stop: "Slide 4",
  },
  {
    source: "RSS",
    kind: "article",
    title: "Interfaces that end",
    meta: "9 min read",
    daysLeft: 38,
    excerpt: "A short history of the last page.",
    stop: "Just the intro",
  },
];

// Counted from load time, so the demo always shows the canvas's day counts.
const LOADED_AT = new Date().toISOString();

let counter = 0;
// Notes written on demo items, collected in order as the items are built.
const ENTRIES: { spaceId: string; entry: NoteEntry }[] = [];

function toItem(spaceId: string, { daysLeft, note, ...sample }: Sample): Item {
  counter += 1;
  const url = `https://example.com/item-${counter}`;
  if (note)
    ENTRIES.push({ spaceId, entry: { text: note, title: sample.title, url } });
  return {
    id: uuid("b", counter),
    spaceId,
    url,
    status: sample.stop ? "in-progress" : "waiting",
    expiresAt: addDays(LOADED_AT, daysLeft),
    swapBonusUsed: false,
    notFinishedBonusUsed: false,
    restoreDaysUsed: 0,
    ...sample,
  };
}

export const DEMO_ITEMS: Item[] = [
  ...DESIGN_SHELF.map((s) => toItem(DEMO_SPACE_IDS.design, s)),
  ...SPACE_KEYS.flatMap((key) =>
    WAITING[key].map((s) => toItem(DEMO_SPACE_IDS[key], s)),
  ),
];

const NOTES: Record<keyof typeof DEMO_SPACE_IDS, string[]> = {
  design: [
    "What makes an interface feel deliberate rather than restrictive?",
    "Thinking about the relationship between space and attention.",
  ],
  read: ["Saving is not the same as reading."],
  world: ["Places to learn about, not just look at."],
  joys: ["Things that made today lighter."],
  travels: ["Shared space. Designed later."],
};

/**
 * Each space note is one body; blank lines separate its paragraphs. Notes once kept on demo
 * items follow the space's own paragraphs as entries, headed with the item's title and link.
 */
export const DEMO_SPACE_NOTES: SpaceNote[] = SPACE_KEYS.map((key) => {
  const entries = ENTRIES.filter((e) => e.spaceId === DEMO_SPACE_IDS[key]).map(
    (e) => formatNoteEntry(e.entry),
  );
  return {
    spaceId: DEMO_SPACE_IDS[key],
    body: [...NOTES[key], ...entries].join("\n\n"),
    updatedAt: CREATED,
    version: 1,
  };
});
