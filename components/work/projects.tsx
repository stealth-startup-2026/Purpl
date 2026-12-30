import type { ReactNode } from "react";
import { CaatPreview } from "./previews/CaatPreview";
import { MoupPreview } from "./previews/MoupPreview";
import { ProvolleyPreview } from "./previews/ProvolleyPreview";
import { InnerwestPreview } from "./previews/InnerwestPreview";
import { ProsporterPreview } from "./previews/ProsporterPreview";
import { WelcomeBlossomPreview } from "./previews/WelcomeBlossomPreview";
import { PurplHqPreview } from "./previews/PurplHqPreview";
import { LunchDossierPreview } from "./previews/LunchDossierPreview";
import { ConfiguratorPreview } from "./previews/ConfiguratorPreview";
import { MaxeSitePreview } from "./previews/MaxeSitePreview";
import { MaxeVisualiserPreview } from "./previews/MaxeVisualiserPreview";
import { FramedSitePreview } from "./previews/FramedSitePreview";
import { RenderingPreview } from "./previews/RenderingPreview";
import { LanielStudioPreview } from "./previews/LanielStudioPreview";
import { BetaOnePreview } from "./previews/BetaOnePreview";
import { ImagePreview } from "./previews/ImagePreview";
import { PhoneShowcase, VolleytubeThumb } from "../volleytube/PhoneShowcase";
import { UPGRADES } from "@/lib/upgrades";

export interface GalleryItem {
  id: string;
  alt: string;
  node: ReactNode;
  /**
   * When present, this slot is a video. The modal renders a click-to-play
   * player in the stage and a poster + play badge in the thumbnail, instead of
   * `node`. `node` is still provided as a static fallback poster.
   *
   * Provide either `youtubeId` (YouTube embed, e.g. CAAT) or `src` (a
   * self-hosted file under /public, e.g. VolleyTube). If both are set, `src`
   * wins.
   *
   * `loop` is for short silent recordings of an animation: the clip starts by
   * itself, muted, and repeats. Self-hosted `src` only.
   *
   * `background` fills the bars beside a clip that is not 16:10.
   */
  video?: {
    poster: string;
    youtubeId?: string;
    src?: string;
    loop?: boolean;
    background?: string;
  };
  /** The slide does more than show its picture: `light` puts the render's lamps in the visitor's hands. */
  stage?: "light";
}

/** The other side of a project's picture: what its owner got. */
export interface Back {
  picture?: string;
  /** Used under 768 px, where the page is laid out `runPhone` wide. Taller than the sheet, which grows to show more of it. */
  phone?: string;
  alt?: string;
  /** The real thing, which takes over from the picture. Only sites that allow being shown inside another page. */
  run?: string;
  /** How many pages it goes through before it can be used. */
  runLoads?: number;
  /** How wide it is laid out before being scaled to fit. The pictures were taken at these widths, so nothing changes when it takes over. */
  runWidth?: number;
  runPhone?: number;
  /** The narrowest window with something to show on the back. */
  from?: number;
  /** Large type instead of a picture. The words of the write-up. */
  facts?: string[];
}

export interface Project {
  id: string;
  brand: string;
  /** Smaller line set beside the brand, e.g. a sister club sharing the card. */
  subtitle?: string;
  category: string;
  /** Short blurb shown on the row in the project list. */
  description: string;
  /**
   * Longer write-up shown in the modal. One entry per paragraph, or a
   * `{ heading }` entry to start a titled section. Falls back to
   * `description` if omitted.
   */
  detail?: (string | { heading: string })[];
  tag?: string;
  preview: ReactNode;
  liveUrl?: string;
  liveLabel?: string;
  /** The card opens `liveUrl` in a new tab instead of the project's write-up. */
  opensLive?: boolean;
  /** Further live sites shown in the same style beside the main one. */
  moreLiveLinks?: { label: string; href: string }[];
  /**
   * Auxiliary doc links (privacy policy, terms, support page) shown in the
   * modal's right-hand panel beneath the live URL pill. Used for pre-launch
   * apps that need publicly-hosted legal URLs for App Store submission
   * before the app itself ships.
   */
  legalLinks?: { label: string; href: string }[];
  gallery: GalleryItem[];
  /** With this, the picture can be turned over. */
  back?: Back;
  /**
   * Shelved: kept here in full but not shown anywhere on the site. The card,
   * its `/<id>` page and its sitemap entry all disappear while this is true,
   * because everything is derived from the exported `projects` list. Remove
   * the flag to bring it back exactly as it was.
   */
  archived?: boolean;
}

function ComingSoonPlaceholder() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#4a3a6c] to-[#2a1f3d]">
      <span className="text-[0.7rem] uppercase tracking-[0.22em] font-light text-white/40">
        coming soon
      </span>
    </div>
  );
}

function comingSoonGallery(hero: ReactNode, count = 4): GalleryItem[] {
  const items: GalleryItem[] = [
    { id: "01", alt: "main preview", node: hero },
  ];
  for (let i = 2; i <= count; i++) {
    items.push({
      id: String(i).padStart(2, "0"),
      alt: "coming soon",
      node: <ComingSoonPlaceholder />,
    });
  }
  return items;
}

const caatPreview = <CaatPreview />;
const moupPreview = <MoupPreview />;
const provolleyPreview = <ProvolleyPreview />;
const innerwestPreview = <InnerwestPreview />;
const prosporterPreview = <ProsporterPreview />;
const welcomeBlossomPreview = <WelcomeBlossomPreview />;
const purplHqPreview = <PurplHqPreview />;
const lunchDossierPreview = <LunchDossierPreview />;
const configuratorPreview = <ConfiguratorPreview />;
const maxePreview = <MaxeSitePreview />;
const maxeVisualiserPreview = <MaxeVisualiserPreview />;
const framedPreview = <FramedSitePreview />;
const renderingPreview = <RenderingPreview />;
const lanielStudioPreview = <LanielStudioPreview />;
const betaOnePreview = <BetaOnePreview />;
const portfolioExamplesPreview = (
  <ImagePreview
    src="/projects/portfolio-examples/gallery.webp"
    alt="Six portfolio website designs on a black and purple dithered background"
    width={1920}
    height={1200}
    background="#000000"
  />
);

