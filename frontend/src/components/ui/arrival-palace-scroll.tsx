import { useCallback, useEffect, useId, useRef, useState } from "react";
import { motion, useReducedMotion, useScroll, useTransform, type Variants } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  Database,
  DoorOpen,
  Search,
  ShieldCheck,
  Volume2,
  VolumeX,
  Wrench,
} from "lucide-react";

/* A slow drive into a courtyard, cut to the wheel, and then the house itself.

   The film does not play. Its playhead is the scroll position, so the camera
   only moves while a hand moves, and stopping halfway through the gate leaves
   you standing in the gate. That is the whole point of scrubbing rather than
   autoplaying: an autoplaying clip runs on its own clock and the words over it
   are guesses about where the picture will be. Here the words and the picture
   share one number, so a line can be tied to the moment the pool opens up and
   it will still be tied to it on a slow phone.

   The number is eased before it reaches the video. A wheel arrives in notches,
   and a playhead glued to it steps from notch to notch; closing an eighth of
   the gap per frame turns the notches into a move. The same eased number
   drives the type, so picture and words travel together instead of the type
   running ahead.

   The film is strong enough to carry most of the drive on its own, so the
   type keeps out of its way. The opening line stands over the grounds for a
   long while; then only film, down towards the gate; a small note at the
   gate; only film and sound through the arch; one statement over the pool,
   gathering a line at a time and then held as a whole; only the water; the
   invitation, held to the end. Where a line is read the camera nearly stops,
   and where nothing is written it travels, so the film does not run at one
   pace: a curve through those points, with no corners, sets how much of it a
   screen of scrolling buys.

   When the last frame is reached the picture keeps coming closer on its
   own, a little and slowly: five and a half percent at most, most of it
   while the frame is already leaving, and a few pixels of lift with it. A
   dolly and a zoom both make the middle of the picture larger, so the eye
   reads the two as one move, and the ending gets its breath without a longer
   film.

   Seeks are asked for in whole frames. The film has 24 of them a second, a
   time between two of them shows nothing new, and asking for it only keeps
   the decoder busy; so the target is rounded to the middle of a frame and a
   seek is only asked for when the scroll has reached another one, and only
   once the previous seek has landed. Every new seek cancels the one in
   flight, and a decoder asked sixty times a second never gets to show a
   frame at all. Nothing is asked for before the browser has read how long
   the film is (readyState 1).

   The files are encoded for this, not for playing: a full picture every
   quarter of a second instead of every second. A decoder can only start from
   a full picture, so every seek first goes back to the last one and works
   forward from there; with one a second that is up to twenty three frames
   of work for every step of the wheel, and the picture stutters behind the
   scroll. The price is size, and a light denoise before encoding pays most
   of it back: the grain the film came with is what costs the bits, and the
   section lays its own grain over the picture anyway.

   The take also repeated nearly every fourth frame over its second half,
   along the pool: played, that passes unseen, but scrubbed slowly the camera
   stood still for one step in four and then jumped to catch up. Those
   repeats are taken out, so every frame moves the camera by about the same
   amount, and the film is 191 frames long instead of 214. Frames were not
   invented to fill the gaps: a scrubbed film can come to rest on any single
   frame, and an interpolated one breaks up at the edges of the arch and
   smears the leaves where it does.

   One animation frame writes everything on the drive: the playhead, the zoom
   on the last frame, the scenes of type, the dusk veil and the arrow in the
   button. Nothing it writes is animated by CSS as well. A CSS animation with
   a fill mode sits above an inline style for ever, so a loop writing
   transform into an element that also has a keyframe entrance writes into a
   property nothing reads any more. The two keyframes in the file therefore
   only touch what the loop never does: the ring inside the button, and the
   inner span of each piece that is already there on arrival.

   The drive does not stop at a hard edge. A frame that simply ends leaves its
   lower border as a straight cut against whatever follows. So the picture
   hands over to the page instead: in the last stretch the near black of the
   two sections below rises into it from underneath, and the sections
   continue on that same black, the way a room goes on after the lights
   outside it are off. While the film runs it is shown at exactly the size
   the frame needs. The take itself is only 1280 wide; the large screens get
   it scaled to 1920 with a sharper filter than a browser uses, which is as
   far as it goes without inventing detail, and every extra percent of zoom
   is still a percent of softness. That is why the zoom at the end is small,
   and the grain above it stays at its own size.

   The sound is off until the switch in the bar is pressed, and is fetched
   only then: birds over the grounds at dusk, the air of the stone arch once
   as the camera passes under it, then the fountain and the water of the long
   pool, the air of the courtyard, crickets low underneath as the evening
   comes on, and now and then a peacock somewhere in the grounds. The files
   are under public/audio/ambient (five loops, four single sounds).

   The palace, the season and every line of copy are invented. */

/* Two sizes of one take, each in two encodes. A wide window gets the 1920
   wide pair, everything else the 1280 wide one, which is plenty for a phone
   and half the download. Within a size the first encode a browser
   understands is the one it loads, so most of them take the smaller file and
   the rest fall through to the one every browser can play. A browser that
   ignores the media condition simply takes the large pair. */
const FILM_WEBM_LARGE = "https://cdn.21st.dev/assets/mirror/34/3498d12907e4dfba681c054a5aaebc46deed0fa51e9cc58adbfd7d96e86c425d.webm";
const FILM_MP4_LARGE = "https://cdn.21st.dev/assets/mirror/8a/8a1a09c935d9e62af10e30c8cdfab2025876d518cd21aad9aea55dfc8fa36566.mp4";
const FILM_WEBM = "https://cdn.21st.dev/assets/mirror/b5/b53eca8efc99193bfbd09e482a9d86aa86b44ddffd5c1be467511364b1a11d9f.webm";
const FILM_MP4 = "https://cdn.21st.dev/assets/mirror/b6/b6a771ced9b5a916301cafa6cef4ba34f59775ebbc70b42f268158c25a08512a.mp4";
const WIDE = "(min-width: 1000px)";
const POSTER = "https://cdn.21st.dev/assets/mirror/d8/d8ed81c5636e431eb2c1417528f68ce48ee2688c45ece4b52814a6892a213060.webp";
/* H.264 first: every phone decodes it in hardware, which is what makes a
   seek land quickly. A browser without it falls through to the WebM. */
const H264_LARGE = 'video/mp4; codecs="avc1.640032"';
const H264 = 'video/mp4; codecs="avc1.64001f"';

const NAV = { brand: "Agentic Ops", number: "/ 01", place: "Support, with a person in charge" };

const STATEMENT = ["You decide", "what goes out,", "and what doesn’t."];

/* The facts of the place belong to the page after the film, not to the
   film: over the picture they read as an interface laid on a scene that
   needs none. Each gets the one sign that says what kind of fact it is, so
   the eye can find the season without reading three labels. */
const FACTS = [
  { title: "Tools", value: "An open MCP server", Icon: Wrench },
  { title: "Memory", value: "Postgres, restart-safe", Icon: Database },
  { title: "Control", value: "Approve, edit or reject", Icon: ShieldCheck },
] as const;

/* Each headline leans on one word in italics: the thing the sentence is
   about. One word, so it reads as emphasis and not as a second typeface. The
   full stop goes with it: an upright stop after an italic letter keeps its
   own side bearing and stands apart from the word. */
const HOUSE = {
  kicker: "The idea",
  title: { before: "Built around one ", italic: "decision." },
  text: "Every reply and every follow-up stops at a person before it goes out. You read it, change it if it isn’t right, and decide. What you decide is recorded, so you can show exactly what happened.",
};

const STAY = {
  kicker: "What it does",
  title: { before: "Three rooms, and one place to ", italic: "decide." },
  cta: "Open the app",
};

/* Stills from the same take, so the rooms below are the rooms the camera just
   drove past rather than a second, brighter set of pictures. */
const ROOMS = [
  {
    image: "https://cdn.21st.dev/assets/mirror/4f/4ff64198d8ab147f39a5ed8e2e9c06b49b01028c61c3d4869eb941dcbd9dcd11.webp",
    alt: "The stone gate house at dusk, the pool visible through its arch",
    Icon: DoorOpen,
    art: "Intake",
    title: "The Gate",
    text: "Tickets arrive here. The copilot reads the ticket and the customer’s history before anything else happens.",
  },
  {
    image: "https://cdn.21st.dev/assets/mirror/41/41184d71781138b8a4df7f3a435e5fd325712e07b477daa3a25573c3218db17a.webp",
    alt: "The long pool between trees, with lit arches at its far end",
    Icon: Search,
    art: "Investigation",
    title: "The Long Pool",
    text: "It checks your policies, cites the articles it used, and drafts a reply. Calm, and on the record.",
  },
  {
    image: "https://cdn.21st.dev/assets/mirror/5c/5c567befff1841e46cfe6ea534d12912237ba32e43a80f4d267e7864e9a3d870.webp",
    alt: "Low sofas under the arcade beside the pool, lanterns lit",
    Icon: ShieldCheck,
    art: "Decision",
    title: "The Courtyard",
    text: "You approve, edit or reject. Rules you switch on can let one kind of reply through, and every decision is logged.",
  },
] as const;

