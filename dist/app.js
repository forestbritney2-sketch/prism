import * as THREE from './vendor/three.module.js';
import { frameAt, petalPose, smooth } from './motion.js';
import { createJellyfish } from './jellyfish.js';
import { createPointerMotion } from './interaction.js';
import { storyProgressAt, chapterStateAt, companionAt, COMPACT_VIEWPORT } from './chapter-timeline.js';

const stage = document.querySelector('#stage');
const status = document.querySelector('#load-status');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const compactViewport = matchMedia(COMPACT_VIEWPORT);
const palettes = [
  {
    name: '虹彩', glass: '#e9e2ff', tint: '#b6b5f2', glow: '#b2cde2',
    bg: ['#f5f3f5', '#dbd2ef', '#d6e6e9'], edge: '#b3a0e5',
    surface: 'rgba(248, 245, 255, 0.56)', sheen: 'rgba(186, 172, 242, 0.32)',
  },
  {
    name: '冰蓝', glass: '#dcf6ff', tint: '#95c7df', glow: '#b1e5de',
    bg: ['#f0f5f6', '#cbddea', '#d9efea'], edge: '#85c9da',
    surface: 'rgba(241, 251, 255, 0.56)', sheen: 'rgba(146, 208, 232, 0.32)',
  },
  {
    name: '玫瑰', glass: '#ffe8ec', tint: '#dfadc8', glow: '#eac0af',
    bg: ['#f8f1f1', '#ebd4e3', '#eee0cf'], edge: '#d4a1bc',
    surface: 'rgba(255, 244, 248, 0.56)', sheen: 'rgba(226, 172, 200, 0.32)',
  },
];

let paletteIndex = 0;
let targetProgress = 0, progress = 0;
let targetStoryRaw = -1, storyRaw = -1;
let pageProgress = 0, stageFade = 0;
let pointerX = 0, pointerY = 0, smoothX = 0, smoothY = 0;
let renderer, scene, camera, sculpture, destination, jellyfish, backdrop, environment, animationId, flightDust, deepMotes;
const viewport = { mobile: compactViewport.matches };
const petals = [], ribbons = [], waterHalos = [];
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const ease = t => t * t * (3 - 2 * t);
const normalMotion = () => !reducedMotion.matches;
const pointerMotion = createPointerMotion();
const pointerRay = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
const pointerPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 13.6);
const pointerHit = new THREE.Vector3();
const petalTime = { value: 0 };
const petalFlow = { value: new THREE.Vector2() };
const petalMotion = { value: 0 };

const experience = document.querySelector('#experience');
const storyTrack = document.querySelector('#story-track');
const pageSections = ['home', 'journey', 'passage', 'beyond', 'about', 'works', 'contact'].map(id => document.getElementById(id));
const chapterNames = ['00 — 初见', '01 — 展开', '02 — 穿越', '03 — 新视角', '04 — 关于我', '05 — 作品展示', '06 — 联系'];
const openingCopy = document.querySelector('.opening-copy');
const unfoldCopy = document.querySelector('.chapter-copy');
const passageCopy = document.querySelector('.passage-copy');
const endingCopy = document.querySelector('.ending-copy');
const chapterLinks = [...document.querySelectorAll('.chapter-dot')];
const progressFill = document.querySelector('#progress-fill');
let currentChapter = -1;

function applyPaletteVars(palette) {
  const root = document.documentElement.style;
  root.setProperty('--page-tint', palette.bg[1]);
  root.setProperty('--page-wash', palette.bg[2]);
  root.setProperty('--glass-edge', palette.edge);
  root.setProperty('--glass-tint', palette.tint);
  root.setProperty('--glass-surface', palette.surface);
  root.setProperty('--glass-sheen', palette.sheen);
}

function syncImmersiveMode() {
  const immersive = normalMotion() && !compactViewport.matches;
  document.body.classList.toggle('story-immersive', immersive);
  return immersive;
}

