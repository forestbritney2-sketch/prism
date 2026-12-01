import { clamp, smooth } from './motion.js';

const mix = (a, b, t) => a + (b - a) * t;

export const COMPACT_VIEWPORT = '(max-width: 700px), (max-width: 1024px) and (max-height: 500px)';

export const STORY_STOPS = {
  about: 0.18,
  'about-details': 0.18,
  works: 0.54,
  contact: 0.94,
};

// Normalised progress across the sticky 04–06 story track.
export function storyProgressAt(scrollY, trackTop, trackHeight, viewHeight) {
  const span = Math.max(1, trackHeight - viewHeight);
  const raw = (scrollY - trackTop) / span;
  return { raw, u: clamp(raw, 0, 1), span, active: raw > -0.06 };
}

// Opacity, gentle vertical drift and overflow pan for Chapters 04–06, plus
// Chapter 03's clean exit so no two chapters ever crowd the viewport.
export function chapterStateAt(rawU, reduced = false) {
  if (reduced) {
    const full = { opacity: 1, y: 0, scale: 1, panT: 0, interactive: true };
    return {
      beyondOpacity: 1,
      beyondY: 0,
      chapterIndex: rawU < 0 ? 3 : rawU < 0.34 ? 4 : rawU < 0.67 ? 5 : 6,
      chapterId: rawU < 0 ? 'beyond' : rawU < 0.34 ? 'about' : rawU < 0.67 ? 'works' : 'contact',
      about: full,
      works: full,
      contact: full,
    };
  }

  const u = clamp(rawU, 0, 1);
  const beyondFade = smooth(-0.075, 0.018, rawU);

  const inA = smooth(0.01, 0.10, u);
  const outA = smooth(0.27, 0.36, u);
  const aboutOpacity = rawU < -0.02 ? 0 : inA * (1 - outA);

  const inW = smooth(0.35, 0.45, u);
  const outW = smooth(0.64, 0.73, u);
  const worksOpacity = inW * (1 - outW);

  const inC = smooth(0.72, 0.82, u);
  const contactOpacity = inC;

  const chapterIndex = rawU < -0.015 ? 3 : u < 0.355 ? 4 : u < 0.725 ? 5 : 6;
  const chapterId = ['beyond', 'about', 'works', 'contact'][chapterIndex - 3];

  return {
    beyondOpacity: 1 - beyondFade,
    beyondY: -24 * beyondFade,
    chapterIndex,
    chapterId,
    about: {
      opacity: aboutOpacity,
      y: (1 - inA) * 26 - outA * 24,
      scale: 0.986 + 0.014 * inA - 0.008 * outA,
      panT: clamp((u - 0.10) / 0.17, 0, 1),
      interactive: aboutOpacity > 0.45,
    },
    works: {
      opacity: worksOpacity,
      y: (1 - inW) * 26 - outW * 24,
      scale: 0.986 + 0.014 * inW - 0.008 * outW,
      panT: clamp((u - 0.45) / 0.19, 0, 1),
      interactive: worksOpacity > 0.45,
    },
    contact: {
      opacity: contactOpacity,
      y: (1 - inC) * 26,
      scale: 0.986 + 0.014 * inC,
      panT: clamp((u - 0.82) / 0.16, 0, 1),
      interactive: contactOpacity > 0.45,
    },
  };
}