/* When each piece arrives and when it leaves, as a share of the drive.

   Written out rather than computed, because the pacing is the design: the
   opening holds for a sixth of the way; the arrival note stands at the gate
   while the camera all but stops there; the three lines at the pool come in
   one after the other and each stays when the next arrives, then all three
   are held together for a long stretch and leave as one; the close comes in
   over the last of the pool and stays. In between, three stretches carry no
   type at all: the drive down to the gate, the arch, and the water. Every
   exit takes half as long again as the entrance did, so a line is let go of
   rather than pulled away. A generated rhythm would be even, and an even
   rhythm through a camera move that is not even reads as a slideshow.

   The bar and the opening line are there on arrival; their entrance is a
   keyframe on the first load, not a stretch of scroll nobody has made. */
type Beat = { enter: readonly [number, number]; exit: readonly [number, number] };

const SHOWN = [-1, -0.5] as const;
const NEVER = [2, 2] as const;

const BEATS = {
  nav: { enter: SHOWN, exit: NEVER },
  kicker: { enter: SHOWN, exit: [0.16, 0.205] },
  title: { enter: SHOWN, exit: [0.168, 0.22] },
  noteNumber: { enter: [0.315, 0.345], exit: [0.405, 0.45] },
  noteText: { enter: [0.322, 0.355], exit: [0.41, 0.458] },
  row1: { enter: [0.545, 0.57], exit: [0.71, 0.748] },
  row2: { enter: [0.57, 0.595], exit: [0.71, 0.748] },
  row3: { enter: [0.595, 0.62], exit: [0.71, 0.748] },
  brand: { enter: [0.55, 0.575], exit: [0.71, 0.748] },
  kicker2: { enter: [0.845, 0.87], exit: NEVER },
  title2: { enter: [0.852, 0.885], exit: NEVER },
  cta: { enter: [0.875, 0.905], exit: NEVER },
} satisfies Record<string, Beat>;

type Name = keyof typeof BEATS;

/** Frames a second in the film; seeks are asked for in whole frames. */
const FRAME_RATE = 24;
/** Seconds into the take where the camera is held: a frame short of the end,
    because seeking onto the very last one fires `ended`, and some browsers
    then show the first. */
const HALT = 7.89;

/* Scroll progress against film seconds. The flat stretches are where a line
   is read; the steep ones are where the camera travels and nothing is
   written. */
const TRAVEL: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.2, 1.15], // over the grounds, under the opening line
  [0.32, 2.45], // down towards the gate, film only
  [0.44, 2.85], // at the gate, all but still, under the arrival note
  [0.54, 4.1], // through the arch, film and sound only
  [0.74, 5.48], // along the pool, slowly, while the statement gathers and holds
  [0.84, 6.87], // the water and the fountain, film only
  [0.95, HALT], // slowing into the held frame, under the close
];
/** Where the film is held and the zoom takes over. */
const FILM_END = TRAVEL[TRAVEL.length - 1][0];

/* Tangents for a monotone cubic through TRAVEL, worked out once. A straight
   line between the points would change speed with a jolt at every point;
   this keeps the speed continuous and never runs backwards. */
const TANGENTS = (() => {
  const n = TRAVEL.length;
  const d: number[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    d.push((TRAVEL[i + 1][1] - TRAVEL[i][1]) / (TRAVEL[i + 1][0] - TRAVEL[i][0]));
  }
  const m = new Array<number>(n);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i += 1) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i += 1) {
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const q = a * a + b * b;
    if (q > 9) {
      const t = 3 / Math.sqrt(q);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  return m;
})();

/** The film second for a share of the drive. */
const filmTime = (p: number) => {
  if (p >= FILM_END) return HALT;
  let i = 0;
  while (i < TRAVEL.length - 2 && p > TRAVEL[i + 1][0]) i += 1;
  const [x0, y0] = TRAVEL[i];
  const [x1, y1] = TRAVEL[i + 1];
  const h = x1 - x0;
  const t = Math.min(1, Math.max(0, (p - x0) / h));
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * y0 +
    (t3 - 2 * t2 + t) * h * TANGENTS[i] +
    (-2 * t3 + 3 * t2) * y1 +
    (t3 - t2) * h * TANGENTS[i + 1]
  );
};

/** How far the last frame has grown by the time it has left the window, and
    how many pixels it lifts on the way. About a third of it happens while
    the frame still fills the screen, the rest while the page below is
    already coming up over it and hiding the lower half, where the take's own
    resolution would first begin to show. */
const ZOOM = 0.055;
const HUB = 4;

/* A stop less light on the whole picture wherever the type stands in the
   middle. Centred type sits on the brightest part of a symmetrical building:
   the lit arch, the lanterns and their reflections all line up on the axis.
   A patch behind the words would travel with them and read as a fault, so the
   frame loses light evenly instead, the way dusk would. */
const DUSK: (Beat & { coverage: number })[] = [
  { enter: [0.29, 0.33], exit: [0.44, 0.49], coverage: 0.2 },
  { enter: [0.8, 0.87], exit: NEVER, coverage: 0.34 },
];

const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

/** Slow at the end, the way a thing settling into place stops. */
const arrive = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(1 - t, 3));
/** Slow at the start, the way a thing leaving picks up. */
const walk = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** The zoom starts at a pace and slows to a quarter of it, but never to
    nothing: a picture that stops growing while it is still on screen reads
    as a video that has ended, and this one is meant to still be moving when
    it is gone. */
const driveOn = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * (1.6 - 0.6 * t));

/* The sound of the place, off until somebody asks for it. Five loops and a
   handful of single sounds, mixed by the film's own clock, so the birds thin
   out where the walls close in and the fountain and the water come up where
   the camera reaches the pool. The loops are plain buffers, not <audio>
   elements: a buffer loops to the sample, an element leaves a gap at every
   turn. Nothing is fetched before the first click. */
const SOUND = {
  birds: "https://cdn.21st.dev/assets/mirror/7a/7af382ed61b923aa25a9e8440ebb1612f78fc381113433a1584695442f67ee93.mp3",
  fountain: "https://cdn.21st.dev/assets/mirror/6e/6ea75a04a1d2964bee05e6daf24e7553253872305de253c379514d64784c2130.mp3",
  water: "https://cdn.21st.dev/assets/mirror/60/6007a02e1f8e559126c9c8f86f06f63b3a2f57cd1c6dc6ad1a52c0241468892e.mp3",
  room: "https://cdn.21st.dev/assets/mirror/30/309081f512bb443e92c1296013146c579b45334d30ac70ad58e323823c95898f.mp3",
  crickets: "https://cdn.21st.dev/assets/mirror/0a/0a742e7664efd3335d8af4b0cb0c45076f1fee3b460e5da8d4a8a75daed9679e.mp3",
} as const;
const CALLS = ["https://cdn.21st.dev/assets/mirror/1a/1aee8e33751c07a4b1d46d08c0955d4eb7f3f40e705c5caea0e8a8e16ea62518.mp3", "https://cdn.21st.dev/assets/mirror/d4/d4b6bf9be056f8e8516ab1a83c6d5bc733be7a885b83968484685935c32a0f1d.mp3"] as const;
/** A peacock somewhere in the grounds, far off. Rare on purpose: heard once
    it is part of the place, heard every few seconds it is a sound effect. */
const PEACOCK = "https://cdn.21st.dev/assets/mirror/70/7081f15bbc778cb5568df9f2647574fd35c552634804a46f1c5b5045c845e604.mp3";
/** Air moving through the stone arch, once, as the camera passes under it. */
const GATE = "https://cdn.21st.dev/assets/mirror/99/99f7816b647ad80c5f8c189edf9b7a755e054352ddab9715d8ff7315cfcf73f9.mp3";
/** The film second the camera enters the arch. The air takes a second and a
    half to swell, so it peaks while the stone is on both sides. */
const GATE_TIME = 2.8;
/** How loud each loop may get at most. The two waters are the densest and
    the easiest to hear as noise, so they get the least; the pool only lies
    under the fountain. The crickets are a floor under the evening, heard
    when listened for and never before. */
const TIP = { birds: 0.9, fountain: 0.45, water: 0.3, room: 0.75, crickets: 0.32 } as const;

type Track = keyof typeof SOUND;
type Mix = Record<Track, number> & { muffled: number };

type Anlage = {
  set: (m: Mix) => void;
  gate: () => void;
  toggle: (soundOn: boolean) => void;
  setVisible: (yes: boolean) => void;
  close: () => void;
};

/** Where a decoded loop really starts and ends. An mp3 decoder may leave a
    few milliseconds of silence at either end, and a loop that plays them
    stutters once per turn. */
const bounds = (b: AudioBuffer) => {
  const d = b.getChannelData(0);
  let a = 0;
  while (a < Math.min(d.length, 6000) && Math.abs(d[a]) < 1e-4) a += 1;
  let e = d.length - 1;
  while (e > d.length - 6000 && e > a && Math.abs(d[e]) < 1e-4) e -= 1;
  return [a / b.sampleRate, (e + 1) / b.sampleRate] as const;
};

