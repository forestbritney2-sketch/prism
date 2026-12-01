import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { STORY_STOPS, storyProgressAt, chapterStateAt, companionAt, chapterTargetScroll } from './dist/chapter-timeline.js';

test('companion trajectory starts at exact Chapter 03 arrival pose and stays continuous across desktop and mobile', () => {
  for (const [mobile, aspect] of [[false, 16 / 10], [false, 16 / 9], [true, 390 / 844]]) {
    const halfWidth = Math.tan(37 * Math.PI / 360) * (-5.2 + 13.6) * aspect;
    const expectedX0 = mobile ? 0.05 : Math.min(1.95, Math.max(0.8, halfWidth - 1.9));
    const start = companionAt(0, mobile, aspect, 37, -5.2, false);
    assert.ok(Math.abs(start.x - expectedX0) < 1e-9);
    assert.equal(start.y, mobile ? 1.5 : 0.5);
    assert.equal(start.z, -13.6);
    assert.equal(start.scale, mobile ? 0.52 : 1.03);
    assert.equal(start.fade, 0);

    let prev = start;
    const forward = [];
    for (let step = 0; step <= 1000; step++) {
      const u = step / 1000;
      const frame = companionAt(u, mobile, aspect, 37, -5.2, false);
      for (const value of Object.values(frame)) assert.ok(Number.isFinite(value));
      assert.ok(Math.abs(frame.x - prev.x) < 0.05);
      assert.ok(Math.abs(frame.y - prev.y) < 0.03);
      assert.ok(Math.abs(frame.scale - prev.scale) < 0.02);
      assert.ok(frame.fade >= 0 && frame.fade <= 0.3);
      forward.push(frame);
      prev = frame;
    }

    // Verify swimming stages: left in Works, right in Contact
    const worksPose = companionAt(STORY_STOPS.works, mobile, aspect, 37, -5.2, false);
    const contactPose = companionAt(STORY_STOPS.contact, mobile, aspect, 37, -5.2, false);
    assert.ok(worksPose.x < 0);
    assert.ok(contactPose.x > 0);

    // Reverse scroll retraces identical frames
    for (let step = 1000; step >= 0; step--) {
      assert.deepEqual(companionAt(step / 1000, mobile, aspect, 37, -5.2, false), forward[step]);
    }
  }
});

test('chapters 04, 05, 06 fade cleanly one-by-one without overlapping at full opacity', () => {
  for (let step = -100; step <= 1000; step++) {
    const raw = step / 1000;
    const state = chapterStateAt(raw, false);
    const opacities = [state.beyondOpacity, state.about.opacity, state.works.opacity, state.contact.opacity];
    for (const op of opacities) assert.ok(op >= 0 && op <= 1);
    const strongVisible = opacities.filter(op => op > 0.55);
    assert.ok(strongVisible.length <= 1, `Expected at most one primary chapter at raw=${raw}`);
  }

  const atAbout = chapterStateAt(STORY_STOPS.about, false);
  assert.equal(atAbout.about.opacity, 1);
  assert.equal(atAbout.about.y, 0);
  assert.equal(atAbout.chapterId, 'about');

  const atWorks = chapterStateAt(STORY_STOPS.works, false);
  assert.equal(atWorks.works.opacity, 1);
  assert.equal(atWorks.works.y, 0);
  assert.equal(atWorks.chapterId, 'works');

  const atContact = chapterStateAt(STORY_STOPS.contact, false);
  assert.equal(atContact.contact.opacity, 1);
  assert.equal(atContact.contact.y, 0);
  assert.equal(atContact.chapterId, 'contact');

  // Final scroll end remains solidly on Contact
  const atEnd = chapterStateAt(1, false);
  assert.equal(atEnd.contact.opacity, 1);
  assert.equal(atEnd.contact.y, 0);
});

test('navigation targets land on crisp fully-revealed chapter stops', () => {
  const metrics = {
    trackTop: 4140,
    trackSpan: 2700,
    maxScroll: 6840,
    sectionTops: { home: 0, journey: 1170, passage: 2295, beyond: 3915, about: 4140, works: 4140, contact: 4140 },
  };
  for (const id of ['about', 'works', 'contact']) {
    const scrollY = chapterTargetScroll(id, metrics, false);
    const { raw } = storyProgressAt(scrollY, metrics.trackTop, metrics.trackSpan + 900, 900);
    const state = chapterStateAt(raw, false);
    assert.equal(state[id].opacity, 1);
    assert.equal(state[id].interactive, true);
  }
  assert.equal(chapterTargetScroll('home', metrics, false), 0);
});

test('reduced motion keeps all reading chapters visible without drift', () => {
  for (const raw of [-0.2, 0, 0.2, 0.55, 0.95]) {
    const state = chapterStateAt(raw, true);
    for (const key of ['about', 'works', 'contact']) {
      assert.equal(state[key].opacity, 1);
      assert.equal(state[key].y, 0);
      assert.equal(state[key].interactive, true);
    }
  }
});

test('all DOM selectors and asset paths in dist/index.html match JS and CSS modules', () => {
  const html = fs.readFileSync(new URL('./dist/index.html', import.meta.url), 'utf8');
  for (const file of ['app.js', 'homepage.js', 'chapter-motion.js']) {
    const code = fs.readFileSync(new URL(`./dist/${file}`, import.meta.url), 'utf8');
    for (const match of code.matchAll(/(?:querySelector|getElementById)\('([^']+)'\)/g)) {
      const sel = match[1];
      if (sel.startsWith('#')) {
        const id = sel.slice(1).split(' ')[0];
        assert.ok(html.includes(`id="${id}"`), `${file} expects #${id} in index.html`);
      } else if (sel.startsWith('.')) {
        const cls = sel.slice(1).split(/[\s.[]/)[0];
        assert.ok(html.includes(cls), `${file} expects .${cls} in index.html`);
      }
    }
  }
  assert.match(html, /src="\.\/assets\/portfolio\/seabirds\.webp"/);
  assert.ok(fs.existsSync(new URL('./dist/assets/portfolio/seabirds.webp', import.meta.url)));
  assert.doesNotMatch(html, /xiangxiang\.jpg/);
  assert.equal(fs.existsSync(new URL('./dist/assets/xiangxiang.jpg', import.meta.url)), false);
});
test('flow chapter anchors clear fixed controls and still respect scroll boundaries', () => {
  const metrics = {
    trackTop: 1800, trackSpan: 1200, maxScroll: 3200,
    sectionTops: { about: 1800, works: 2380, contact: 3600 },
    sectionInsets: { about: 68, works: 68, contact: 68 },
  };
  assert.equal(chapterTargetScroll('about', metrics, true), 1732);
  assert.equal(chapterTargetScroll('works', metrics, true), 2312);
  assert.equal(chapterTargetScroll('contact', metrics, true), 3200);
  assert.equal(chapterTargetScroll('home', metrics, true), 0);
  assert.equal(chapterTargetScroll('works', metrics), 2448);
});