function readScroll() {
  const immersive = syncImmersiveMode();
  // Keep Chapters 00–03 on their original container height and timing.
  targetProgress = clamp(scrollY / Math.max(1, experience.offsetHeight - innerHeight), 0, 1);
  pageProgress = clamp(scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight), 0, 1);

  const storyInfo = storyProgressAt(scrollY, storyTrack.offsetTop, storyTrack.offsetHeight, innerHeight);
  targetStoryRaw = storyInfo.raw;
  stageFade = immersive ? 0 : smooth(-0.05, 0.08, storyInfo.raw) * 0.55;
  stage.style.opacity = String(1 - stageFade);
  document.querySelector('#fallback').style.opacity = String(1 - stageFade);
  document.body.dataset.reading = String(storyInfo.raw > -0.02);

  let chapter = 0;
  if (immersive && storyInfo.raw >= -0.015) {
    chapter = chapterStateAt(storyInfo.raw, false).chapterIndex;
  } else {
    const limit = immersive ? 4 : pageSections.length;
    for (let i = 1; i < limit; i++) {
      if (pageSections[i].getBoundingClientRect().top <= innerHeight * 0.35) chapter = i;
    }
  }

  if (chapter !== currentChapter) {
    currentChapter = chapter;
    document.querySelector('#chapter-name').textContent = chapterNames[chapter];
    chapterLinks.forEach((link, i) => {
      link.classList.toggle('active', i === chapter);
      if (i === chapter) link.setAttribute('aria-current', 'step');
      else link.removeAttribute('aria-current');
    });
    document.querySelectorAll('[data-nav]').forEach(link => {
      const active = link.dataset.nav === pageSections[chapter].id;
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }
  progressFill.style.width = `${pageProgress * 100}%`;
}

addEventListener('scroll', readScroll, { passive: true });
reducedMotion.addEventListener('change', () => {
  readScroll();
  storyRaw = targetStoryRaw;
  document.dispatchEvent(new CustomEvent('storyframe', {
    detail: { state: chapterStateAt(storyRaw, reducedMotion.matches), raw: storyRaw, reduced: reducedMotion.matches },
  }));
});
addEventListener('pointermove', event => {
  pointerX = event.clientX / innerWidth * 2 - 1;
  pointerY = event.clientY / innerHeight * 2 - 1;
}, { passive: true });
const releasePointer = () => { pointerX = 0; pointerY = 0; };
document.addEventListener('pointerleave', releasePointer);
addEventListener('pointercancel', releasePointer);
addEventListener('blur', releasePointer);
addEventListener('pointerdown', event => {
  if (!camera || !destination || !destination.visible || progress < 0.84 || !normalMotion() || event.target.closest('a,button,[data-glass-card]')) return;
  pointerNDC.set(event.clientX / innerWidth * 2 - 1, 1 - event.clientY / innerHeight * 2);
  pointerRay.setFromCamera(pointerNDC, camera);
  pointerPlane.constant = -destination.position.z;
  if (pointerRay.ray.intersectPlane(pointerPlane, pointerHit)) {
    if (Math.abs(pointerHit.x - destination.position.x) < 1.65 * destination.scale.x &&
        Math.abs(pointerHit.y - destination.position.y + 0.3 * destination.scale.y) < 2.2 * destination.scale.y) {
      pointerMotion.poke();
    }
  }
}, { passive: true });

const observer = new IntersectionObserver(entries => {
  for (const entry of entries) entry.target.classList.toggle('visible', entry.isIntersecting);
}, { threshold: 0.15 });
document.querySelectorAll('#experience [data-reveal]').forEach(element => observer.observe(element));

// A closed, tapered glass blade. The elliptical section twists along its spine.
function createPetalGeometry(index) {
  const rows = viewport.mobile ? 48 : 72, sides = 16;
  const vertices = [], indices = [], tipWeights = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const arch = Math.sin(Math.PI * t);
    const width = Math.pow(Math.max(0, arch), 0.72) * (0.34 + index % 3 * 0.025) + 0.006;
    const thickness = 0.016 + 0.065 * arch;
    const twist = t * 1.5 - 0.7;
    const cx = 0.16 + 0.95 * arch + 0.28 * t;
    const cy = -1.55 + 3.1 * t;
    const cz = 0.27 * Math.sin(t * Math.PI * 1.3);
    for (let j = 0; j <= sides; j++) {
      const theta = j / sides * Math.PI * 2;
      const a = Math.cos(theta) * width, b = Math.sin(theta) * thickness;
      vertices.push(cx + a * Math.sin(twist) + b * Math.cos(twist), cy, cz + a * Math.cos(twist) - b * Math.sin(twist));
      tipWeights.push(t);
      if (i < rows && j < sides) {
        const k = i * (sides + 1) + j;
        indices.push(k, k + 1, k + sides + 1, k + 1, k + sides + 2, k + sides + 1);
      }
    }
  }
  for (const row of [0, rows]) {
    const offset = row * (sides + 1);
    for (let j = 1; j < sides - 1; j++) {
      if (row === 0) indices.push(offset, offset + j + 1, offset + j);
      else indices.push(offset, offset + j, offset + j + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('aPetalT', new THREE.Float32BufferAttribute(tipWeights, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createEnvironment() {
  const studio = new THREE.Scene();
  studio.background = new THREE.Color('#697080');
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(15, 24, 16), new THREE.MeshBasicMaterial({ color: '#8e93a5', side: THREE.BackSide }));
  studio.add(sphere);
  const panel = (color, intensity, x, y, z, w, h) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }));
    mesh.position.set(x, y, z); mesh.lookAt(0, 0, 0); studio.add(mesh);
  };
  panel('#ffffff', 7, -4, 5, 3, 3, 8);
  panel('#d2dbff', 5, 5, 1, 2, 2, 7);
  panel('#ffe4ee', 4, 0, 2, -5, 5, 2);
  panel('#a2d4e9', 3, -3, -2, -4, 2, 5);
  panel('#ffffff', 5, 0, 7, 0, 6, 3);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const result = pmrem.fromScene(studio, 0.035);
  studio.traverse(object => { object.geometry?.dispose(); object.material?.dispose(); });
  pmrem.dispose();
  return result;
}

function makeBackdrop(palette) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = palette.bg[0]; ctx.fillRect(0, 0, 1024, 1024);
  const gradient = (x, y, radius, color) => {
    const fill = ctx.createRadialGradient(x, y, 0, x, y, radius);
    fill.addColorStop(0, color); fill.addColorStop(1, `${color}00`);
    ctx.fillStyle = fill; ctx.fillRect(0, 0, 1024, 1024);
  };
  gradient(780, 550, 670, palette.bg[1]);
  gradient(400, 900, 500, palette.bg[2]);
  gradient(130, 140, 470, '#ffffff');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function init() {
  applyPaletteVars(palettes[0]);
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, viewport.mobile ? 1.4 : 1.75));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.transmissionResolutionScale = viewport.mobile ? 0.5 : 0.75;
  stage.appendChild(renderer.domElement);

  scene = new THREE.Scene();
  backdrop = makeBackdrop(palettes[0]); scene.background = backdrop;
  environment = createEnvironment(); scene.environment = environment.texture;
  camera = new THREE.PerspectiveCamera(37, innerWidth / innerHeight, 0.1, 60);
  camera.position.set(0, 0.15, 9);
  scene.add(new THREE.HemisphereLight('#f7f5ff', '#b9a5c7', 2.5));
  const key = new THREE.DirectionalLight('#ffffff', 4); key.position.set(-3, 5, 5); scene.add(key);
  const rim = new THREE.DirectionalLight('#bed9ff', 3); rim.position.set(4, 1, -3); scene.add(rim);

  sculpture = new THREE.Group(); scene.add(sculpture);
  for (let i = 0; i < 9; i++) {
    const material = new THREE.MeshPhysicalMaterial({
      color: palettes[0].glass, metalness: 0.12, roughness: 0.095,
      transmission: 0.96, thickness: 0.6, ior: 1.48,
      clearcoat: 1, clearcoatRoughness: 0.06,
      iridescence: 1, iridescenceIOR: 1.35, iridescenceThicknessRange: [150, 460],
      dispersion: 3.5, envMapIntensity: 1.25,
      attenuationColor: new THREE.Color(palettes[0].tint), attenuationDistance: 2.5,
      side: THREE.DoubleSide,
    });
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { uPetalTime: petalTime, uPetalFlow: petalFlow, uPetalMotion: petalMotion, uPetalPhase: { value: i * 0.83 } });
      shader.vertexShader = `uniform float uPetalTime; uniform vec2 uPetalFlow; uniform float uPetalMotion; uniform float uPetalPhase; attribute float aPetalT;\n${shader.vertexShader}`;
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        float tip = smoothstep(0.05, 1.0, aPetalT);
        transformed.z += (sin(uPetalTime * 1.6 - aPetalT * 3.0 + uPetalPhase) * 0.045 + uPetalFlow.x * 0.12) * tip * uPetalMotion;
        transformed.x += uPetalFlow.y * tip * 0.08 * uPetalMotion;
      `);
    };
    material.customProgramCacheKey = () => 'prism-flexible-petals-v1';
    const pivot = new THREE.Group();
    const mesh = new THREE.Mesh(createPetalGeometry(i), material);
    mesh.position.y = 1.55;
    pivot.add(mesh); pivot.rotation.y = i / 9 * Math.PI * 2;
    pivot.userData.angle = pivot.rotation.y;
    pivot.userData.index = i;
    petals.push(pivot); sculpture.add(pivot);
  }

  // The living glass jellyfish accompanies Chapters 03 through 06 continuously.
  jellyfish = createJellyfish(palettes[0]);
  destination = jellyfish.group;
  destination.position.z = -13.6;
  destination.visible = false;
  scene.add(destination);

  for (let i = 0; i < 3; i++) {
    const points = [];
    for (let j = 0; j <= 100; j++) {
      const t = j / 100 * Math.PI * 1.65;
      points.push(new THREE.Vector3(Math.cos(t) * (2.0 + i * 0.09), Math.sin(t) * (1.85 + i * 0.08), 0.2 * Math.sin(t * 2)));
    }
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: '#b6a6ce', transparent: true, opacity: 0.18 }));
    line.rotation.set(0.3 + i * 0.25, 0.5, i * 0.65); sculpture.add(line); ribbons.push(line);
  }

  const positions = [];
  let seed = 37;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 55; i++) positions.push((random() - 0.5) * 14, (random() - 0.5) * 9, -2 - random() * 5);
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const dust = new THREE.Points(dustGeometry, new THREE.PointsMaterial({ color: '#a296b8', size: 0.018, transparent: true, opacity: 0.4, sizeAttenuation: true }));
  scene.add(dust);

  // Deep-water luminous motes and soft orbital glass arcs for Chapters 03–06.
  const deepPositions = [];
  for (let i = 0; i < 72; i++) {
    deepPositions.push((random() - 0.5) * 15, (random() - 0.5) * 9.5, -8.5 - random() * 12);
  }
  const deepGeometry = new THREE.BufferGeometry();
  deepGeometry.setAttribute('position', new THREE.Float32BufferAttribute(deepPositions, 3));
  deepMotes = new THREE.Points(deepGeometry, new THREE.PointsMaterial({
    color: palettes[0].edge, size: 0.024, transparent: true, opacity: 0, sizeAttenuation: true,
  }));
  scene.add(deepMotes);

  for (let i = 0; i < 2; i++) {
    const pts = [];
    for (let j = 0; j <= 110; j++) {
      const t = j / 110 * Math.PI * 1.55;
      pts.push(new THREE.Vector3(Math.cos(t) * (3.1 + i * 0.55), Math.sin(t) * (2.2 + i * 0.35), 0.35 * Math.sin(t * 2)));
    }
    const halo = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: palettes[0].edge, transparent: true, opacity: 0 })
    );
    halo.position.set(i === 0 ? 0.6 : -0.8, 0.2, -16.2 - i * 1.4);
    halo.rotation.set(0.42 + i * 0.3, -0.35 + i * 0.5, i * 0.9);
    scene.add(halo);
    waterHalos.push(halo);
  }

  const streaks = [];
  for (let i = 0; i < 70; i++) {
    const angle = random() * Math.PI * 2;
    const radius = 1.2 + random() * 3.2;
    const z = 2 - random() * 15;
    const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius;
    streaks.push(x, y, z, x, y, z - 0.08 - random() * 0.22);
  }
  const streakGeometry = new THREE.BufferGeometry();
  streakGeometry.setAttribute('position', new THREE.Float32BufferAttribute(streaks, 3));
  flightDust = new THREE.LineSegments(streakGeometry, new THREE.LineBasicMaterial({ color: '#b3a2d2', transparent: true, opacity: 0 }));
  scene.add(flightDust);

  document.querySelector('#palette').addEventListener('click', changePalette);
  renderer.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault(); cancelAnimationFrame(animationId); showFallback();
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => location.reload());

  readScroll();
  progress = targetProgress;
  storyRaw = targetStoryRaw;
  document.dispatchEvent(new CustomEvent('storyframe', {
    detail: { state: chapterStateAt(storyRaw, reducedMotion.matches), raw: storyRaw, reduced: reducedMotion.matches },
  }));
  renderer.render(scene, camera);
  status.classList.add('loaded');
  document.documentElement.dataset.renderer = 'webgl';
  animate(performance.now());
}

function changePalette() {
  paletteIndex = (paletteIndex + 1) % palettes.length;
  const palette = palettes[paletteIndex];
  for (const pivot of petals) {
    pivot.children[0].material.color.set(palette.glass);
    pivot.children[0].material.attenuationColor.set(palette.tint);
  }
  jellyfish.setPalette(palette);
  deepMotes?.material.color.set(palette.edge);
  for (const halo of waterHalos) halo.material.color.set(palette.edge);
  applyPaletteVars(palette);
  backdrop.dispose(); backdrop = makeBackdrop(palette); scene.background = backdrop;
  document.querySelector('#palette-label').textContent = palette.name;
  document.querySelector('#palette').setAttribute('aria-label', `切换光色，当前为${palette.name}`);
  document.documentElement.dataset.palette = palette.name;
}

let lastTime = 0;
let slowFrames = 0, qualityReduced = false;

function animate(now) {
  animationId = requestAnimationFrame(animate);
  if (document.hidden) { lastTime = now; return; }
  const delta = Math.min((now - (lastTime || now)) / 1000, 0.05);
  lastTime = now;

  progress = normalMotion() ? lerp(progress, targetProgress, 1 - Math.exp(-delta * 7)) : targetProgress;
  storyRaw = normalMotion() ? lerp(storyRaw, targetStoryRaw, 1 - Math.exp(-delta * 10)) : targetStoryRaw;
  smoothX = lerp(smoothX, normalMotion() ? pointerX : 0, 0.035);
  smoothY = lerp(smoothY, normalMotion() ? pointerY : 0, 0.035);

  const chapterState = chapterStateAt(storyRaw, reducedMotion.matches);
  document.dispatchEvent(new CustomEvent('storyframe', {
    detail: { state: chapterState, raw: storyRaw, reduced: reducedMotion.matches },
  }));

  const frame = frameAt(progress, viewport.mobile, reducedMotion.matches);
  const time = normalMotion() ? now / 1000 : 0;
  const response = pointerMotion.step(delta, pointerX, pointerY, reducedMotion.matches);
  const travel = smooth(0.43, 0.52, progress);
  const petalResponse = (1 - travel) * (viewport.mobile ? 0.55 : 1);
  petalTime.value = time;
  petalFlow.value.set(response.flowX, response.flowY);
  petalMotion.value = normalMotion() ? 1 - travel : 0;

  sculpture.position.set(frame.x + response.x * 0.28 * petalResponse, frame.y + (Math.sin(time * 0.7) * 0.06 - response.y * 0.16) * petalResponse, 0);
  sculpture.scale.setScalar(frame.scale);
  sculpture.rotation.set(frame.rx - response.y * 0.18 * petalResponse, frame.ry + (response.x * 0.36 + Math.sin(time * 0.25) * 0.07) * petalResponse, frame.rz - response.vx * 0.035 * petalResponse);
  sculpture.visible = progress < 0.82;

  for (const pivot of petals) {
    const i = pivot.userData.index;
    const pose = petalPose(frame.open, i);
    const angle = pivot.userData.angle;
    const flutter = normalMotion() ? Math.sin(time * 1.65 + i * 0.83) * 0.025 : 0;
    const flex = ((response.x * Math.cos(angle) - response.y * Math.sin(angle)) * 0.10 + response.energy * Math.sin(time * 3.1 + i) * 0.07 + flutter) * petalResponse;
    pivot.rotation.x = response.flowX * Math.sin(angle) * 0.07 * petalResponse;
    pivot.rotation.y = angle + pose.amount * 0.22 + response.flowY * Math.cos(angle) * 0.055 * petalResponse;
    pivot.rotation.z = pose.hinge + flex;
    const radius = pose.radius + response.energy * 0.09 * petalResponse;
    pivot.position.set(Math.cos(pivot.rotation.y) * radius, -1.55, -Math.sin(pivot.rotation.y) * radius);
  }
  for (let i = 0; i < ribbons.length; i++) {
    ribbons[i].rotation.z = i * 0.65 + time * 0.035 + response.x * 0.2 * petalResponse;
    ribbons[i].material.opacity = (0.12 + frame.open * 0.08) * (1 - travel);
  }

  destination.visible = progress > (reducedMotion.matches ? 0.82 : 0.64);
  const arrival = smooth(0.77, 0.93, progress);
  const storyU = storyRaw > 0 ? clamp(storyRaw, 0, 1) : 0;
  const companion = companionAt(storyU, viewport.mobile, camera.aspect, frame.fov, frame.cameraZ, reducedMotion.matches);
  const mouseStrength = arrival * (viewport.mobile ? 0.34 : 0.9);
  const float = normalMotion() ? Math.sin(time * 0.85) * 0.085 : 0;
  const distToJelly = reducedMotion.matches ? frame.cameraZ : frame.cameraZ - companion.z;
  const halfWidth = Math.tan(frame.fov * Math.PI / 360) * distToJelly * camera.aspect;
  const edgeLimit = Math.max(0.08, halfWidth - (viewport.mobile ? 0.62 : 1.15));
  const targetX = lerp(0, companion.x, arrival);
  const followX = clamp(targetX + response.x * 0.50 * mouseStrength, -edgeLimit, edgeLimit);

  destination.position.set(
    followX,
    lerp(0, companion.y, arrival) + float - response.y * 0.34 * mouseStrength,
    companion.z
  );
  destination.scale.setScalar(
    lerp(0.5, companion.scale, arrival) * (reducedMotion.matches ? 1 : smooth(0.64, 0.69, progress))
  );
  destination.rotation.set(
    companion.rx + Math.sin(time * 0.4) * 0.035 - response.y * 0.24 * mouseStrength,
    companion.ry + Math.sin(time * 0.2) * 0.09 + response.x * 0.55 * mouseStrength,
    companion.rz + Math.sin(time * 0.55) * 0.035 - (response.x * 0.28 + response.vx * 0.05) * mouseStrength
  );

  const swimResponse = normalMotion() ? {
    ...response,
    flowX: clamp(response.flowX + companion.flowBiasX, -1.5, 1.5),
    energy: clamp(response.energy + companion.swimBoost * 0.55, 0, 1),
  } : response;
  jellyfish.update(time, reducedMotion.matches, swimResponse, delta);
  jellyfish.setHandoff(normalMotion() ? companion.fade : 0);

  const deepVisibility = normalMotion() ? smooth(0.72, 0.90, progress) : 0;
  if (deepMotes) {
    deepMotes.material.opacity = deepVisibility * 0.42;
    deepMotes.position.set(smoothX * -0.22, Math.sin(time * 0.28) * 0.14 + smoothY * 0.16, 0);
  }
  for (let i = 0; i < waterHalos.length; i++) {
    waterHalos[i].material.opacity = deepVisibility * (0.11 + 0.04 * storyU);
    waterHalos[i].rotation.z = i * 0.9 + time * (0.025 - i * 0.012) + smoothX * 0.12;
  }

  flightDust.material.opacity = normalMotion() ? smooth(0.50, 0.60, progress) * (1 - smooth(0.80, 0.90, progress)) * 0.4 : 0;
  camera.position.set(smoothX * 0.025 * travel, smoothY * -0.02 * travel, frame.cameraZ);
  camera.lookAt(camera.position.x, camera.position.y, camera.position.z - 20);
  if (Math.abs(camera.fov - frame.fov) > 0.001) { camera.fov = frame.fov; camera.updateProjectionMatrix(); }

  const openingOpacity = 1 - ease(clamp(progress / 0.13, 0, 1));
  openingCopy.style.opacity = openingOpacity;
  openingCopy.style.transform = `translateY(${-progress * 100}px)`;
  unfoldCopy.style.opacity = smooth(0.16, 0.23, progress) * (1 - smooth(0.39, 0.47, progress));
  passageCopy.style.opacity = 1 - smooth(0.60, 0.66, progress);
  const beyondEnter = normalMotion() ? smooth(0.80, 0.90, progress) : 1;
  endingCopy.style.opacity = beyondEnter * chapterState.beyondOpacity;
  endingCopy.style.transform = normalMotion() ? `translate3d(0, ${(1 - beyondEnter) * 20 + chapterState.beyondY}px, 0)` : '';

  renderer.render(scene, camera);

  if (delta > 0.04 && progress > 0.01) slowFrames++;
  else slowFrames = Math.max(0, slowFrames - 1);
  if (slowFrames > 75 && !qualityReduced) {
    renderer.setPixelRatio(1); renderer.transmissionResolutionScale = 0.4; qualityReduced = true;
  }
}

addEventListener('resize', () => {
  const wasMobile = viewport.mobile;
  viewport.mobile = compactViewport.matches;
  if (camera && renderer) {
    if (wasMobile !== viewport.mobile && !qualityReduced) {
      renderer.setPixelRatio(Math.min(devicePixelRatio, viewport.mobile ? 1.4 : 1.75));
      renderer.transmissionResolutionScale = viewport.mobile ? 0.5 : 0.75;
    }
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  }
  readScroll();
});
document.fonts.ready.then(readScroll);
if ('ResizeObserver' in window) {
  const storyResize = new ResizeObserver(readScroll);
  storyResize.observe(storyTrack);
}

function showFallback() {
  document.querySelector('#fallback').hidden = false;
  document.querySelector('#palette').hidden = true;
  status.classList.add('loaded');
  document.documentElement.dataset.renderer = 'fallback';
  syncImmersiveMode();
}

try { init(); } catch (error) { console.error('3D initialization failed:', error); showFallback(); }