const buildSound = (): Anlage | null => {
  const Ctx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  const ctx = new Ctx();
  const sum = ctx.createGain();
  sum.gain.value = 0;
  sum.connect(ctx.destination);
  // Everything outside goes through one filter, so glass and walls take the
  // top off the birds and the water together.
  const muffled = ctx.createBiquadFilter();
  muffled.type = "lowpass";
  muffled.frequency.value = 16000;
  muffled.Q.value = 0.4;
  muffled.connect(sum);
  const tracks: Record<Track, GainNode> = {
    birds: ctx.createGain(),
    fountain: ctx.createGain(),
    water: ctx.createGain(),
    room: ctx.createGain(),
    crickets: ctx.createGain(),
  };
  tracks.birds.connect(muffled);
  tracks.fountain.connect(muffled);
  tracks.water.connect(muffled);
  tracks.crickets.connect(muffled);
  tracks.room.connect(sum);
  for (const g of Object.values(tracks)) g.gain.value = 0;

  let calls: AudioBuffer[] = [];
  let soundOn = false;
  let onScreen = true;
  let peacock: AudioBuffer | null = null;
  let air: AudioBuffer | null = null;
  let nextCall = 0;
  let nextPeacock = 0;
  let sleep = 0;
  const alt: Mix = { birds: -1, fountain: -1, water: -1, room: -1, crickets: -1, muffled: -1 };

  const loadBuffer = async (url: string) => {
    const reply = await fetch(url);
    return ctx.decodeAudioData(await reply.arrayBuffer());
  };
  void Promise.all([...Object.values(SOUND), ...CALLS, PEACOCK, GATE].map(loadBuffer))
    .then((puffer) => {
      (Object.keys(SOUND) as Track[]).forEach((track, i) => {
        const b = puffer[i];
        const [a, e] = bounds(b);
        const q = ctx.createBufferSource();
        q.buffer = b;
        q.loop = true;
        q.loopStart = a;
        q.loopEnd = e;
        q.connect(tracks[track]);
        // Each loop starts somewhere else, so their turns never line up.
        q.start(0, a + Math.random() * (e - a));
      });
      calls = puffer.slice(Object.keys(SOUND).length, -2);
      peacock = puffer[puffer.length - 2];
      air = puffer[puffer.length - 1];
    })
    .catch(() => {});

  const updateLevel = () => {
    const loud = soundOn && onScreen;
    window.clearTimeout(sleep);
    if (loud && ctx.state !== "running") void ctx.resume();
    sum.gain.setTargetAtTime(loud ? 1 : 0, ctx.currentTime, loud ? 0.6 : 0.2);
    // Once it is quiet the context is put to sleep, so a page left open
    // with the sound switched on costs nothing while it is scrolled away.
    if (!loud) sleep = window.setTimeout(() => void ctx.suspend(), 1200);
  };

  const call = (strength: number, b = calls[Math.floor(Math.random() * calls.length)]) => {
    if (!b) return;
    const q = ctx.createBufferSource();
    q.buffer = b;
    q.playbackRate.value = 0.93 + Math.random() * 0.14;
    const g = ctx.createGain();
    g.gain.value = (0.3 + Math.random() * 0.35) * strength;
    q.connect(g);
    if (typeof ctx.createStereoPanner === "function") {
      const side = ctx.createStereoPanner();
      side.pan.value = (Math.random() * 2 - 1) * 0.75;
      g.connect(side);
      side.connect(muffled);
    } else {
      g.connect(muffled);
    }
    q.start();
  };

  return {
    set(m) {
      if (!soundOn || ctx.state !== "running") return;
      const current = ctx.currentTime;
      for (const track of Object.keys(SOUND) as Track[]) {
        if (Math.abs(m[track] - alt[track]) < 0.01) continue;
        alt[track] = m[track];
        tracks[track].gain.setTargetAtTime(m[track] * TIP[track], current, 0.35);
      }
      if (Math.abs(m.muffled - alt.muffled) >= 0.01) {
        alt.muffled = m.muffled;
        // From open air to behind glass on a log scale, the way it is heard.
        muffled.frequency.setTargetAtTime(16000 * Math.pow(900 / 16000, m.muffled), current, 0.35);
      }
      const clock = performance.now();
      if (calls.length && m.birds > 0.35 && clock > nextCall) {
        if (nextCall) call(m.birds);
        nextCall = clock + 3500 + Math.random() * 6500;
      }
      // Once the courtyard is reached, and never soon after the last one.
      if (peacock && m.fountain > 0.4 && clock > nextPeacock) {
        if (nextPeacock) call(0.55, peacock);
        nextPeacock = clock + 16000 + Math.random() * 20000;
      }
    },
    gate() {
      if (!soundOn || !air || ctx.state !== "running") return;
      // Straight to the sum, past the filter: this is the arch itself.
      const q = ctx.createBufferSource();
      q.buffer = air;
      const g = ctx.createGain();
      g.gain.value = 0.7;
      q.connect(g);
      g.connect(sum);
      q.start();
    },
    toggle(yes) {
      soundOn = yes;
      updateLevel();
    },
    setVisible(yes) {
      onScreen = yes;
      updateLevel();
    },
    close() {
      window.clearTimeout(sleep);
      void ctx.close();
    },
  };
};

/** A piecewise line through [position, value] pairs, eased per piece. */
const curve = (points: readonly (readonly [number, number])[], u: number) => {
  if (u <= points[0][0]) return points[0][1];
  for (let i = 0; i < points.length - 1; i += 1) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    if (u <= x1) return y0 + (y1 - y0) * walk((u - x0) / (x1 - x0));
  }
  return points[points.length - 1][1];
};

/* The mix along the film, in film seconds: evening birds over the grounds,
   thinning as the walls close in; the arch dulls them for the moment the
   camera is under it; the fountain and the pool's water rise as soon as they
   show through the gate and stay, with the courtyard's air beneath them, and
   in the second half the crickets come up under all of it as the light
   goes. */
const KLANG = {
  fountain: [
    [2.5, 0],
    [4, 0.55],
    [5.25, 0.9],
    [7.9, 1],
  ],
  birds: [
    [0, 1],
    [2.65, 0.85],
    [4.4, 0.45],
    [7.9, 0.35],
  ],
  water: [
    [2.2, 0],
    [4, 0.8],
    [5.25, 1],
  ],
  room: [
    [0, 0.15],
    [3.5, 0.2],
    [5.25, 0.55],
  ],
  crickets: [
    [4.4, 0],
    [5.9, 0.7],
    [7.9, 1],
  ],
  muffled: [
    [2.6, 0],
    [3.2, 0.45],
    [3.9, 0],
  ],
} as const;