// Real VolleyTube app screens (device-framed PNGs), grouped into the gallery
// in themed pairs/trios.
const vtScreens = {
  home: { src: "/volleytube/screens/home.png", alt: "VolleyTube home screen with the day's matches" },
  leagues: { src: "/volleytube/screens/leagues.png", alt: "VolleyTube results browsed by league" },
  pvlMen: { src: "/volleytube/screens/results.png", alt: "VolleyTube PVL Premier Men results" },
  videos: { src: "/volleytube/screens/videos.png", alt: "VolleyTube videos feed" },
  matchDetail: { src: "/volleytube/screens/match-detail.png", alt: "VolleyTube match detail with set-by-set scores" },
  matchVideos: { src: "/volleytube/screens/match-videos.png", alt: "VolleyTube clips attached to a match" },
  videoComments: { src: "/volleytube/screens/video-comments.png", alt: "VolleyTube video with comments" },
  ladder: { src: "/volleytube/screens/ladder.png", alt: "VolleyTube league ladder" },
  search: { src: "/volleytube/screens/search.png", alt: "VolleyTube search" },
  saved: { src: "/volleytube/screens/saved.png", alt: "VolleyTube saved items" },
} as const;

// Work-row thumbnail leads with the App Store icon next to two screens.
const volleytubePreview = (
  <VolleytubeThumb phones={[vtScreens.home, vtScreens.pvlMen]} />
);

// terminl uses real captured app screenshots (dark editor theme) for every slot.
const TERMINL_BG = "#0b0f14";
// Ground behind the framed desktop and phone showcase shots of client sites.
/**
 * The MAXe naming switch. `false` keeps the client unnamed, exactly as the
 * `3d-configurator` card has it. `true` retires that card and shows MAXe and
 * the MAXe Visualiser under their own names. Nothing else needs touching:
 * the cards, their `/<id>` pages and the sitemap all follow this one line.
 */
const MAXE_NAMED = true;

/**
 * Framed. It is public: maxe.com.au links to it from the homepage, so it is
 * shown under its own name like the other two. The switch stays so it can be
 * taken down again in one line if the client's page moves.
 */
const FRAMED_LIVE = true;

const SHOWCASE_BG = "#ebebe8";
const MAXE_PAGE_BG = "#ffffff";
const MAXE_VISUALISER_BG = "#f4f2ee";
const FRAMED_PAGE_BG = "#161614";
const RENDER_BG = "#e9e8e8";
const terminlOverview = (
  <ImagePreview
    src="/projects/terminl/overview.png"
    alt="terminl landing page: stop grinding, start seeing the patterns, with feature grid and pricing"
    width={2880}
    height={1800}
    background={TERMINL_BG}
  />
);