// Continuous 3D jellyfish companion trajectory through Chapters 03 → 06.
// At u = 0 it matches Chapter 03's exact arrival frame, so the transition is
// completely seamless in both scroll directions.
export function companionAt(u, mobile, aspect = 1.6, fov = 37, cameraZ = -5.2, reduced = false) {
  const baseZ = reduced ? 0 : -13.6;
  const halfWidth = Math.tan(fov * Math.PI / 360) * (reduced ? cameraZ : cameraZ - baseZ) * aspect;
  const heroRightX = mobile ? 0.05 : Math.min(1.95, Math.max(0.8, halfWidth - 1.9));
  const heroY = mobile ? 1.5 : 0.5;
  const heroScale = mobile ? 0.52 : 1.03;

  if (reduced) {
    return {
      x: heroRightX, y: heroY, z: baseZ, scale: heroScale,
      rx: 0.12, ry: -0.30, rz: -0.10, fade: 0, swimBoost: 0, flowBiasX: 0,
    };
  }

  const p = clamp(u, 0, 1);
  const toAbout = smooth(0.00, 0.15, p);
  const toWorks = smooth(0.26, 0.46, p);
  const toContact = smooth(0.63, 0.83, p);

  const pose0 = {
    x: heroRightX, y: heroY, z: -13.6, scale: heroScale,
    rx: 0.12, ry: -0.30, rz: -0.10, fade: 0,
  };
  const pose4 = mobile
    ? { x: Math.min(1.05, Math.max(0.50, halfWidth * 0.52)), y: 1.82, z: -14.8, scale: 0.40, rx: 0.16, ry: -0.38, rz: -0.16, fade: 0.24 }
    : { x: Math.min(3.30, Math.max(1.85, halfWidth * 0.63)), y: 1.14, z: -15.2, scale: 0.70, rx: 0.17, ry: -0.48, rz: -0.20, fade: 0.18 };
  const pose5 = mobile
    ? { x: -0.22, y: 1.62, z: -13.8, scale: 0.46, rx: 0.13, ry: 0.26, rz: 0.10, fade: 0.08 }
    : { x: -Math.min(1.90, Math.max(0.82, halfWidth - 1.90)), y: 0.44, z: -13.6, scale: 0.98, rx: 0.13, ry: 0.34, rz: 0.12, fade: 0 };
  const pose6 = mobile
    ? { x: 0.24, y: 1.62, z: -13.8, scale: 0.46, rx: 0.12, ry: -0.26, rz: -0.10, fade: 0.08 }
    : { x: Math.min(1.88, Math.max(0.82, halfWidth - 1.92)), y: 0.46, z: -13.6, scale: 0.96, rx: 0.12, ry: -0.34, rz: -0.11, fade: 0 };

  const blend = (a, b, t) => {
    const out = {};
    for (const key of Object.keys(a)) out[key] = mix(a[key], b[key], t);
    return out;
  };

  let state = blend(pose0, pose4, toAbout);
  state = blend(state, pose5, toWorks);
  state = blend(state, pose6, toContact);

  // Organic swimming arcs as the jellyfish crosses between sides.
  const arc04 = Math.sin(Math.PI * clamp(p / 0.15, 0, 1));
  const arc45 = Math.sin(Math.PI * clamp((p - 0.26) / 0.20, 0, 1));
  const arc56 = Math.sin(Math.PI * clamp((p - 0.63) / 0.20, 0, 1));

  state.y += (mobile ? 0.08 : -0.20) * arc45 + (mobile ? 0.08 : 0.22) * arc56;
  state.z += 0.38 * arc45 + 0.32 * arc56;
  state.rz += 0.16 * arc45 - 0.16 * arc56;
  state.swimBoost = Math.max(0.28 * arc04, 0.65 * arc45, 0.65 * arc56);
  state.flowBiasX = 0.55 * arc45 - 0.55 * arc56;
  return state;
}

// Sweet-spot scroll coordinates for every navigation target.
export function chapterTargetScroll(id, metrics, flowLayout = false) {
  const { maxScroll = Infinity, trackTop = 0, trackSpan = 1, sectionTops = {}, sectionInsets = {} } = metrics;
  let target = 0;
  if (id === 'home' || !id) {
    target = 0;
  } else if (!flowLayout && id in STORY_STOPS) {
    target = trackTop + trackSpan * STORY_STOPS[id];
  } else if (id in sectionTops) {
    target = sectionTops[id] - (sectionInsets[id] ?? 0);
  }
  return clamp(target, 0, Math.max(0, maxScroll));
}