const STILE = `
.arrival-palace-scroll {
  --aps-grotesk: "Albert Sans", ui-sans-serif, system-ui, sans-serif;
  --aps-serif: "Instrument Serif", ui-serif, Georgia, serif;
  --aps-elfenbein: #f3ebe0;
  --aps-gold: #c9a468;
  --aps-nacht: #0a0705;
  /* The near black the drive hands over to. A neutral grey with the smallest
     lean towards warm, so it sits next to a dusk picture without turning
     brown, and next to ivory type without turning blue. */
  --aps-base: #141312;
  --aps-base-high: #1d1c1a;
  --aps-text-soft: rgba(243, 235, 224, 0.64);
  position: relative;
  width: 100%;
  background: var(--aps-base);
  color: var(--aps-elfenbein);
  font-family: var(--aps-grotesk);
  /* The grain is layered over everything inside; this keeps its layer from
     reaching into the page around the section. */
  isolation: isolate;
}
.arrival-palace-scroll *,
.arrival-palace-scroll *::before,
.arrival-palace-scroll *::after { box-sizing: border-box; }

/* The stretch of page the drive is scrubbed along. Long enough that each
   line is held for a while and each stretch of film between them has room
   to travel, short enough that nobody drives through the same gate twice.
   Isolated, so the layering of frame and fade below stays inside it. */
.arrival-palace-scroll .aps-segment {
  position: relative;
  height: 700svh;
  background: var(--aps-base);
  color: var(--aps-elfenbein);
  isolation: isolate;
}

.arrival-palace-scroll .aps-frame {
  position: sticky;
  top: 0;
  z-index: 1;
  width: 100%;
  height: 100svh;
  overflow: hidden;
}

/* Exactly the frame, no extra zoom while the film runs: cover already
   enlarges the film on every screen wider than its file, and any scale on
   top only adds softness. The zoom at the end grows from the door in the
   middle arch, the point the camera was driving at. */
.arrival-palace-scroll .aps-film {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transform-origin: 50% 52%;
  pointer-events: none;
  user-select: none;
}

/* Three washes along three edges, and nothing across the middle. The picture
   keeps its contrast where it is looked at; only the strips the type stands on
   lose a stop. Each wash follows a curve rather than two straight ramps: a
   ramp that changes slope halfway leaves a visible step on a bright sky,
   because the eye finds the kink even where the values are smooth. The top
   one is the lightest of the three, it only has to carry a row of labels. */
.arrival-palace-scroll .aps-veil {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    linear-gradient(
      to bottom,
      rgba(10, 7, 5, 0.3) 0%,
      rgba(10, 7, 5, 0.23) 4.5%,
      rgba(10, 7, 5, 0.168) 9%,
      rgba(10, 7, 5, 0.117) 13.5%,
      rgba(10, 7, 5, 0.075) 18%,
      rgba(10, 7, 5, 0.042) 22.5%,
      rgba(10, 7, 5, 0.019) 27%,
      rgba(10, 7, 5, 0.005) 31.5%,
      rgba(10, 7, 5, 0) 36%
    ),
    linear-gradient(
      to top,
      rgba(10, 7, 5, 0.6) 0%,
      rgba(10, 7, 5, 0.46) 5.5%,
      rgba(10, 7, 5, 0.34) 11%,
      rgba(10, 7, 5, 0.235) 16.5%,
      rgba(10, 7, 5, 0.15) 22%,
      rgba(10, 7, 5, 0.084) 27.5%,
      rgba(10, 7, 5, 0.038) 33%,
      rgba(10, 7, 5, 0.01) 38.5%,
      rgba(10, 7, 5, 0) 44%
    ),
    linear-gradient(
      to right,
      rgba(10, 7, 5, 0.4) 0%,
      rgba(10, 7, 5, 0.306) 6%,
      rgba(10, 7, 5, 0.225) 12%,
      rgba(10, 7, 5, 0.156) 18%,
      rgba(10, 7, 5, 0.1) 24%,
      rgba(10, 7, 5, 0.056) 30%,
      rgba(10, 7, 5, 0.025) 36%,
      rgba(10, 7, 5, 0.006) 42%,
      rgba(10, 7, 5, 0) 48%
    );
}

.arrival-palace-scroll .aps-dusk {
  position: absolute;
  inset: 0;
  background: var(--aps-nacht);
  opacity: 0;
  pointer-events: none;
}

/* Fine grain over the film and over the black below it, so a film enlarged
   to a large screen reads as a photograph with texture rather than
   as a soft one, and the black reads as a surface rather than as an empty
   screen.

   The texture is plain white noise: every pixel of a tile on its own, light
   or dark at random, each with its own small opacity, so there is no
   frequency in it for the eye to find. It is drawn once, when the section
   mounts, and laid on normally. A blend mode would make the browser render
   the whole film into a buffer of its own on every frame, only to mix it
   with a texture that never changes. The tile is sized to the screen's pixel
   density so one grain lands on one device pixel, and pixelated so a
   density between two whole numbers keeps the grain hard instead of
   smearing it.

   It is one layer for the whole section, pinned to the window: over the
   film it stays put the way the film does, it sits outside the film so the
   zoom at the end does not blow it up, and it runs on across the handover
   without a seam, because a grain that stopped where the fade does would
   leave a line of its own. */
.arrival-palace-scroll .aps-grain-track {
  position: absolute;
  inset: 0;
  z-index: 3;
  pointer-events: none;
}
.arrival-palace-scroll .aps-grain {
  position: sticky;
  top: 0;
  width: 100%;
  /* The large viewport, so a phone whose toolbar has slid away still has
     grain down to the bottom edge. */
  height: 100vh;
  height: 100lvh;
  background-repeat: repeat;
  image-rendering: pixelated;
}

/* The black rising into the picture. It hangs at the foot of the stretch,
   above the frame, so it is carried in by the page itself: it enters from
   below over the last half screen, stands under the frame at the moment the
   frame lets go, and leaves with it. Geometry rather than a value the loop
   eases towards, because an eased value lags a fast flick, and a lagging fade
   would bring the unfaded lower edge of the film into view after all.

   The ramp is an s-curve in sixteen steps, flat at both ends. A ramp that
   meets a flat colour at full slope stops changing all at once, and the eye
   draws a line across the full width exactly there, even though no pixel
   steps. This one slows down before it arrives, so there is no place where
   it visibly ends. */
/* It also reaches a few pixels past the foot of the stretch, in the same
   near black the next section has. Where the frame lets go, its lower edge
   and this one end on the same fractional pixel, and a browser rounds the
   two separately: on some frames the last row of the film was left out from
   under the fade and showed as a thin bright line along the lit reflections
   in the pool. With the solid black running on past the edge, the film's
   last row always lies under full cover. */
.arrival-palace-scroll .aps-outro {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 2;
  height: 56svh;
  pointer-events: none;
  background: linear-gradient(
    to bottom,
    rgba(20, 19, 18, 0) 0%,
    rgba(20, 19, 18, 0.002) 5.88%,
    rgba(20, 19, 18, 0.016) 11.75%,
    rgba(20, 19, 18, 0.049) 17.63%,
    rgba(20, 19, 18, 0.104) 23.5%,
    rgba(20, 19, 18, 0.18) 29.38%,
    rgba(20, 19, 18, 0.275) 35.25%,
    rgba(20, 19, 18, 0.384) 41.13%,
    rgba(20, 19, 18, 0.5) 47%,
    rgba(20, 19, 18, 0.616) 52.88%,
    rgba(20, 19, 18, 0.725) 58.75%,
    rgba(20, 19, 18, 0.82) 64.63%,
    rgba(20, 19, 18, 0.896) 70.5%,
    rgba(20, 19, 18, 0.951) 76.38%,
    rgba(20, 19, 18, 0.984) 82.25%,
    rgba(20, 19, 18, 0.998) 88.13%,
    rgb(20, 19, 18) 94%,
    rgb(20, 19, 18) 100%
  );
}
.arrival-palace-scroll .aps-outro::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  top: 100%;
  height: 4px;
  background: var(--aps-base);
}

/* --- Navigation -------------------------------------------------------- */

.arrival-palace-scroll .aps-nav {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 9;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 18px;
  padding: 28px 6vw;
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.34em;
  text-transform: uppercase;
  color: rgba(243, 235, 224, 0.72);
}
.arrival-palace-scroll .aps-nav a {
  color: inherit;
  text-decoration: none;
  transition: color 0.45s ease;
}
.arrival-palace-scroll .aps-nav a:hover,
.arrival-palace-scroll .aps-nav a:focus-visible { color: var(--aps-elfenbein); }
.arrival-palace-scroll .aps-nav-brand { color: var(--aps-elfenbein); }
.arrival-palace-scroll .aps-nav-place { text-align: center; }
.arrival-palace-scroll .aps-nav-menue { justify-self: end; }
.arrival-palace-scroll .aps-sound {
  display: inline-flex;
  align-items: center;
  gap: 0.9em;
  margin: -8px;
  padding: 8px;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  letter-spacing: inherit;
  text-transform: inherit;
  cursor: pointer;
  transition: color 0.45s ease;
}
.arrival-palace-scroll .aps-sound:hover,
.arrival-palace-scroll .aps-sound:focus-visible { color: var(--aps-elfenbein); }
.arrival-palace-scroll .aps-sound:focus-visible { outline: 1px solid currentColor; outline-offset: 2px; }
/* Before the sound has ever been on, the switch says why it is there, and
   its arrow leans a little further towards the hand when it is near. */
.arrival-palace-scroll .aps-sound-arrow { transition: transform 0.35s cubic-bezier(0.2, 0.7, 0.2, 1); }
.arrival-palace-scroll .aps-sound:hover .aps-sound-arrow,
.arrival-palace-scroll .aps-sound:focus-visible .aps-sound-arrow { transform: translate(2px, -2px); }
.arrival-palace-scroll .aps-nav-brand i {
  font-style: normal;
  margin-left: 1em;
  color: rgba(243, 235, 224, 0.42);
}

/* What is already there on arrival comes in once, on load, by a keyframe on
   an inner element: the loop owns the outer one, and it only ever lets
   these go. The bar first, then the kicker, then the line. */
.arrival-palace-scroll .aps-nav > * { animation: aps-rein 1.1s cubic-bezier(0.22, 1, 0.36, 1) 0.15s both; }
.arrival-palace-scroll .aps-rein {
  display: inline-block;
  animation: aps-rein 1.2s cubic-bezier(0.22, 1, 0.36, 1) 0.45s both;
}
.arrival-palace-scroll .aps-title .aps-rein { animation-delay: 0.65s; }
@keyframes aps-rein {
  from { opacity: 0; transform: translate3d(0, 14px, 0); }
  to { opacity: 1; transform: none; }
}

/* --- The stage --------------------------------------------------------- */

.arrival-palace-scroll .aps-stage {
  position: absolute;
  inset: 0;
  z-index: 6;
  pointer-events: none;
}
.arrival-palace-scroll .aps-stage > * { position: absolute; }

.arrival-palace-scroll .aps-kicker {
  margin: 0;
  font-size: 10.5px;
  font-weight: 500;
  letter-spacing: 0.34em;
  text-transform: uppercase;
  color: rgba(243, 235, 224, 0.7);
}
/* The two headlines are italic and the statement at the pool is not. Same
   family, two voices: a headline announces, the statement is thought rather
   than said, and the upright cut is the quieter of the two. */
.arrival-palace-scroll .aps-title {
  margin: 0.42em 0 0;
  font-family: var(--aps-serif);
  font-style: italic;
  font-weight: 400;
  font-size: clamp(52px, 8.4vw, 124px);
  max-width: 8ch;
  line-height: 0.94;
  letter-spacing: -0.012em;
  color: var(--aps-elfenbein);
}

/* Left of centre while the camera is still driving at the gate: the arch it
   is heading for sits dead centre, and a headline across it would hide the
   one thing the move is about. */
.arrival-palace-scroll .aps-opening {
  left: 6vw;
  right: 6vw;
  top: 33svh;
}

/* Centred and low, under the arch. By now the camera is passing through the
   gate and the stone frames the view on both sides, so the line stands on
   the axis the way a caption stands under a picture, over the dark water
   rather than the lit courtyard above it. */
.arrival-palace-scroll .aps-note {
  left: 6vw;
  right: 6vw;
  bottom: 12svh;
  text-align: center;
}
.arrival-palace-scroll .aps-note-number {
  margin: 0;
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.3em;
  text-transform: uppercase;
  color: var(--aps-gold);
}
.arrival-palace-scroll .aps-note-text {
  max-width: 24ch;
  margin: 14px auto 0;
  font-family: var(--aps-serif);
  font-size: clamp(22px, 2.1vw, 30px);
  line-height: 1.26;
  color: var(--aps-elfenbein);
  text-wrap: balance;
}

.arrival-palace-scroll .aps-statement {
  left: 6vw;
  right: 6vw;
  top: 26svh;
  max-width: 17ch;
  margin: 0;
  font-family: var(--aps-serif);
  font-weight: 400;
  font-size: clamp(40px, 6.2vw, 94px);
  line-height: 1.04;
  letter-spacing: -0.008em;
  color: var(--aps-elfenbein);
}
.arrival-palace-scroll .aps-statement span { display: block; }

/* The place the statement stands in, said once and small, at the far edge
   on the height of its first line: a label on the margin, not a second
   thing to read. */
.arrival-palace-scroll .aps-brand {
  right: 6vw;
  top: calc(26svh + 0.9em);
  margin: 0;
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.3em;
  text-transform: uppercase;
  text-align: right;
  color: rgba(243, 235, 224, 0.62);
}
.arrival-palace-scroll .aps-brand b { font-weight: 500; color: var(--aps-gold); }

/* Centred at the end, because the end is the one frame that is symmetrical
   from edge to edge: three arches, two lanterns, one axis. Set high, so the
   black coming up from below never reaches the button. */
.arrival-palace-scroll .aps-target {
  left: 6vw;
  right: 6vw;
  top: 23svh;
  text-align: center;
}
.arrival-palace-scroll .aps-target .aps-title {
  max-width: none;
  text-wrap: balance;
}

/* --- The button --------------------------------------------------------- */

.arrival-palace-scroll .aps-cta-wrap {
  display: flex;
  justify-content: center;
  margin-top: 42px;
  pointer-events: auto;
}
/* Round because it is round: a ring of type with an arrow standing in the
   middle of it, not a label on a bar. It never changes size under the hand,
   only its edge brightens. */
.arrival-palace-scroll .aps-cta {
  position: relative;
  display: grid;
  place-items: center;
  width: 132px;
  height: 132px;
  padding: 0;
  border: 1px solid rgba(243, 235, 224, 0.4);
  border-radius: 50%;
  background: transparent;
  color: var(--aps-elfenbein);
  font: inherit;
  cursor: pointer;
  transition: border-color 0.5s ease, background-color 0.5s ease;
}
.arrival-palace-scroll .aps-cta:hover,
.arrival-palace-scroll .aps-cta:focus-visible {
  border-color: rgba(243, 235, 224, 0.85);
  background-color: rgba(243, 235, 224, 0.07);
}
.arrival-palace-scroll .aps-ring {
  position: absolute;
  inset: 0;
  animation: aps-dreht 34s linear infinite;
}
.arrival-palace-scroll .aps-ring svg { display: block; width: 100%; height: 100%; }
.arrival-palace-scroll .aps-ring text {
  font-family: var(--aps-grotesk);
  font-size: 9.2px;
  font-weight: 500;
  letter-spacing: 0.02em;
  fill: rgba(243, 235, 224, 0.7);
}
.arrival-palace-scroll .aps-arrow { display: grid; place-items: center; }
.arrival-palace-scroll .aps-arrow svg { width: 19px; height: 19px; }

@keyframes aps-dreht {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

/* Everything the loop moves starts invisible and is brought in by that same
   loop. One writer per property, entrance included. */
.arrival-palace-scroll [data-aps] { opacity: 0; }

/* --- The house ---------------------------------------------------------- */

/* Centred and quiet, so the page reads as the next breath after the drive
   rather than a new chapter: the last picture was centred, and the words
   under it continue on the same axis. The air above and below is generous
   on purpose. After a full screen of moving picture, a short paragraph needs
   a lot of empty black around it to be read as the one thing to look at. */
.arrival-palace-scroll .aps-house {
  padding: clamp(104px, 11vw, 168px) 6vw clamp(136px, 15vw, 232px);
  text-align: center;
}
.arrival-palace-scroll .aps-label {
  display: block;
  margin: 0;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.3em;
  text-transform: uppercase;
  color: var(--aps-gold);
}
.arrival-palace-scroll .aps-house-title {
  max-width: 15ch;
  margin: 30px auto 0;
  font-family: var(--aps-serif);
  font-weight: 400;
  font-size: clamp(40px, 5.4vw, 80px);
  line-height: 1.02;
  letter-spacing: -0.01em;
  color: var(--aps-elfenbein);
  text-wrap: balance;
}
/* The same family in its italic cut, so the emphasis changes the voice of
   one word and not the typeface of the line. */
.arrival-palace-scroll .aps-italic {
  font-family: var(--aps-serif);
  font-style: italic;
  font-weight: 400;
}
.arrival-palace-scroll .aps-house-text {
  max-width: 34rem;
  margin: 40px auto 0;
  font-size: clamp(16px, 1.2vw, 18px);
  line-height: 1.75;
  color: var(--aps-text-soft);
}
/* The facts the film left out, on the same axis as the words above them. No
   cards, no boxes, no rule: three short columns with a great deal of air
   between them, each led by its one sign. */
.arrival-palace-scroll .aps-facts {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 40px clamp(48px, 8vw, 128px);
  margin: clamp(64px, 7vw, 104px) 0 0;
}
.arrival-palace-scroll .aps-facts dd { margin: 0; }
.arrival-palace-scroll .aps-fact-title {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.3em;
  text-transform: uppercase;
  color: var(--aps-gold);
}
.arrival-palace-scroll .aps-fact-title svg { width: 15px; height: 15px; flex: none; }
.arrival-palace-scroll .aps-fact-value {
  display: block;
  margin-top: 14px;
  font-family: var(--aps-serif);
  font-size: clamp(22px, 1.9vw, 28px);
  line-height: 1.2;
  color: var(--aps-elfenbein);
}
.arrival-palace-scroll .aps-full svg {
  width: 16px;
  height: 16px;
  transition: transform 0.35s cubic-bezier(0.2, 0.7, 0.2, 1);
}
.arrival-palace-scroll .aps-full:hover svg,
.arrival-palace-scroll .aps-full:focus-visible svg { transform: translateX(3px); }

/* --- Rooms -------------------------------------------------------------- */

.arrival-palace-scroll .aps-rooms {
  padding: 0 6vw clamp(136px, 15vw, 224px);
}
.arrival-palace-scroll .aps-rooms-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 36px 48px;
}
.arrival-palace-scroll .aps-rooms-title {
  max-width: 17ch;
  margin: 24px 0 0;
  font-family: var(--aps-serif);
  font-weight: 400;
  font-size: clamp(34px, 3.7vw, 56px);
  line-height: 1.06;
  letter-spacing: -0.008em;
  color: var(--aps-elfenbein);
  text-wrap: balance;
}
/* The one filled button, in the gold: on near black the accent is the
   brightest warm thing on the page, so the eye lands on the booking without
   the button having to be large. */
.arrival-palace-scroll .aps-full {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  height: 50px;
  padding: 0 20px 0 22px;
  border-radius: 8px;
  background: var(--aps-gold);
  color: var(--aps-base);
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
  transition: background-color 0.35s ease;
}
.arrival-palace-scroll .aps-full:hover,
.arrival-palace-scroll .aps-full:focus-visible { background: #d6b47c; }
.arrival-palace-scroll .aps-full:focus-visible {
  outline: 1px solid var(--aps-gold);
  outline-offset: 3px;
}

.arrival-palace-scroll .aps-raster {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: clamp(28px, 3.3vw, 52px);
  margin: clamp(64px, 7.4vw, 112px) 0 0;
  padding: 0;
  list-style: none;
}
/* The frame is the window, the picture behind it is taller than the window
   and travels more slowly than the page. */
.arrival-palace-scroll .aps-room-image {
  position: relative;
  aspect-ratio: 4 / 3;
  overflow: hidden;
  border-radius: 12px;
  background: var(--aps-base-high);
}
/* 120 percent of the frame, hung 10 percent above it. The scroll moves it by
   7 percent of its own height, which is 8.4 percent of the frame, so the
   travel stays inside the 10 percent it overhangs at either end and neither
   edge of the picture ever shows. */
.arrival-palace-scroll .aps-room-image img {
  position: absolute;
  left: 0;
  top: -10%;
  display: block;
  width: 100%;
  height: 120%;
  object-fit: cover;
}
.arrival-palace-scroll .aps-room-art {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 30px;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  color: var(--aps-gold);
}
.arrival-palace-scroll .aps-room-art svg { width: 16px; height: 16px; flex: none; }
.arrival-palace-scroll .aps-room-title {
  margin: 16px 0 0;
  font-family: var(--aps-serif);
  font-weight: 400;
  font-size: clamp(26px, 2.2vw, 32px);
  line-height: 1.1;
  color: var(--aps-elfenbein);
}
.arrival-palace-scroll .aps-room-text {
  max-width: 34ch;
  margin: 14px 0 0;
  font-size: 15px;
  line-height: 1.7;
  color: var(--aps-text-soft);
}

/* --- Narrow screens ----------------------------------------------------- */

/* A phone sees a tall slot out of a wide frame, so the composition is rebuilt
   rather than shrunk: the drive is shorter, because scrubbing a video with a
   thumb is harder work than with a wheel, the type drops a size and the three
   notes stack instead of standing side by side. The middle label leaves the
   bar: three tracked-out labels on 390 points collide. */
@media (max-width: 820px) {
  .arrival-palace-scroll .aps-segment { height: 490svh; }
  .arrival-palace-scroll .aps-outro { height: 46svh; }
  .arrival-palace-scroll .aps-nav {
    grid-template-columns: 1fr auto;
    padding: 22px 7vw;
    letter-spacing: 0.26em;
  }
  .arrival-palace-scroll .aps-nav-place { display: none; }
  /* Everything drops into the lower half. A tall slot out of a wide frame is
     mostly sky at the top, and pale type on a sunset is type nobody reads;
     below the horizon the same words sit on stone. */
  .arrival-palace-scroll .aps-opening { left: 7vw; right: 7vw; top: 50svh; }
  .arrival-palace-scroll .aps-title { font-size: clamp(42px, 13vw, 76px); }
  .arrival-palace-scroll .aps-note { left: 7vw; right: 7vw; bottom: 13svh; }
  .arrival-palace-scroll .aps-note-text { font-size: 22px; }
  .arrival-palace-scroll .aps-statement {
    left: 7vw;
    right: 7vw;
    top: 42svh;
    max-width: none;
    font-size: clamp(36px, 11.5vw, 68px);
  }
  /* There is no far edge to spare on a phone, so the label stands over the
     statement instead, the way the note at the gate has its number. */
  .arrival-palace-scroll .aps-brand {
    left: 7vw;
    right: auto;
    top: calc(42svh - 30px);
    text-align: left;
  }
  .arrival-palace-scroll .aps-target { left: 7vw; right: 7vw; top: 32svh; }
  .arrival-palace-scroll .aps-facts { flex-direction: column; gap: 34px; margin-top: 56px; }
  .arrival-palace-scroll .aps-fact-value { margin-top: 10px; font-size: 22px; }
  .arrival-palace-scroll .aps-cta-wrap { margin-top: 30px; }
  .arrival-palace-scroll .aps-cta { width: 108px; height: 108px; }
  .arrival-palace-scroll .aps-house { padding-left: 7vw; padding-right: 7vw; }
  .arrival-palace-scroll .aps-house-title { margin-top: 24px; }
  .arrival-palace-scroll .aps-house-text { margin-top: 32px; }
  .arrival-palace-scroll .aps-rooms { padding-left: 7vw; padding-right: 7vw; }
  .arrival-palace-scroll .aps-rooms-title { margin-top: 20px; }
  .arrival-palace-scroll .aps-raster { grid-template-columns: 1fr; gap: 72px; }
  .arrival-palace-scroll .aps-room-art { margin-top: 24px; }
}

/* --- Reduced motion ------------------------------------------------------ */

/* Nothing is scrubbed and nothing turns. The drive is one screen tall, the
   film shows its first frame, and the stage stops being places in the window
   and becomes one column: opening, note, button. The scenes that only exist
   to be travelled through step out, because stacked on one screen they would
   read as two headlines arguing. The black at the foot shrinks to a short
   ramp, so the picture still hands over instead of stopping. The pictures
   further down stand still in their frames, at the frame's own size. */
@media (prefers-reduced-motion: reduce) {
  .arrival-palace-scroll .aps-segment { height: 100svh; }
  .arrival-palace-scroll .aps-outro { height: 9svh; }
  /* Everything stands on the first frame at once, sky included, so the whole
     picture loses a little light rather than one line getting a patch. */
  .arrival-palace-scroll .aps-dusk { opacity: 0.22; }
  .arrival-palace-scroll [data-aps] { opacity: 1; }
  .arrival-palace-scroll .aps-ring,
  .arrival-palace-scroll .aps-nav > *,
  .arrival-palace-scroll .aps-rein { animation: none; }
  .arrival-palace-scroll .aps-stage {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    /* Room for the bar above. Without it the column centres against the
       whole window and the kicker ends up under the wordmark. */
    padding: 12svh 6vw 14svh;
  }
  /* A size down: on the drive the headline has the window to itself, here it
     shares it with everything else that is left. */
  .arrival-palace-scroll .aps-title { font-size: clamp(42px, 6.2vw, 88px); }
  .arrival-palace-scroll .aps-stage > * {
    position: static;
    left: auto;
    right: auto;
    top: auto;
    bottom: auto;
    max-width: 22ch;
    text-align: left;
  }
  .arrival-palace-scroll .aps-statement,
  .arrival-palace-scroll .aps-brand,
  .arrival-palace-scroll .aps-target-word { display: none; }
  .arrival-palace-scroll .aps-note { margin-top: 26px; max-width: 34ch; }
  .arrival-palace-scroll .aps-note-text { margin-left: 0; font-size: clamp(18px, 1.7vw, 24px); }
  .arrival-palace-scroll .aps-cta-wrap { justify-content: flex-start; margin-top: 34px; }
  .arrival-palace-scroll .aps-room-image img { top: 0; height: 100%; }
}
`;