const projectsUnordered: Project[] = [
  {
    id: "terminl",
    brand: "terminl",
    category: "in-house",
    tag: "coming soon",
    // Shelved 16 Sep 2026 while it is still in build.
    archived: true,
    description:
      "Coding-interview prep that teaches by pattern: animated walkthroughs, in-browser code, an AI coach that reviews your work, and spaced repetition that makes it stick.",
    detail: [
      "Coming soon. Still in build.",
      "Terminl reframes interview prep around patterns instead of endless grinding. Each pattern gets an animated, step-by-step walkthrough so you see the algorithm move before you write a line. You solve in the browser in Python or JavaScript, get instant AI review on correctness and complexity, and a spaced-repetition queue resurfaces problems right before you'd forget them.",
      "Two ways to run the AI: subscribe and we handle it, or bring your own provider key (Anthropic, OpenAI, DeepSeek, Gemini, OpenRouter). The full write-up lands here when terminl goes live.",
    ],
    preview: terminlOverview,
    gallery: [
      { id: "01", alt: "terminl landing page overview", node: terminlOverview },
      {
        id: "02",
        alt: "today's queue with XP, streak, and badges",
        node: (
          <ImagePreview
            src="/projects/terminl/today.png"
            alt="terminl today page with daily queue, XP/level bar, streak, company filters, and badges"
            width={2880}
            height={1800}
            background={TERMINL_BG}
          />
        ),
      },
      {
        id: "03",
        alt: "in-browser code drill with AI review",
        node: (
          <ImagePreview
            src="/projects/terminl/drill.png"
            alt="terminl drill page with problem statement, in-browser code editor, run, and AI code review"
            width={2880}
            height={1800}
            background={TERMINL_BG}
          />
        ),
      },
      {
        id: "04",
        alt: "animated pattern walkthrough",
        node: (
          <ImagePreview
            src="/projects/terminl/explain.png"
            alt="terminl explain page with an AI walkthrough: core intuition and step-by-step trace"
            width={2880}
            height={1800}
            background={TERMINL_BG}
          />
        ),
      },
    ],
  },
  {
    id: "caat",
    brand: "caat",
    subtitle: "Application tracker for students heading to university overseas",
    category: "in-house",
    description:
      "A college application platform where students track every deadline, essay, scholarship, and document, all in one place.",
    detail: [
      "I applied to universities overseas a few years back as an international student. Every school wanted different exams, essays, forms, and evidence. I was juggling spreadsheets, Google Docs, Drive folders, and a group chat with friends doing the same thing. None of it talked to anything else. CAAT started because that mess shouldn't be the price of studying abroad.",
      "So we built one place to keep all of it. You search 10,000+ universities, add your shortlist, and the tracker holds every deadline, requirement, and document. The Essay Workshop walks you through prompts and saves drafts. The Scholarship Finder surfaces matches. The Resume Builder uses templates admissions offices expect. Transcripts and rec letters sit in encrypted storage. A community feed lets students compare notes on results, scores, and what worked. International students shouldn't need a project manager to apply to college.",
    ],
    preview: caatPreview,
    liveUrl: "https://www.mycaat.com",
    liveLabel: "mycaat.com",
    legalLinks: [
      { label: "Privacy Policy", href: "https://www.mycaat.com/privacy" },
      { label: "Terms of Service", href: "https://www.mycaat.com/terms" },
      { label: "Support", href: "https://www.mycaat.com/contact" },
    ],
    gallery: [
      {
        id: "01",
        alt: "product demo video",
        // Click-to-play YouTube walkthrough ("CAAT Product Demo"). The node is
        // a static poster used as a fallback; the modal renders the player from
        // `video` when this slot is active.
        node: (
          <ImagePreview
            src="/projects/caat/demo-poster.jpg"
            alt="caat product demo video"
            width={1280}
            height={720}
            background="#000000"
          />
        ),
        video: {
          youtubeId: "ESIc6o3kMpk",
          poster: "/projects/caat/demo-poster.jpg",
        },
      },
      {
        id: "02",
        alt: "dashboard with widget grid",
        node: (
          <ImagePreview
            src="/projects/caat/dashboard.png"
            alt="caat dashboard with application readiness, to-do list, and widget grid"
            width={1247}
            height={701}
          />
        ),
      },
      {
        id: "03",
        alt: "essay workshop with prompts and tips",
        node: (
          <ImagePreview
            src="/projects/caat/essay-workshop.png"
            alt="caat essay workshop with prompts sidebar and response editor"
            width={1112}
            height={626}
          />
        ),
      },
      {
        id: "04",
        alt: "resume builder with live preview",
        node: (
          <ImagePreview
            src="/projects/caat/resume-builder.png"
            alt="caat resume builder with section editor and live A4 preview"
            width={1264}
            height={711}
          />
        ),
      },
    ],
  },
  {
    id: "moup",
    brand: "moup",
    subtitle: "Film ranking app that swaps star ratings for head-to-head picks",
    category: "in-house",
    description:
      "Movies Ordered Using Pairwise. A film ranking app that replaces broken star ratings with head-to-head comparisons. Pick this or that, and build an ordered list of your favourites.",
    detail: [
      "It started with a friend calling me out for never giving things ratings. We'd be talking about a film or a show and I'd just say whether I liked it or not. My defence was that 1-10 is inherently flawed. Tell someone a restaurant was a 6/10 and the first thing they ask is 'what was wrong with it?' Somewhere along the way 7/10 became socially accepted as average, which leaves 8-9-10 as the only real band to rank the stuff you actually like. Two films on the same number can also feel completely different. The digit just flattens what made each one good. What pulled me out of that loop was thinking about ranking in competitive games. Chess, Counter-Strike, League of Legends. Ranks there aren't assigned. They're earned through head-to-head results.",
      "moup is what happens when you point that idea at film and replace 1-10 with one question: do you like this or that more? Search any title, log it, add to a watchlist, then keep running those quick gut calls. The ordered list of your favourites drops out the bottom. The first version is something we're genuinely happy with. Next on the roadmap is Letterboxd import. Most film people already have years of ratings sitting there, and asking them to start from zero is a real barrier. The goal isn't max users. If you've got a minute, the live demo's on the landing page.",
    ],
    preview: moupPreview,
    liveUrl: "https://moup.app",
    liveLabel: "moup.app",
    gallery: [
      { id: "01", alt: "main preview", node: moupPreview },
      {
        id: "02",
        alt: "search and browse view with movie grid",
        node: (
          <ImagePreview
            src="/projects/moup/search.png"
            alt="moup search page with movie grid, masthead, search bar, and floating bottom nav"
            width={2000}
            height={1051}
            background="#0A0A0B"
          />
        ),
      },
      {
        id: "03",
        alt: "pairwise comparison view with two film posters",
        node: (
          <ImagePreview
            src="/projects/moup/pairwise.png"
            alt="moup pairwise page asking the user to choose between Malena and Send Help"
            width={2000}
            height={1054}
            background="#0A0A0B"
          />
        ),
      },
      {
        id: "04",
        alt: "ranked list of films from pairwise results",
        node: (
          <ImagePreview
            src="/projects/moup/rankings.png"
            alt="moup rankings page with The Super Mario Galaxy Movie, Malena, Swapped, Send Help, and Apex ordered top to bottom"
            width={2000}
            height={1056}
            background="#0A0A0B"
          />
        ),
      },
    ],
  },
  {
    id: "volleytube",
    brand: "volleytube",
    subtitle: "Match results, clips and player profiles for Sydney volleyball",
    category: "in-house",
    description:
      "A community sports app for Sydney volleyball: match results, video clips, and player profiles across the PVL, SVL, and YSVL leagues.",
    detail: [
      "Sydney volleyball has always had a scattered results problem. Scores from PVL, SVL, and YSVL matches live on the Volleyball NSW website, which works fine for standings but nothing social builds up around it. No clips, no comments, no way to follow players or see what's happening in other leagues without hunting for it.",
      "VolleyTube pulls live results directly from Volleyball NSW, set by set, as matches finish across the weekend. Around that data sits everything social: comments on matches and videos, short clips uploaded courtside to each game's clips tab, full-match recordings shared as YouTube links, player profiles with positions and reach stats, and a home feed that surfaces your next match and activity from people you follow.",
      "If you're rostered for a Premier Men's match Saturday night, it'll be in your feed. If you want to see what happened in SVL Reserve Women while you were playing, it's a tap away. Built by Sydney volleyball players, free on iOS.",
    ],
    preview: volleytubePreview,
    liveUrl: "https://apps.apple.com/au/app/volleytube/id6773233438",
    liveLabel: "Download on the App Store",
    legalLinks: [
      { label: "Privacy Policy", href: "/volleytube/privacy" },
      { label: "Terms of Service", href: "/volleytube/terms" },
      { label: "Support", href: "/volleytube/support" },
    ],
    gallery: [
      {
        id: "01",
        alt: "VolleyTube demo video",
        // Self-hosted ~47s product demo. Stage uses VideoStage; thumbnail uses
        // the poster + play badge. `node` is an unused static fallback.
        node: (
          <ImagePreview
            src="/volleytube/demo-poster.jpg"
            alt="VolleyTube demo video"
            width={1920}
            height={1080}
            background="#000000"
          />
        ),
        video: {
          src: "/volleytube/demo.mp4",
          poster: "/volleytube/demo-poster.jpg",
        },
      },
      {
        id: "02",
        alt: "home, results, and PVL Premier Men",
        node: (
          <PhoneShowcase
            phones={[vtScreens.home, vtScreens.leagues, vtScreens.pvlMen]}
          />
        ),
      },
      {
        id: "03",
        alt: "match detail and match clips",
        node: (
          <PhoneShowcase phones={[vtScreens.matchDetail, vtScreens.matchVideos]} />
        ),
      },
      {
        id: "04",
        alt: "video comments and the videos feed",
        node: (
          <PhoneShowcase phones={[vtScreens.videoComments, vtScreens.videos]} />
        ),
      },
      {
        id: "05",
        alt: "search, saved, and the ladder",
        node: (
          <PhoneShowcase
            phones={[vtScreens.search, vtScreens.saved, vtScreens.ladder]}
          />
        ),
      },
    ],
  },
  {
    id: "provolley",
    brand: "ProVolley",
    subtitle: "Website for one of Sydney's most reputable volleyball clubs",
    category: "client work",
    description:
      "One of Sydney's most reputable volleyball clubs, with players who have gone on to the Volleyroos, professional contracts and college programs overseas.",
    // Achievements are from the club's own accomplishments and news pages
    // (Dec 2026). Longer write-up parked in docs/copy/provolley-writeup.md.
    detail: [
      "ProVolley Academy is one of Sydney's most reputable volleyball clubs, with men's and women's teams in the Premier Volleyball League and coaches accredited by Volleyball Australia.",
      "Its players have gone on to the Volleyroos, junior Australian teams, professional contracts and college programs overseas. In 2026, five were named in the NSW Phoenix women's squad for the Australian Volleyball Super League.",
      "We rebuilt the website to match that standing. Ladders and results come straight from Volleyball NSW, so each team's page shows its real season record. Live at provolley.com.au since September 2026.",
    ],
    preview: provolleyPreview,
    liveUrl: "https://provolley.com.au",
    liveLabel: "provolley.com.au",
    back: {
      picture: "/projects/provolley/back.webp",
      phone: "/projects/provolley/back-phone.webp",
      alt: "ProVolley Women's Premier team page with its season record",
      run: "https://provolley.com.au/teams/women-s-premier",
    },
    gallery: [
      { id: "01", alt: "ProVolley home page on desktop and phone", node: provolleyPreview },
      {
        id: "02",
        alt: "home, team and events pages on phones",
        node: (
          <ImagePreview
            src="/projects/provolley/mobile.jpg"
            alt="ProVolley on three phones: the Elevate your game home page, the Women's Premier team page with season record cards, and the events calendar"
            width={2560}
            height={1600}
            background={SHOWCASE_BG}
          />
        ),
      },
      {
        id: "03",
        alt: "team page with season record",
        node: (
          <ImagePreview
            src="/projects/provolley/desktop-team.jpg"
            alt="ProVolley Women's Premier team page on desktop with season record cards: 13 played, 12 wins, 1 loss, 92% win rate, 37 points"
            width={2560}
            height={1600}
            background={SHOWCASE_BG}
          />
        ),
      },
      {
        id: "04",
        alt: "team rankings and statistics",
        node: (
          <ImagePreview
            src="/projects/provolley/desktop-rankings.jpg"
            alt="ProVolley team rankings and statistics table on desktop with played, wins, losses, win rate, points and ladder position for every team"
            width={2560}
            height={1600}
            background={SHOWCASE_BG}
          />
        ),
      },
    ],
  },
  {
    id: "welcome-blossom",
    brand: "Welcome Blossom",
    subtitle: "Website for a family florist in Sydney with same-day delivery",
    category: "client work",
    description:
      "A family florist on Penshurst St, Sydney: weddings, funerals, birthdays and events, with same-day delivery around St George.",
    detail: ["Live at welcomeblossom.com.au since September 2026."],
    preview: welcomeBlossomPreview,
    liveUrl: "https://welcomeblossom.com.au",
    liveLabel: "welcomeblossom.com.au",
    gallery: [
      { id: "01", alt: "Welcome Blossom home page on desktop and phone", node: welcomeBlossomPreview },
      {
        id: "02",
        alt: "home, gallery and services pages on phones",
        node: (
          <ImagePreview
            src="/projects/welcome-blossom/mobile.jpg"
            alt="Welcome Blossom on three phones: the floral home page, the From the shop gallery and the services page"
            width={2560}
            height={1600}
            background={SHOWCASE_BG}
          />
        ),
      },
      {
        id: "03",
        alt: "gallery of recent arrangements",
        node: (
          <ImagePreview
            src="/projects/welcome-blossom/desktop-gallery.jpg"
            alt="Welcome Blossom gallery page on desktop, recent arrangements from the shop in torn-paper frames"
            width={2560}
            height={1600}
            background={SHOWCASE_BG}
          />
        ),
      },
      {
        id: "04",
        alt: "contact page with enquiry form",
        node: (
          <ImagePreview
            src="/projects/welcome-blossom/desktop-contact.jpg"
            alt="Welcome Blossom contact page on desktop with shop details, opening hours card and the enquiry form"
            width={2560}
            height={1600}
            background={SHOWCASE_BG}
          />
        ),
      },
    ],
  },
  {
    id: "innerwest",
    brand: "Inner West Volley",
    subtitle: "Website for ProVolley's inclusive Inner West volleyball club",
    category: "client work",
    description:
      "Sydney's Inner West volleyball club, inclusive indoor and beach volleyball for juniors through to seniors.",
    detail: [
      "ProVolley's Inner West club: inclusive indoor and beach volleyball for juniors through to seniors. Live at innerwestvolley.com.au since September 2026.",
    ],
    preview: innerwestPreview,
    liveUrl: "https://innerwestvolley.com.au",
    liveLabel: "innerwestvolley.com.au",
    gallery: [
      { id: "01", alt: "Inner West Volley home page on desktop and phone", node: innerwestPreview },
      {
        id: "02",
        alt: "home, programs and teams pages on phones",
        node: (
          <ImagePreview
            src="/projects/innerwest/mobile.jpg"
            alt="Inner West Volley on three phones: the Your favourite volleyball club in Sydney home page, the programs page and the teams page"
            width={2560}
            height={1600}
            background={SHOWCASE_BG}
          />
        ),
      },
      {
        id: "03",
        alt: "teams page with season records",
        node: (
          <ImagePreview
            src="/projects/innerwest/desktop-teams.jpg"
            alt="Inner West Volley teams page on desktop, with each team's season record fed from Volleyball NSW"
            width={2560}
            height={1600}
            background={SHOWCASE_BG}
          />
        ),
      },
      {
        id: "04",
        alt: "events calendar",
        node: (
          <ImagePreview
            src="/projects/innerwest/events.jpg"
            alt="Inner West Volley events page with the club calendar and upcoming sessions"
            width={2560}
            height={1600}
            background="#ffffff"
          />
        ),
      },
    ],
  },
  {
    id: "laniel-studio",
    // Shelved 29 Dec 2026: the design is in the portfolio examples now.
    archived: true,
    brand: "Laniel Studio",
    subtitle: "Portfolio website concept for a Sydney photographer",
    category: "concept",
    description: "One open canvas of photos to drag around, zoom and filter by subject. The images are placeholder stock photos for now.",
    preview: lanielStudioPreview,
    liveUrl: "https://lanielstudio.vercel.app",
    liveLabel: "lanielstudio.vercel.app",
    gallery: [{ id: "01", alt: "Laniel Studio name card surrounded by photos", node: lanielStudioPreview }],
  },
  {
    // Temporary, added 29 Dec 2026. To take it down, set `archived: true`.
    id: "portfolio-examples",
    brand: "Portfolio Website Design",
    subtitle: "Personal websites for any creative idea you can dream up",
    category: "in-house",
    description: "Portfolio and personal websites for artists, designers, musicians, writers, makers and anyone with something to show. Open a few designs and try them, then bring your own idea: anything creative can be done.",
    preview: portfolioExamplesPreview,
    liveUrl: "https://purpl-portfolio.vercel.app",
    liveLabel: "purpl-portfolio.vercel.app",
    opensLive: true,
    gallery: [{ id: "01", alt: "portfolio website designs", node: portfolioExamplesPreview }],
  },
  {
    id: "beta-one",
    brand: "Beta One",
    // Not commissioned by the gym, so every card says it is unofficial.
    subtitle: "Unofficial website concept for a Sydney bouldering gym",
    category: "concept",
    description: "A self-initiated concept, not affiliated with Beta One.",
    preview: betaOnePreview,
    liveUrl: "https://beta-one-ten.vercel.app",
    liveLabel: "beta-one-ten.vercel.app",
    gallery: [
      { id: "01", alt: "Beta One website concept on desktop and phone", node: betaOnePreview },
      {
        id: "02",
        alt: "website walkthrough",
        node: (
          <ImagePreview
            src="/projects/beta-one/walkthrough-poster.jpg"
            alt="The Beta One home page in a desktop browser, with a 3D model of the gym beside the heading Come hang"
            width={1440}
            height={900}
            background="#e5e2da"
          />
        ),
        video: {
          src: "/projects/beta-one/walkthrough.mp4",
          poster: "/projects/beta-one/walkthrough-poster.jpg",
          loop: true,
          background: "#e5e2da",
        },
      },
    ],
  },
  {
    id: "prosporter",
    brand: "ProSporter",
    subtitle: "Shopify migration and custom storefront for a volleyball store",
    category: "client work",
    description:
      "An Australian volleyball store, migrated from WordPress and WooCommerce to Shopify, with a headless Next.js storefront built from scratch.",
    detail: [
      "An Australian online volleyball store for indoor and beach apparel and gear. Live at prosporter.com.au since September 2026.",
      { heading: "Platform migration" },
      "Moved the store off WordPress and WooCommerce onto Shopify using a Python migration pipeline: extract, normalise, load through the Shopify Admin API, then reconcile counts against the source. 150+ products, 700+ variants, inventory, collections, pages, blog posts, SEO metadata and customer accounts came across; historical orders went to a separate archive.",
      "A 370-URL redirect map points legacy product, category and post links to their new pages.",
      { heading: "Headless storefront" },
      "Responsiveness was the old site's biggest weakness, so the new storefront was designed mobile-first. Built from scratch in Next.js on Shopify's Storefront and Cart APIs, with Shopify-hosted checkout. Custom collection filtering, search, cart drawer and blog, kept in sync by signed Shopify webhooks. Scored 98 on mobile Lighthouse in pre-launch testing.",
    ],
    preview: prosporterPreview,
    liveUrl: "https://prosporter.com.au",
    liveLabel: "prosporter.com.au",
    back: {
      facts: ["150+ products, 700+ variants", "370-URL redirect map", "98 on mobile Lighthouse in pre-launch testing"],
    },
    gallery: [
      { id: "01", alt: "ProSporter home page on desktop and phone", node: prosporterPreview },
      {
        id: "02",
        alt: "home, collection and product pages on phones",
        node: (
          <ImagePreview
            src="/projects/prosporter/mobile.jpg"
            alt="ProSporter on three phones: the Play in your colours home page, the jerseys collection with filters, and a jersey product page"
            width={2560}
            height={1600}
            background={SHOWCASE_BG}
          />
        ),
      },
      {
        id: "03",
        alt: "collection page with filters",
        node: (
          <ImagePreview
            src="/projects/prosporter/desktop-jerseys.jpg"
            alt="ProSporter jerseys collection on desktop, with availability, gender, colour, size and price filters beside the product grid"
            width={2560}
            height={1600}
            background={SHOWCASE_BG}
          />
        ),
      },
      {
        id: "04",
        alt: "product page with sizes and colour",
        node: (
          <ImagePreview
            src="/projects/prosporter/desktop-product.jpg"
            alt="ProSporter product page for the Carrum Downs Royals away jersey: image, price, size and colour pickers and product details"
            width={2560}
            height={1600}
            background={SHOWCASE_BG}
          />
        ),
      },
    ],
  },
  {
    id: "lunch-dossier",
    brand: "the lunch dossier",
    subtitle: "Team lunch picker that remembers everywhere you've eaten",
    category: "in-house",
    description:
      "A small dossier for the team-lunch ritual: rotate who picks, run quick votes, and keep an honest archive of where your team has eaten.",
    detail: [
      "A lot of offices do free team lunches, and it sounds great until you actually try to run one. Someone has to pick the place, half the team's been there twice, somebody mentions burgers, somebody else groans, and forty minutes later you're still in the kitchen scrolling Maps. We kept having the same argument. Worse, by the third month nobody could remember whether we'd already been to that pho place around the corner or just talked about going. The free part stops feeling free when the decision tax keeps eating into the lunch hour.",
      "The Lunch Dossier is built around one idea: the office, the walkable restaurants around it, and a clean record of every team lunch you've had. Set one lunch day or set five and the rotation adapts. The desk shows what's left in the cycle, who's on duty, and quick filters for cuisine, distance, and what's open at lunchtime. There's a small roulette for the days nobody wants to decide. Each lunch day gets its own issue, published like a tiny newspaper, which turns the ritual into something the team actually looks forward to instead of admin. By the end of the cycle every walkable place has had its turn and it starts over. Free lunches go back to feeling free.",
    ],
    preview: lunchDossierPreview,
    liveUrl: "https://the-lunch-dossier.vercel.app",
    liveLabel: "the-lunch-dossier.vercel.app",
    legalLinks: [
      { label: "Privacy Policy", href: "https://the-lunch-dossier.vercel.app/privacy" },
      { label: "Terms of Service", href: "https://the-lunch-dossier.vercel.app/terms" },
      { label: "Support", href: "https://the-lunch-dossier.vercel.app/support" },
    ],
    gallery: [
      { id: "01", alt: "main preview", node: lunchDossierPreview },
      {
        id: "02",
        alt: "front page with cycle stats and this-week diary",
        node: (
          <ImagePreview
            src="/projects/lunch-dossier/main.png"
            alt="lunch dossier front page with masthead, cycle stats, and within-the-radius list"
            width={1500}
            height={938}
            background="#F0E9D8"
          />
        ),
      },
      {
        id: "03",
        alt: "standing orders page with masthead config and members section",
        node: (
          <ImagePreview
            src="/projects/lunch-dossier/standing-orders.png"
            alt="lunch dossier standing orders page with masthead, lunch days, rotation cadence, and members & invitations"
            width={1500}
            height={938}
            background="#F0E9D8"
          />
        ),
      },
      {
        id: "04",
        alt: "the selection page with roulette pick and filterable candidates list",
        node: (
          <ImagePreview
            src="/projects/lunch-dossier/the-selection.png"
            alt="lunch dossier the selection page with roulette draw, cuisine filters, and ranked candidate list"
            width={1500}
            height={938}
            background="#F0E9D8"
          />
        ),
      },
    ],
  },
  {
    id: "maxe",
    brand: "MAXe Website",
    subtitle: "3D marketing website for MAXe, a modular shelving system",
    category: "client work",
    description:
      "One modular shelving system for shop floors, stockrooms, garages and walk-in wardrobes, built around 40 mm slotted posts.",
    detail: [
      "Live at maxe.com.au.",
      { heading: "3D and rendering" },
      "MAXe's Revit and CAD files became a library of 3D parts, shared by the website and the Visualiser. The shelving you see is the real system, down to the slots in the posts.",
      "The home page film and the nine spaces are our own renders, made from those same parts.",
    ],
    archived: !MAXE_NAMED,
    preview: maxePreview,
    liveUrl: "https://maxe.com.au",
    liveLabel: "maxe.com.au",
    gallery: [
      {
        id: "01",
        alt: "home page animation",
        node: (
          <ImagePreview
            src="/projects/maxe/home-poster.jpg"
            alt="MAXe home page, a crate opening and its parts assembling into a stocked garage wall"
            width={1440}
            height={900}
            background={MAXE_PAGE_BG}
          />
        ),
        video: {
          src: "/projects/maxe/home.mp4",
          poster: "/projects/maxe/home-poster.jpg",
          loop: true,
        },
      },
      {
        id: "02",
        alt: "workwear space animation",
        node: (
          <ImagePreview
            src="/projects/maxe/workwear-poster.jpg"
            alt="MAXe workwear page, an empty room filling with a trade wall of hi-vis vests, boots and safety gear"
            width={1440}
            height={900}
            background={MAXE_PAGE_BG}
          />
        ),
        video: {
          src: "/projects/maxe/workwear.mp4",
          poster: "/projects/maxe/workwear-poster.jpg",
          loop: true,
        },
      },
      {
        id: "03",
        alt: "home page scroll",
        node: (
          <ImagePreview
            src="/projects/maxe/home-scroll-poster.jpg"
            alt="MAXe home page, scrolling from the hero through the spaces, how it works, the parts list and the measured drawings"
            width={1440}
            height={900}
            background={MAXE_PAGE_BG}
          />
        ),
        video: {
          src: "/projects/maxe/home-scroll.mp4",
          poster: "/projects/maxe/home-scroll-poster.jpg",
          loop: true,
        },
      },
      {
        id: "04",
        alt: "workwear page scroll",
        node: (
          <ImagePreview
            src="/projects/maxe/workwear-scroll-poster.jpg"
            alt="MAXe workwear page, scrolling through the spiral-bound catalogue to a trade wall that clears shelf by shelf"
            width={1440}
            height={900}
            background={MAXE_PAGE_BG}
          />
        ),
        video: {
          src: "/projects/maxe/workwear-scroll.mp4",
          poster: "/projects/maxe/workwear-scroll-poster.jpg",
          loop: true,
        },
      },
      {
        id: "05",
        alt: "parts filters",
        node: (
          <ImagePreview
            src="/projects/maxe/parts-filters-poster.jpg"
            alt="MAXe parts page, stepping through the category and finish filters"
            width={1440}
            height={900}
            background={MAXE_PAGE_BG}
          />
        ),
        video: {
          src: "/projects/maxe/parts-filters.mp4",
          poster: "/projects/maxe/parts-filters-poster.jpg",
          loop: true,
        },
      },
    ],
  },
  {
    id: "3d-rendering",
    brand: "3D Render Studio",
    subtitle: "Photorealistic 3D renders and film of your product, made to order",
    category: "client work",
    description:
      "We build your product in 3D and deliver finished photorealistic images and film, ready for your website, catalogue and ads.",
    detail: [
      "We create photorealistic 3D renders of your product and hand them over finished: styled scenes, clean studio shots and film, ready for your website, catalogue and ads.",
      "You choose the space, the styling and the light. There's no set to build or photoshoot to book, and a new colour or a new room is another render, not another shoot.",
      { heading: "What we made for MAXe" },
      "MAXe's Revit and CAD files became a library of 3D parts. From it we styled and rendered nine spaces, from a brick garage to a pharmacy, each with its own room, stock and light.",
      "The home page film is a 142-second loop: a crate opens, the parts lift out and assemble in the order an installer would fit them, then it all packs away for the next space. We rendered it frame by frame in Blender, 4,272 frames in all.",
      { heading: "For your product" },
      "Send us a 3D model or technical drawings and tell us where you want to see it. We build the scene, render it and deliver the final images and film. The same model can go on to power an interactive planner.",
    ],
    archived: !MAXE_NAMED,
    preview: renderingPreview,
    liveUrl: "https://maxe.com.au",
    liveLabel: "maxe.com.au",
    gallery: [
      {
        id: "01",
        alt: "sports shop",
        stage: "light",
        node: (
          <ImagePreview
            src="/projects/3d-rendering/sports.jpg"
            alt="3D render of a sports shop with a full wall of shoe boxes, jerseys and gear, a bench and evening light"
            width={2400}
            height={1350}
            background={RENDER_BG}
          />
        ),
      },
      {
        id: "02",
        alt: "pharmacy",
        node: (
          <ImagePreview
            src="/projects/3d-rendering/pharmacy-shop.jpg"
            alt="3D render of a pharmacy with a stocked white shelving island in front of the prescriptions counter"
            width={1600}
            height={1066}
            background={RENDER_BG}
          />
        ),
      },
      {
        id: "03",
        alt: "walk-in wardrobe",
        node: (
          <ImagePreview
            src="/projects/3d-rendering/wardrobe.jpg"
            alt="3D render of a corner walk-in wardrobe with hanging clothes, folded linen and a stool in window light"
            width={2400}
            height={1600}
            background={RENDER_BG}
          />
        ),
      },
      {
        id: "04",
        alt: "exhibition",
        node: (
          <ImagePreview
            src="/projects/3d-rendering/exhibition.jpg"
            alt="3D render of an exhibition stand with a made bed, towel displays and shelves of bedding"
            width={2400}
            height={1350}
            background={RENDER_BG}
          />
        ),
      },
      {
        id: "05",
        alt: "exhibition, along the shelves",
        node: (
          <ImagePreview
            src="/projects/3d-rendering/exhibition-shelves.jpg"
            alt="3D render of the exhibition stand seen along its bedding shelves towards the bed"
            width={2400}
            height={1350}
            background={RENDER_BG}
          />
        ),
      },
      {
        id: "06",
        alt: "workwear store",
        node: (
          <ImagePreview
            src="/projects/3d-rendering/workwear.jpg"
            alt="3D render of a workwear store wall with hi-vis shirts, boots and hard hats on black panels"
            width={2400}
            height={1600}
            background={RENDER_BG}
          />
        ),
      },
      {
        id: "07",
        alt: "garage",
        node: (
          <ImagePreview
            src="/projects/3d-rendering/garage.jpg"
            alt="3D render of a brick garage with coats, boots and storage boxes on a black mesh wall"
            width={2400}
            height={1350}
            background={RENDER_BG}
          />
        ),
      },
      {
        id: "08",
        alt: "garage, hanging bay",
        node: (
          <ImagePreview
            src="/projects/3d-rendering/garage-hanging.jpg"
            alt="3D render of the garage hanging bay up close, with raincoats, rope, an orange lead and gumboots"
            width={2400}
            height={1350}
            background={RENDER_BG}
          />
        ),
      },
      {
        id: "09",
        alt: "office stockroom",
        node: (
          <ImagePreview
            src="/projects/3d-rendering/stockroom.jpg"
            alt="3D render of a dark green office stockroom with archive boxes and folders on oak shelves"
            width={2400}
            height={1350}
            background={RENDER_BG}
          />
        ),
      },
      {
        id: "10",
        alt: "sports shop, apparel run",
        node: (
          <ImagePreview
            src="/projects/3d-rendering/sports-apparel.jpg"
            alt="3D render of the sports shop from the other side, along the hanging shirts and shoe boxes"
            width={2400}
            height={1350}
            background={RENDER_BG}
          />
        ),
      },
      {
        id: "11",
        alt: "plant shop",
        node: (
          <ImagePreview
            src="/projects/3d-rendering/plants.jpg"
            alt="3D render of a plant display with potted greenery on white shelves in strong sunlight"
            width={800}
            height={1000}
            background={RENDER_BG}
          />
        ),
      },
      {
        id: "12",
        alt: "pantry and laundry",
        node: (
          <ImagePreview
            src="/projects/3d-rendering/pantry.jpg"
            alt="3D render of a home pantry with jars, bottles and folded towels on oak shelves"
            width={800}
            height={1200}
            background={RENDER_BG}
          />
        ),
      },
    ],
  },
  {
    id: "maxe-visualiser",
    brand: "MAXe Visualiser",
    subtitle: "Browser-based 3D sandbox planner for the MAXe system",
    category: "client work",
    description:
      "Start from an empty room, a starter bay or a ready-made layout, configure every shelf and rail, then export the parts list.",
    detail: [
      "Live at visualiser.maxe.com.au.",
      "Spaces on maxe.com.au open here as ready-made layouts you can change bay by bay.",
    ],
    archived: !MAXE_NAMED,
    preview: maxeVisualiserPreview,
    liveUrl: "https://visualiser.maxe.com.au",
    liveLabel: "visualiser.maxe.com.au",
    back: {
      picture: "/projects/maxe-visualiser/back.webp",
      alt: "MAXe Visualiser open on a boutique wall with shelves and hangrails",
      // One of maxe.com.au's own ready-made layouts. This page sets it up, then opens the planner.
      run: "https://visualiser.maxe.com.au/seed.html?layout=fashion-boutique-wall",
      runLoads: 2,
      // The planner needs a mouse and a wide window.
      from: 1024,
    },
    gallery: [
      {
        id: "01",
        alt: "fixture editor",
        node: (
          <ImagePreview
            src="/projects/maxe-visualiser/fixture-editor.jpg"
            alt="MAXe Visualiser, a two-bay wall selected in the 3D room with its shelves and hangrail listed in the editor beside it"
            width={2560}
            height={1600}
            background={MAXE_VISUALISER_BG}
          />
        ),
      },
      {
        id: "02",
        alt: "full store",
        node: (
          <ImagePreview
            src="/projects/maxe-visualiser/full-store.jpg"
            alt="MAXe Visualiser, a whole demo store in 3D with fixtures along three walls and two islands on the floor"
            width={2560}
            height={1600}
            background={MAXE_VISUALISER_BG}
          />
        ),
      },
      {
        id: "03",
        alt: "bird's-eye view",
        node: (
          <ImagePreview
            src="/projects/maxe-visualiser/birds-eye.jpg"
            alt="MAXe Visualiser, the same demo store seen from directly above"
            width={2560}
            height={1600}
            background={MAXE_VISUALISER_BG}
          />
        ),
      },
      {
        id: "04",
        alt: "build menu",
        node: (
          <ImagePreview
            src="/projects/maxe-visualiser/build-menu.jpg"
            alt="MAXe Visualiser build menu, with shelves and rails to add to the front of the selected bay"
            width={2560}
            height={1600}
            background={MAXE_VISUALISER_BG}
          />
        ),
      },
      {
        id: "05",
        alt: "parts list and export",
        node: (
          <ImagePreview
            src="/projects/maxe-visualiser/parts-export.jpg"
            alt="MAXe Visualiser parts list for the whole store, 427 parts, with CSV, print and email options"
            width={2560}
            height={1600}
            background={MAXE_VISUALISER_BG}
          />
        ),
      },
      // Filmed at MAXe. The file in /public is already cropped and blurred:
      // the customer's details, browser tabs and desk notes are not in it.
      // Never commit the original footage.
      {
        id: "06",
        alt: "in use at MAXe",
        node: (
          <ImagePreview
            src="/projects/maxe-visualiser/in-showroom-poster.jpg"
            alt="The MAXe Visualiser open on a monitor at MAXe, showing a whole store built from its technical drawing"
            width={864}
            height={960}
            background={MAXE_VISUALISER_BG}
          />
        ),
        video: {
          src: "/projects/maxe-visualiser/in-showroom.mp4",
          poster: "/projects/maxe-visualiser/in-showroom-poster.jpg",
          loop: true,
          background: MAXE_VISUALISER_BG,
        },
      },
    ],
  },
  {
    id: "framed",
    brand: "Framed",
    subtitle: "Marketing website for Framed shelving, told as one long 3D walkthrough",
    category: "client work",
    description:
      "A marketing website for MAXe's Framed shelving, built as one unbroken 3D shot. Scroll, and you walk from room to room without a single cut.",
    detail: [
      "Framed is MAXe's new range of modular metal shelving for design-led shops. We built the marketing website that launches it.",
      "The page is one long 3D shot, and scrolling moves the camera. You go through a picture frame into a fashion store, on through homewares, beauty and footwear, under an archway to a bay that comes apart piece by piece, then past the finishes and out to a courtyard. There are no cuts, and it all runs live in the browser.",
      "Every stop sells the product: what it holds, its sizes and finishes, and a button to book a call. Eight rendered shop spaces, from fashion to a cafe, carry the story on. Live at maxe.com.au/framed.",
    ],
    archived: !FRAMED_LIVE,
    preview: framedPreview,
    liveUrl: "https://maxe.com.au/framed",
    liveLabel: "maxe.com.au/framed",
    gallery: [
      {
        id: "00",
        alt: "the whole walkthrough",
        node: (
          <ImagePreview
            src="/projects/framed/walkthrough-poster.jpg"
            alt="Framed home page: a spotlit picture frame looking into a fashion store, beside the headline Whatever you put on it becomes the picture"
            width={1440}
            height={810}
            background="#000000"
          />
        ),
        video: {
          poster: "/projects/framed/walkthrough-poster.jpg",
          src: "/projects/framed/walkthrough.mp4",
          loop: true,
          background: "#000000",
        },
      },
      {
        id: "01",
        alt: "fashion space",
        node: (
          <ImagePreview
            src="/projects/framed/fashion-space.jpg"
            alt="Framed fashion space, an X junction with hangrails on two faces and shelves on the other two"
            width={2560}
            height={1600}
            background={FRAMED_PAGE_BG}
          />
        ),
      },
      {
        id: "02",
        alt: "cafe space",
        node: (
          <ImagePreview
            src="/projects/framed/cafe-space.jpg"
            alt="Framed cafe space page, a retail wall of black frames and oak shelves in the corner behind the counter"
            width={2560}
            height={1600}
            background={FRAMED_PAGE_BG}
          />
        ),
      },
      {
        id: "03",
        alt: "fashion plate",
        node: (
          <ImagePreview
            src="/projects/framed/fashion-plate.jpg"
            alt="Framed plate 02, fashion: Black Sand frames with oak shelves and a centre hangrail"
            width={2560}
            height={1600}
            background={FRAMED_PAGE_BG}
          />
        ),
      },
      {
        id: "04",
        alt: "finishes",
        node: (
          <ImagePreview
            src="/projects/framed/finishes.jpg"
            alt="Framed finishes: Black Sand or White Sand metal, with oak, ply, white or black shelves"
            width={2560}
            height={1600}
            background={FRAMED_PAGE_BG}
          />
        ),
      },
    ],
  },
  {
    // Client work under wraps: keep the client and product unnamed until launch.
    id: "3d-configurator",
    // Retired by the naming switch: the same work now runs as the MAXe and
    // MAXe Visualiser cards below. Kept whole so flipping back is one line.
    archived: MAXE_NAMED,
    brand: "3D configurator + website",
    subtitle: "for modular retail fixtures",
    category: "client work",
    description:
      "A real-time 3D configuration engine and marketing website for a modular retail shelving and accessories system.",
    detail: [
      "A real-time 3D configuration engine and marketing website for a modular retail shelving and accessories system. Currently in development; client details are confidential until launch.",
      { heading: "The configurator" },
      "A browser-based 3D configurator for planning retail fit-outs. Lay out a store floor, build fixtures through a guided wizard and edit them part by part. Each fixture animates together piece by piece, following its real assembly sequence.",
      "Parts are 3D models converted from the manufacturer's CAD files (Revit, IFC and STEP to glTF). Assembly rules taken from the physical system decide what fits where, so layouts follow how the shelving and accessories actually go together.",
      { heading: "The website" },
      "A 3D-led marketing site for the product range. Much of its looping animated footage is rendered in Blender, showing the system in retail settings, with pages for each store type and an enquiry flow for design consultations.",
      "Built with React, three.js and React Three Fiber, and prerendered for search.",
      { heading: "Internal tooling" },
      "A source-linked knowledge base of the physical system, built from photos, teardown measurements and CAD exports, with dimensions tagged as design intent or measured reality. Both apps import their numbers from it, and a small desktop app on top is used to define fixture families and presets and track catalogue coverage.",
    ],
    preview: configuratorPreview,
    gallery: [
      { id: "01", alt: "in progress", node: configuratorPreview },
      {
        id: "02",
        alt: "wireframe sketch beside the first 3D build",
        node: (
          <ImagePreview
            src="/projects/3d-configurator/sketch-to-build.jpg"
            alt="A hand-drawn configurator wireframe on a tablet, held in front of a monitor showing the first 3D build of a shelving bay"
            width={900}
            height={1600}
            background="#e8e6e1"
          />
        ),
      },
      {
        id: "03",
        alt: "the team at work",
        node: (
          <ImagePreview
            src="/projects/3d-configurator/team-at-work.jpg"
            alt="Two purpl developers working through a build on a laptop"
            width={800}
            height={600}
            background="#e8e6e1"
          />
        ),
      },
    ],
  },
  {
    id: "purpl-hq",
    brand: "purpl hq",
    category: "in-house",
    tag: "coming soon",
    // Shelved 16 Sep 2026 while it is still in build.
    archived: true,
    description:
      "A bundle of native desktop productivity tools, powered by your own Claude subscription.",
    detail: [
      "Coming soon. Still in build.",
      "purpl hq is a bundle of native macOS productivity tools that run locally and use your own Claude subscription, so there's no per-message AI bill. The full write-up lands here when purpl hq goes live.",
    ],
    preview: purplHqPreview,
    gallery: comingSoonGallery(purplHqPreview),
  },
];

