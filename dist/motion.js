export const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
export const smooth = (start, end, value) => {
  const t = clamp((value - start) / (end - start));
  return t * t * (3 - 2 * t);
};

// All motion is a pure function of scroll progress, so scrolling backwards
// retraces the same camera path without triggering separate animations.
export function frameAt(progress, mobile, reduced = false) {
  const initial = mobile
    ? { x: .25, y: -1.25, scale: .58, cameraZ: 9.8 }
    : { x: 1.85, y: .05, scale: 1.04, cameraZ: 9.1 };
  const defaults = { x: 0, y: 0, scale: 1.04, cameraZ: 8.8, fov: 37, rx: .12, ry: 0, rz: 0, open: 1 };
  const unfolded = mobile
    ? { x: -.03, y: 1.5, scale: .34 }
    : { x: -1.85, y: .65, scale: .66 };
  const frames = [
    { p: 0, ...defaults, ...initial, ry: -.7, rz: -.38, open: 0 },
    { p: .28, ...defaults, ...unfolded, rx: .65, ry: .65, rz: -.12 },
    { p: .39, ...defaults, ...unfolded, rx: .65, ry: .85, rz: -.08 },
    { p: .51, ...defaults, scale: mobile ? .78 : 1.12, rx: Math.PI / 2 },
    { p: .60, ...defaults, scale: mobile ? .78 : 1.12, rx: Math.PI / 2, cameraZ: 4.3, fov: 44 },
    { p: .70, ...defaults, scale: mobile ? .78 : 1.12, rx: Math.PI / 2, cameraZ: -.65, fov: 51 },
    { p: .80, ...defaults, scale: mobile ? .78 : 1.12, rx: Math.PI / 2, cameraZ: -4.7, fov: 45 },
    { p: .92, ...defaults, cameraZ: -5.2 },
    { p: 1, ...defaults, cameraZ: -5.2 },
  ];
  const p = clamp(progress);
  let a = frames[0], b = frames[1];
  for (let i = 0; i < frames.length - 1; i++) {
    if (p >= frames[i].p) { a = frames[i]; b = frames[i + 1]; }
  }
  const t = smooth(a.p, b.p, p);
  const result = {};
  for (const key of Object.keys(defaults)) result[key] = a[key] + (b[key] - a[key]) * t;
  // In reduced-motion mode keep a fixed camera and show the open form.
  if (reduced) { result.cameraZ = 9.1; result.fov = 37; }
  return result;
}

export function petalPose(open, index) {
  const amount = smooth(index * .035, .72 + index * .035, open);
  return { amount, hinge: -amount * (1.02 + index % 3 * .07), radius: amount * .95 };
}
