import test from 'node:test';
import assert from 'node:assert/strict';
import { frameAt, petalPose } from './dist/motion.js';

test('camera crosses the sculpture continuously and keeps moving forward', () => {
  for (const mobile of [false, true]) {
    let previous = frameAt(.51, mobile);
    for (let step = 511; step <= 1000; step++) {
      const frame = frameAt(step / 1000, mobile);
      assert.ok(Object.values(frame).every(Number.isFinite));
      assert.ok(frame.cameraZ <= previous.cameraZ + 1e-8);
      assert.ok(Math.abs(frame.cameraZ - previous.cameraZ) < .09);
      assert.ok(frame.fov >= 37 && frame.fov <= 51);
      previous = frame;
    }
    assert.ok(frameAt(.6, mobile).cameraZ > 0);
    assert.ok(frameAt(.8, mobile).cameraZ < -4);
  }
});

test('all nine blades open on their hinges and leave an aperture', () => {
  for (let index = 0; index < 9; index++) {
    assert.equal(petalPose(0, index).amount, 0);
    const opened = petalPose(1, index);
    assert.equal(opened.amount, 1);
    assert.ok(opened.hinge < -1);
    assert.ok(opened.radius >= .9);
  }
  assert.ok(petalPose(.3, 0).amount > petalPose(.3, 8).amount);
});

test('reduced motion removes the camera fly-through and field-of-view change', () => {
  for (const mobile of [false, true]) {
    for (let step = 0; step <= 100; step++) {
      const frame = frameAt(step / 100, mobile, true);
      assert.equal(frame.cameraZ, 9.1);
      assert.equal(frame.fov, 37);
    }
  }
});