// Display order for the "our work" gallery. Edit this list to reorder the cards;
// the literal definitions above can stay in any order.
const WORK_ORDER = [
  // The first four lead everywhere: the grid's top row, left to right, with the
  // strongest borders. The tiers are set in gridLayout.ts.
  // "maxe" and "3d-configurator" are the same job under two names. The naming
  // switch keeps exactly one of them in the list. Turning it off also drops
  // "maxe-visualiser" and "3d-rendering", so the tiers in gridLayout.ts need
  // two fewer places.
  "3d-rendering",
  "portfolio-examples",
  "maxe",
  "3d-configurator",
  "maxe-visualiser",
  "framed",
  // The second tier: the grid's second row from the middle out, then the middle
  // of the third.
  "prosporter",
  "laniel-studio",
  "beta-one",
  "provolley",
  "welcome-blossom",
  // The third tier.
  "innerwest",
  "volleytube",
  "moup",
  "caat",
  "lunch-dossier",
  "terminl",
  "purpl-hq",
];

/** Where a project's card goes: its own page, or straight to the live site. */
export function cardLink(project: Project) {
  return project.opensLive && project.liveUrl
    ? { href: project.liveUrl, target: "_blank", rel: "noopener noreferrer", "aria-label": `Open ${project.brand} in a new tab` }
    : { href: `/${project.id}`, scroll: false, "aria-label": `View ${project.brand} project` };
}

/** Every slideshow opens on the project's own thumbnail; the rest follow, renumbered. */
function withThumbnailFirst(project: Project): Project {
  if (project.gallery[0]?.node === project.preview) return project;
  const slides = [{ alt: `${project.brand} main preview`, node: project.preview }, ...project.gallery];
  // A picture that can be played with goes in front of the thumbnail.
  if (UPGRADES.light && project.gallery[0]?.stage) slides.unshift(...slides.splice(1, 1));
  return {
    ...project,
    gallery: slides.map((slide, index) => ({ ...slide, id: String(index + 1).padStart(2, "0") })),
  };
}

/**
 * Everything the site shows: the gallery, the `/<id>` pages and the sitemap all
 * read this list, so an archived project leaves the site in one move. WORK_ORDER
 * above keeps naming the archived ones, so un-archiving restores their position.
 */
export const projects: Project[] = projectsUnordered
  .filter((p) => !p.archived)
  .map(withThumbnailFirst)
  .sort((a, b) => WORK_ORDER.indexOf(a.id) - WORK_ORDER.indexOf(b.id));