/* The sections below the drive arrive in reading order, one piece after the
   next: label, headline, text, link. Each piece rises 18 px while it fades
   in, and the next one starts 0.14 s later, close enough that the group reads
   as one arrival and far enough apart that the eye is led down it. */
const SOFT = [0.22, 1, 0.36, 1] as const;

const LEVEL: Variants = {
  exit: { opacity: 0, y: 18 },
  enter: { opacity: 1, y: 0, transition: { duration: 0.9, ease: SOFT } },
};

/** A group that starts its pieces one after the other once it is in view.
    Without motion the group simply stands there. */
const sequence = (calm: boolean, lag = 0) =>
  calm
    ? {}
    : {
        initial: "exit",
        whileInView: "enter",
        viewport: { once: true, margin: "0px 0px -12% 0px" },
        variants: {
          exit: {},
          enter: { transition: { staggerChildren: 0.14, delayChildren: lag } },
        },
      };

/** Strongest opacity a light grain and a dark grain can get. The light ones
    carry the texture on the black, the dark ones on the lit stone. */
const GRAIN = { bright: 0.034, dark: 0.056, tile: 256 };

/** One tile of white noise: every pixel independently light or dark, each at
    its own small opacity. Drawn once; the page repeats it. */
const grainTile = () => {
  const c = document.createElement("canvas");
  c.width = GRAIN.tile;
  c.height = GRAIN.tile;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  const image = ctx.createImageData(GRAIN.tile, GRAIN.tile);
  const d = image.data;
  for (let i = 0; i < d.length; i += 4) {
    const bright = Math.random() < 0.5;
    const value = bright ? 255 : 0;
    d[i] = value;
    d[i + 1] = value;
    d[i + 2] = value;
    d[i + 3] = Math.round(Math.random() * (bright ? GRAIN.bright : GRAIN.dark) * 255);
  }
  ctx.putImageData(image, 0, 0);
  return c.toDataURL("image/png");
};

