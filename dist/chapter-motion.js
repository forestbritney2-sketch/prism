import { storyProgressAt, chapterStateAt, chapterTargetScroll, COMPACT_VIEWPORT } from './chapter-timeline.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const compact = matchMedia(COMPACT_VIEWPORT);
const flowLayout = () => reduced.matches || compact.matches;
const storyTrack = document.querySelector('#story-track');
const chapterKeys = ['about', 'works', 'contact'];
const chapterNodes = Object.fromEntries(chapterKeys.map(key => {
  const section = document.getElementById(key);
  return [key, { section, inner: section.querySelector('.story-inner') }];
}));
const allSectionIds = ['home', 'journey', 'passage', 'beyond', 'about', 'works', 'contact'];
const glassCards = [...document.querySelectorAll('[data-glass-card]')];

const overflows = { about: 0, works: 0, contact: 0 };
let metricsDirty = true;
let cachedMetrics = null;
let previousFlowLayout = false;

function measureMetrics() {
  const viewH = innerHeight;
  if (!flowLayout()) {
    const safeHeight = Math.max(260, viewH - 156);
    for (const key of chapterKeys) {
      const { inner } = chapterNodes[key];
      overflows[key] = Math.max(0, inner.scrollHeight - safeHeight);
    }
  }
  const sectionTops = {};
  const sectionInsets = {};
  for (const id of allSectionIds) {
    const el = document.getElementById(id);
    if (!el) continue;
    sectionTops[id] = el.getBoundingClientRect().top + scrollY;
    sectionInsets[id] = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
  }
  sectionTops['about-details'] = sectionTops.about;
  sectionInsets['about-details'] = sectionInsets.about;
  const trackTop = storyTrack.getBoundingClientRect().top + scrollY;
  const trackHeight = storyTrack.offsetHeight;
  cachedMetrics = {
    viewH,
    trackTop,
    trackHeight,
    trackSpan: Math.max(1, trackHeight - viewH),
    maxScroll: Math.max(0, document.documentElement.scrollHeight - viewH),
    sectionTops, sectionInsets,
  };
  metricsDirty = false;
  return cachedMetrics;
}

function renderStoryDOM(state) {
  const inFlow = flowLayout();
  if (inFlow && previousFlowLayout) return;
  previousFlowLayout = inFlow;
  if (metricsDirty) measureMetrics();
  for (const key of chapterKeys) {
    const { section, inner } = chapterNodes[key];
    if (inFlow) {
      section.style.opacity = '';
      section.style.pointerEvents = '';
      section.classList.add('is-active');
      inner.style.transform = '';
      continue;
    }
    const item = state[key];
    const panOffset = overflows[key] > 0 ? (0.5 - item.panT) * overflows[key] : 0;
    section.style.opacity = item.opacity.toFixed(4);
    section.style.pointerEvents = item.interactive ? 'auto' : 'none';
    section.classList.toggle('is-active', item.interactive);
    inner.style.transform = `translate3d(0, ${(item.y + panOffset).toFixed(2)}px, 0) scale(${item.scale.toFixed(4)})`;
  }
}

document.addEventListener('storyframe', event => {
  renderStoryDOM(event.detail.state);
});

// Fallback updater if WebGL is unavailable and app.js's RAF loop is stopped.
function syncIfFallback() {
  if (document.documentElement.dataset.renderer !== 'fallback') return;
  const m = metricsDirty ? measureMetrics() : cachedMetrics;
  const info = storyProgressAt(scrollY, m.trackTop, m.trackHeight, innerHeight);
  renderStoryDOM(chapterStateAt(info.raw, reduced.matches));
}

function invalidateMetrics() {
  metricsDirty = true;
  syncIfFallback();
}

addEventListener('resize', invalidateMetrics);
addEventListener('scroll', syncIfFallback, { passive: true });
document.fonts?.ready.then(invalidateMetrics);
const portraitImg = document.querySelector('.portrait-photo');
if (portraitImg && !portraitImg.complete) portraitImg.addEventListener('load', invalidateMetrics, { once: true });

