const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

// An underdamped body and a slower current: the bell follows first, then
// the tentacles catch up. Fixed substeps keep fast sweeps stable at low FPS.
export function createPointerMotion() {
  const state = { x: 0, y: 0, vx: 0, vy: 0, flowX: 0, flowY: 0, energy: 0, kick: 0 };
  let lagX = 0, lagY = 0;
  return {
    state,
    poke() { state.kick = 1; state.vy -= 1.4; },
    step(delta, targetX, targetY, reduced = false) {
      if (reduced) {
        for (const key of Object.keys(state)) state[key] = 0;
        lagX = lagY = 0;
        return state;
      }
      const dt = clamp(delta, 0, .08);
      const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
      const h = dt / steps;
      for (let i = 0; i < steps; i++) {
        state.vx += ((clamp(targetX, -1, 1) - state.x) * 48 - state.vx * 9) * h;
        state.vy += ((clamp(targetY, -1, 1) - state.y) * 48 - state.vy * 9) * h;
        state.x += state.vx * h; state.y += state.vy * h;
        lagX += (state.x - lagX) * (1 - Math.exp(-h * 2.6));
        lagY += (state.y - lagY) * (1 - Math.exp(-h * 2.6));
      }
      state.flowX = clamp((lagX - state.x) * 1.9 - state.vx * .12, -1.5, 1.5);
      state.flowY = clamp((lagY - state.y) * 1.9 - state.vy * .12, -1.5, 1.5);
      const force = clamp(Math.hypot(state.vx, state.vy) / 4 + state.kick * .75, 0, 1);
      state.energy += (force - state.energy) * (1 - Math.exp(-dt * 5));
      state.kick *= Math.exp(-dt * 4.5);
      return state;
    },
  };
}