/** A headline with its one italic word. */
function Row({ title }: { title: { before: string; italic: string } }) {
  return (
    <>
      {title.before}
      <em className="aps-italic">{title.italic}</em>
    </>
  );
}

/** A still in its frame. The frame arrives with the rest of its group; the
    picture inside it runs against the scroll, from 7 percent above its rest
    position when the frame enters at the bottom of the window to 7 percent
    below it when the frame leaves at the top, so it seems to lie further
    back than the page it sits on. The frame and the picture are two
    elements, so the arrival and the drift never write the same transform. */
function RoomImage({ image, alt, calm }: { image: string; alt: string; calm: boolean }) {
  const windowPane = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: windowPane, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], ["-7%", "7%"]);
  return (
    <motion.div ref={windowPane} className="aps-room-image" variants={calm ? undefined : LEVEL}>
      <motion.img
        src={image}
        alt={alt}
        width={960}
        height={720}
        loading="lazy"
        decoding="async"
        draggable={false}
        style={calm ? undefined : { y }}
      />
    </motion.div>
  );
}

export function ArrivalPalaceScroll({ onEnter }: { onEnter?: () => void } = {}) {
  const reduce = useReducedMotion();
  const calm = !!reduce;
  const level = calm ? undefined : LEVEL;
  const segment = useRef<HTMLDivElement>(null);
  const frameBox = useRef<HTMLDivElement>(null);
  const film = useRef<HTMLVideoElement>(null);
  const cta = useRef<HTMLButtonElement>(null);
  const arrow = useRef<HTMLSpanElement>(null);
  const blende = useRef<HTMLDivElement>(null);
  const grain = useRef<HTMLDivElement>(null);
  const parts = useRef<Partial<Record<Name, HTMLElement | null>>>({});
  const anlage = useRef<Anlage | null>(null);
  const [sound, setSound] = useState(false);
  /** Whether the sound has been on at least once: until then the switch
      says why it is there. */
  const [heard, setHeard] = useState(false);
  const lane = useId().replace(/[^a-zA-Z0-9_-]/g, "");

  const hold = useCallback(
    (name: Name) => (el: HTMLElement | null) => {
      parts.current[name] = el;
    },
    [],
  );

  const toggleSound = () => {
    if (!anlage.current) anlage.current = buildSound();
    const fresh = !sound;
    anlage.current?.toggle(fresh);
    setSound(fresh);
    if (fresh) setHeard(true);
  };
  useEffect(() => () => anlage.current?.close(), []);

  /* The grain is made in the browser, once, because it has to know the
     screen: a tile of 256 grains shown 256 / density CSS pixels wide puts
     every grain on exactly one device pixel. It does not move, so it is
     there with reduced motion as well. */
  useEffect(() => {
    const el = grain.current;
    if (!el) return;
    const tile = grainTile();
    if (!tile) return;
    const side = GRAIN.tile / (window.devicePixelRatio || 1);
    el.style.backgroundImage = `url(${tile})`;
    el.style.backgroundSize = `${side}px ${side}px`;
  }, []);

  useEffect(() => {
    if (calm) return;
    const el = segment.current;
    const image = frameBox.current;
    if (!el || !image) return;
    const v = film.current;

    /* The decoder is woken at once, not when the first frame has arrived: a
       phone does not fetch a video nobody has asked to play (iOS ignores
       preload), so waiting for that frame waits for ever and the film stays
       black or frozen. A muted, inline video may be started without a touch,
       so it is started and stopped straight away, which is enough for the
       browser to load it and to show the frame a seek asks for. The muted
       flag is set on the element as well as the attribute, because React
       only sets the property and some browsers check the attribute. Where a
       phone refuses even that (in power saving), the first touch on the page
       does it; a touch that ends a scroll counts. */
    let kicked = false;
    const wake = () => {
      if (kicked || !v) return;
      v.muted = true;
      v.defaultMuted = true;
      v.setAttribute("muted", "");
      const run = v.play();
      if (!run) return;
      run
        .then(() => {
          kicked = true;
          v.pause();
        })
        .catch(() => {});
    };
    wake();
    window.addEventListener("touchend", wake, { passive: true });
    window.addEventListener("pointerup", wake, { passive: true });

    const pointer = { x: 0, y: 0, shown: false };
    const remember = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.shown = true;
    };
    const forget = () => {
      pointer.shown = false;
    };
    window.addEventListener("pointermove", remember, { passive: true });
    window.addEventListener("pointerleave", forget);

    /* Every style goes through here and is only written when it has
       changed. A dozen pieces of type are set on every frame, and most of
       them sit at rest, fully there or fully gone; writing their unchanged
       values anyway makes the browser work out their style again each time
       for nothing. */
    const last = new WeakMap<HTMLElement, Record<string, string>>();
    const write = (el: HTMLElement, property: string, value: string) => {
      let alt = last.get(el);
      if (!alt) last.set(el, (alt = {}));
      if (alt[property] === value) return;
      alt[property] = value;
      el.style.setProperty(property, value);
    };

    /* Entrance and exit in one place. In, a piece rises out of a light blur;
       out, it only fades, lifting eight pixels and softening by a pixel and
       a half at most, over a stretch half as long again as its entrance. The
       serif above all looks better let go of slowly than blurred away.
       Pixels, not percent: percent in a transform is a share of the
       element's own height, so the same number would move a headline five
       times as far as a label. */
    const set = (name: Name, p: number, travel = 18) => {
      const target = parts.current[name];
      if (!target) return;
      const t = BEATS[name];
      const enter = arrive(clamp((p - t.enter[0]) / (t.enter[1] - t.enter[0])));
      const exit = walk(clamp((p - t.exit[0]) / (t.exit[1] - t.exit[0])));
      const visibility = enter * (1 - exit);
      const blur = (1 - enter) * 3 + exit * 1.5;
      write(target, "opacity", visibility.toFixed(3));
      write(
        target,
        "transform",
        `translate3d(0, ${((1 - enter) * travel - exit * 8).toFixed(2)}px, 0)`,
      );
      // No filter at all once a piece is sharp: a blur of nothing is still
      // a filter the browser has to apply.
      write(target, "filter", blur < 0.01 ? "none" : `blur(${blur.toFixed(2)}px)`);
      write(target, "visibility", visibility < 0.002 ? "hidden" : "visible");
    };

    let frame = 0;
    let running = false;
    let erst = true;
    let actual = 0;
    let angle = 0;
    let lastZoom = "";
    let zoomActual = 0;
    let lastTime = 0;
    let gateReady = true;
    let lastGate = Number.POSITIVE_INFINITY;
    const beat = (current: number) => {
      if (!running) return;
      frame = requestAnimationFrame(beat);
      /* The easing below closes an eighth of the gap per sixtieth of a
         second, whatever the screen's rate. Per frame, it would run twice as
         fast on a 120 Hz display as on a 60 Hz one. Capped, so the first
         frame after a pause does not jump. */
      const dt = lastTime ? Math.min(64, current - lastTime) : 16.7;
      lastTime = current;
      const follow = 1 - Math.pow(1 - 0.12, dt / 16.7);

      /* Rectangles are read once per frame, at the top, before anything is
         written. Progress comes out of the geometry rather than out of a
         callback, because geometry cannot go stale: the stretch is where it
         is, and the last scene therefore still gets its frame at the moment
         somebody stops scrolling on it. The drive ends where the frame lets
         go, so it is measured against the frame's height, not the window's:
         on a phone the two differ by the toolbar. */
      const high = image.clientHeight;
      const r = el.getBoundingClientRect();
      if (r.bottom < -high * 0.3 || r.top > window.innerHeight * 1.3) return;
      const ctaRect = cta.current?.getBoundingClientRect();

      const range = Math.max(1, r.height - high);
      const goal = clamp(-r.top / range);
      // A page reloaded halfway down starts where it is, not at the top.
      if (erst) {
        actual = goal;
        erst = false;
      }
      actual += (goal - actual) * follow;
      if (Math.abs(goal - actual) < 0.0004) actual = goal;
      const p = actual;

      /* Rounded to the middle of a frame, so a seek lands on that frame and
         not on the edge of the one before it; asked for only when that is a
         different frame from the one on screen, and never while a seek is
         still on its way. The next frame asks for wherever the scroll has
         got to by then. */
      const time = filmTime(p);
      const imageTime = Math.min((Math.floor(time * FRAME_RATE) + 0.5) / FRAME_RATE, HALT);

      /* The arch sounds once, when the film crosses the moment the camera
         enters it going forwards. Scrolling back well before it arms it
         again. */
      if (gateReady && time >= GATE_TIME && lastGate < GATE_TIME) {
        anlage.current?.gate();
        gateReady = false;
      }
      if (time < GATE_TIME - 0.6) gateReady = true;
      lastGate = time;

      if (v) {
        if (v.readyState >= 1 && !v.seeking && Math.abs(v.currentTime - imageTime) > 0.03) {
          v.currentTime = imageTime;
        }
        /* The same element stays on its last frame and grows, so there is no
           cut to a still that could land a frame off. The zoom has its own
           measure, because the drive stops where the frame lets go, and the
           frame is still on screen for another whole window after that: it
           runs from the last frame until the frame's lower edge has passed
           the top of the window. Eased like the drive, so a wheel's notches
           do not show in it. */
        const zoomTarget = clamp((-r.top - FILM_END * range) / ((1 - FILM_END) * range + high));
        zoomActual += (zoomTarget - zoomActual) * follow;
        if (Math.abs(zoomTarget - zoomActual) < 0.0004) zoomActual = zoomTarget;
        const z = driveOn(zoomActual);
        const size = `translate3d(0, ${(-HUB * z).toFixed(2)}px, 0) scale(${(1 + ZOOM * z).toFixed(4)})`;
        if (size !== lastZoom) {
          v.style.transform = size;
          lastZoom = size;
        }
      }

      set("nav", p, 10);
      set("kicker", p, 14);
      set("title", p, 22);
      set("noteNumber", p, 12);
      set("noteText", p, 16);
      set("row1", p, 20);
      set("row2", p, 20);
      set("row3", p, 20);
      set("brand", p, 10);
      set("kicker2", p, 14);
      set("title2", p, 20);
      set("cta", p, 18);

      anlage.current?.set({
        birds: curve(KLANG.birds, time),
        fountain: curve(KLANG.fountain, time),
        water: curve(KLANG.water, time),
        room: curve(KLANG.room, time),
        crickets: curve(KLANG.crickets, time),
        muffled: curve(KLANG.muffled, time),
      });

      const dark = blende.current;
      if (dark) {
        let coverage = 0;
        for (const d of DUSK) {
          const enter = walk(clamp((p - d.enter[0]) / (d.enter[1] - d.enter[0])));
          const exit = walk(clamp((p - d.exit[0]) / (d.exit[1] - d.exit[0])));
          coverage = Math.max(coverage, enter * (1 - exit) * d.coverage);
        }
        write(dark, "opacity", coverage.toFixed(3));
      }

      /* The arrow turns towards the hand once the hand is near, and eases back
         to level when it is not. Near is measured from the button rather than
         from the window, so it behaves the same in a card as on a page. */
      const arrowEl = arrow.current;
      if (arrowEl && ctaRect && ctaRect.width > 0) {
        let target = 0;
        if (pointer.shown) {
          const dx = pointer.x - (ctaRect.left + ctaRect.width / 2);
          const dy = pointer.y - (ctaRect.top + ctaRect.height / 2);
          const nah = 1 - clamp((Math.hypot(dx, dy) - ctaRect.width / 2) / 340);
          target = nah > 0 ? (Math.atan2(dy, dx) * 180) / Math.PI : 0;
          target *= nah;
        }
        let travel = target - angle;
        while (travel > 180) travel -= 360;
        while (travel < -180) travel += 360;
        angle += travel * 0.1;
        write(arrowEl, "transform", `rotate(${angle.toFixed(2)}deg)`);
      }
    };
    /* The drive only runs while the stretch is within a third of a window of
       the screen. Left running, it would read two rectangles sixty times a
       second from anywhere on the page. The observer wakes it before the
       frame comes into view, so the first picture it shows is already the
       right one. */
    const start = () => {
      if (running) return;
      running = true;
      frame = requestAnimationFrame(beat);
    };
    const pause = () => {
      running = false;
      cancelAnimationFrame(frame);
    };
    // The sound goes quiet with the drive: scrolled away or in a hidden tab.
    let inImage = false;
    const audible = () => anlage.current?.setVisible(inImage && !document.hidden);
    const awake = new IntersectionObserver(
      ([entry]) => {
        inImage = !!entry?.isIntersecting;
        if (inImage) start();
        else pause();
        audible();
      },
      { rootMargin: "35% 0px" },
    );
    awake.observe(el);
    document.addEventListener("visibilitychange", audible);

    return () => {
      awake.disconnect();
      document.removeEventListener("visibilitychange", audible);
      pause();
      window.removeEventListener("pointermove", remember);
      window.removeEventListener("pointerleave", forget);
      window.removeEventListener("touchend", wake);
      window.removeEventListener("pointerup", wake);
    };
  }, [calm]);

  return (
    <section className="arrival-palace-scroll">
      <style>{STILE}</style>

      <div className="aps-segment" ref={segment}>
        <div className="aps-frame" ref={frameBox}>
          <video
            ref={film}
            className="aps-film"
            poster={POSTER}
            preload={calm ? "none" : "auto"}
            muted
            playsInline
            disablePictureInPicture
            aria-label="A slow camera move across a forecourt, through a stone gate and along a long water pool towards a palace facade at dusk"
          >
            <source src={FILM_MP4_LARGE} type={H264_LARGE} media={WIDE} />
            <source src={FILM_WEBM_LARGE} type="video/webm" media={WIDE} />
            <source src={FILM_MP4} type={H264} />
            <source src={FILM_WEBM} type="video/webm" />
          </video>

          <div className="aps-veil" aria-hidden />
          <div className="aps-dusk" ref={blende} aria-hidden />

          <nav className="aps-nav" data-aps ref={hold("nav")}>
            <span className="aps-nav-brand">
              {NAV.brand}
              <i>{NAV.number}</i>
            </span>
            <span className="aps-nav-place">{NAV.place}</span>
            {calm ? (
              <span />
            ) : (
              <button
                type="button"
                className="aps-nav-menue aps-sound"
                aria-pressed={sound}
                onClick={toggleSound}
              >
                {!heard ? (
                  <>
                    Best with sound
                    <ArrowUpRight
                      className="aps-sound-arrow"
                      size={13}
                      strokeWidth={1.5}
                      aria-hidden
                    />
                  </>
                ) : sound ? (
                  <>
                    <Volume2 size={13} strokeWidth={1.5} aria-hidden />
                    Sound on
                  </>
                ) : (
                  <>
                    <VolumeX size={13} strokeWidth={1.5} aria-hidden />
                    Sound off
                  </>
                )}
              </button>
            )}
          </nav>

          <div className="aps-stage">
            <div className="aps-opening">
              <p className="aps-kicker" data-aps ref={hold("kicker")}>
                <span className="aps-rein">Where tickets arrive</span>
              </p>
              <h1 className="aps-title" data-aps ref={hold("title")}>
                <span className="aps-rein">Step inside.</span>
              </h1>
            </div>

            <div className="aps-note">
              <p className="aps-note-number" data-aps ref={hold("noteNumber")}>
                01 / The gate
              </p>
              <p className="aps-note-text" data-aps ref={hold("noteText")}>
                Every ticket is read before anything else happens.
              </p>
            </div>

            <p className="aps-statement">
              {STATEMENT.map((row, i) => (
                <span key={row} data-aps ref={hold(i === 0 ? "row1" : i === 1 ? "row2" : "row3")}>
                  {row}
                </span>
              ))}
            </p>

            <p className="aps-brand" data-aps ref={hold("brand")}>
              <b>02</b> / The decision
            </p>

            <div className="aps-target">
              <div className="aps-target-word">
                <p className="aps-kicker" data-aps ref={hold("kicker2")}>
                  Your queue is waiting
                </p>
                <h2 className="aps-title" data-aps ref={hold("title2")}>
                  Come inside.
                </h2>
              </div>
              <div className="aps-cta-wrap" data-aps ref={hold("cta")}>
                <button type="button" className="aps-cta" ref={cta} aria-label="Get started" onClick={onEnter}>
                  <span className="aps-ring" aria-hidden>
                    <svg viewBox="0 0 132 132">
                      <defs>
                        <path
                          id={`aps-lane-${lane}`}
                          d="M 66,14 a 52,52 0 1,1 -0.1,0"
                          fill="none"
                        />
                      </defs>
                      <text>
                        {/* Set to the exact circumference, so the ring joins up
                            instead of leaving a gap at the top. */}
                        <textPath
                          href={`#aps-lane-${lane}`}
                          startOffset="0"
                          textLength="326.7"
                          lengthAdjust="spacing"
                        >
                          GET STARTED · GET STARTED ·
                        </textPath>
                      </text>
                    </svg>
                  </span>
                  <span className="aps-arrow" ref={arrow} aria-hidden>
                    <ArrowRight strokeWidth={1.5} />
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="aps-outro" aria-hidden />
      </div>

      <div className="aps-house">
        <motion.div {...sequence(calm)}>
          <motion.p className="aps-label" variants={level}>
            {HOUSE.kicker}
          </motion.p>
          <motion.h2 className="aps-house-title" variants={level}>
            <Row title={HOUSE.title} />
          </motion.h2>
          <motion.p className="aps-house-text" variants={level}>
            {HOUSE.text}
          </motion.p>
          <motion.dl className="aps-facts" variants={level}>
            {FACTS.map((f) => (
              <div key={f.title}>
                <dt className="aps-fact-title">
                  <f.Icon strokeWidth={1.25} aria-hidden />
                  {f.title}
                </dt>
                <dd className="aps-fact-value">{f.value}</dd>
              </div>
            ))}
          </motion.dl>
        </motion.div>
      </div>

      <div className="aps-rooms">
        <motion.div className="aps-rooms-head" {...sequence(calm)}>
          <div>
            <motion.p className="aps-label" variants={level}>
              {STAY.kicker}
            </motion.p>
            <motion.h3 className="aps-rooms-title" variants={level}>
              <Row title={STAY.title} />
            </motion.h3>
          </div>
          <motion.div variants={level}>
            <a className="aps-full" href="/app">
              {STAY.cta}
              <ArrowRight strokeWidth={1.5} aria-hidden />
            </a>
          </motion.div>
        </motion.div>

        {/* Each room is its own group, so on a phone, where they stack, each
            one arrives when it is reached rather than all three at once. Side
            by side they start 0.14 s apart and run across the row. */}
        <ul className="aps-raster">
          {ROOMS.map((room, i) => (
            <motion.li key={room.title} className="aps-room" {...sequence(calm, i * 0.14)}>
              <RoomImage image={room.image} alt={room.alt} calm={calm} />
              <motion.p className="aps-room-art" variants={level}>
                <room.Icon strokeWidth={1.25} aria-hidden />
                {room.art}
              </motion.p>
              <motion.h4 className="aps-room-title" variants={level}>
                {room.title}
              </motion.h4>
              <motion.p className="aps-room-text" variants={level}>
                {room.text}
              </motion.p>
            </motion.li>
          ))}
        </ul>
      </div>

      <div className="aps-grain-track" aria-hidden>
        <div className="aps-grain" ref={grain} />
      </div>
    </section>
  );
}

export default ArrivalPalaceScroll;