// Subtle iridescent specular highlight and gentle 3D tilt on frosted-glass cards.
const canHover = matchMedia('(hover: hover)');
for (const card of glassCards) {
  card.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' || !canHover.matches || reduced.matches) return;
    const rect = card.getBoundingClientRect();
    const nx = (event.clientX - rect.left) / Math.max(1, rect.width);
    const ny = (event.clientY - rect.top) / Math.max(1, rect.height);
    const tiltMax = card.classList.contains('glass-portrait-frame') ? 3.2 : 2.0;
    card.style.setProperty('--mx', `${(nx * 100).toFixed(1)}%`);
    card.style.setProperty('--my', `${(ny * 100).toFixed(1)}%`);
    card.style.setProperty('--rx', `${((0.5 - ny) * tiltMax * 2).toFixed(2)}deg`);
    card.style.setProperty('--ry', `${((nx - 0.5) * tiltMax * 2).toFixed(2)}deg`);
  }, { passive: true });

  const resetCard = () => {
    card.style.setProperty('--mx', '32%');
    card.style.setProperty('--my', '24%');
    card.style.setProperty('--rx', '0deg');
    card.style.setProperty('--ry', '0deg');
  };
  card.addEventListener('pointerleave', resetCard);
  card.addEventListener('blur', resetCard, true);
}

// Smooth, cancellable camera/scroll glide for chapter navigation (no mask overlay).
let glideRaf = 0;
function cancelGlide() {
  if (glideRaf) {
    cancelAnimationFrame(glideRaf);
    glideRaf = 0;
  }
}

function easeInOutQuint(t) {
  return t < 0.5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2;
}

function glideTo(targetY, onDone) {
  cancelGlide();
  const startY = scrollY;
  const deltaY = targetY - startY;
  if (Math.abs(deltaY) < 2 || flowLayout()) {
    window.scrollTo({ top: targetY, behavior: 'instant' });
    onDone?.();
    return;
  }
  const duration = Math.min(1260, Math.max(620, 560 + Math.abs(deltaY) * 0.13));
  const startTime = performance.now();

  function step(now) {
    const t = Math.min(1, (now - startTime) / duration);
    const eased = easeInOutQuint(t);
    window.scrollTo({ top: startY + deltaY * eased, behavior: 'instant' });
    if (t < 1) {
      glideRaf = requestAnimationFrame(step);
    } else {
      glideRaf = 0;
      onDone?.();
    }
  }
  glideRaf = requestAnimationFrame(step);
}

for (const evt of ['wheel', 'touchstart', 'mousedown']) {
  addEventListener(evt, event => {
    if (evt === 'mousedown' && event.target.closest('a[href^="#"]')) return;
    cancelGlide();
  }, { passive: true });
}
addEventListener('keydown', event => {
  if (['Escape', 'ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) {
    cancelGlide();
  }
});

document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (!link || link.classList.contains('skip') || event.defaultPrevented || event.button !== 0 ||
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  let id;
  try { id = decodeURIComponent(link.getAttribute('href').slice(1)) || 'home'; } catch { return; }
  const targetEl = document.getElementById(id);
  if (!targetEl) return;

  event.preventDefault();
  const m = measureMetrics();
  const destY = chapterTargetScroll(id, m, flowLayout());
  const hash = id === 'home' ? '#home' : `#${id}`;
  if (location.hash !== hash) history.pushState(null, '', hash);

  glideTo(destY, () => {
    const heading = targetEl.querySelector('h1, h2, h3') || targetEl;
    heading.setAttribute('tabindex', '-1');
    heading.focus({ preventScroll: true });
  });
});

// Keep keyboard Tab navigation aligned with the active sticky chapter.
storyTrack.addEventListener('focusin', event => {
  if (flowLayout() || glideRaf) return;
  const chapter = event.target.closest('.story-chapter');
  if (!chapter || chapter.classList.contains('is-active')) return;
  const m = measureMetrics();
  const destY = chapterTargetScroll(chapter.id, m, false);
  window.scrollTo({ top: destY, behavior: 'instant' });
});

// Align direct hash visits (#about, #works, #contact, etc.) to their sweet spot.
function alignHashInstant() {
  const rawHash = location.hash.slice(1);
  if (!rawHash) return;
  let id;
  try { id = decodeURIComponent(rawHash); } catch { return; }
  if (!document.getElementById(id)) return;
  const m = measureMetrics();
  window.scrollTo({ top: chapterTargetScroll(id, m, flowLayout()), behavior: 'instant' });
}

let pendingInitialHash = Boolean(location.hash);
for (const evt of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
  addEventListener(evt, () => { pendingInitialHash = false; }, { passive: true, once: true });
}
const pageLoaded = document.readyState === 'complete'
  ? Promise.resolve()
  : new Promise(resolve => addEventListener('load', resolve, { once: true }));
Promise.all([pageLoaded, document.fonts ? document.fonts.ready : Promise.resolve()]).then(() => {
  requestAnimationFrame(() => {
    invalidateMetrics();
    if (pendingInitialHash) alignHashInstant();
    pendingInitialHash = false;
  });
});
addEventListener('hashchange', () => { cancelGlide(); alignHashInstant(); });
addEventListener('popstate', () => { cancelGlide(); invalidateMetrics(); });
