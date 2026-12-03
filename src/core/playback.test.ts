import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advancePlayback,
  computeCoordinateReadouts,
  getMoveDurationSec,
  interpolateMovePosition,
} from './playback';
import { MoveType, WorkingPlane, ncCoord, ncMove } from './types';

function makeMove(
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  f: number,
  type: MoveType = MoveType.Linear,
  guid = 'm1'
): ncMove {
  const m = new ncMove();
  m.MoveGuid = guid;
  m.Type = type;
  m.P0 = new ncCoord(x0, y0, z0);
  m.P = new ncCoord(x1, y1, z1);
  m.Length = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
  m.F = f;
  m.S = 10000;
  m.ToolNb = 1;
  return m;
}

test('getMoveDurationSec uses feed rate in units/min correctly', () => {
  // 60 mm at F600 (10 mm/s) => 6 seconds
  const slow = makeMove(0, 0, 0, 60, 0, 0, 600);
  assert.ok(Math.abs(getMoveDurationSec(slow) - 6.0) < 1e-6);

  // 60 mm at F1200 (20 mm/s) => 3 seconds
  const fast = makeMove(0, 0, 0, 60, 0, 0, 1200);
  assert.ok(Math.abs(getMoveDurationSec(fast) - 3.0) < 1e-6);
});

test('advancePlayback steps at feed rate and crosses move boundaries accurately', () => {
  const m0 = makeMove(0, 0, 0, 10, 0, 0, 600, MoveType.Linear, 'm0'); // 10 mm/s -> 1.0s
  const m1 = makeMove(10, 0, 0, 10, 20, 0, 1200, MoveType.Linear, 'm1'); // 20 mm/s -> 1.0s
  const moves = [m0, m1];

  // After 0.5s at 1x -> halfway through m0
  let s = advancePlayback(moves, { moveIndex: 0, progress: 0, finished: false }, 0.5, 1);
  assert.equal(s.moveIndex, 0);
  assert.ok(Math.abs(s.progress - 0.5) < 1e-6);
  assert.equal(s.finished, false);

  // Another 1.0s at 1x -> finishes m0 (0.5s) and runs 0.5s into m1 (0.5)
  s = advancePlayback(moves, s, 1.0, 1);
  assert.equal(s.moveIndex, 1);
  assert.ok(Math.abs(s.progress - 0.5) < 1e-6);
  assert.equal(s.finished, false);

  // 0.25s at 4x (1.0s sim time) -> finishes m1
  s = advancePlayback(moves, s, 0.25, 4);
  assert.equal(s.moveIndex, 1);
  assert.equal(s.progress, 1);
  assert.equal(s.finished, true);
});

test('interpolateMovePosition follows circular arc midpoints rather than straight chord', () => {
  const arc = new ncMove();
  arc.MoveGuid = 'arc1';
  arc.Type = MoveType.CircularCCW;
  arc.WorkPlane = WorkingPlane.XY;
  arc.P0 = new ncCoord(10, 0, 0);
  arc.P = new ncCoord(0, 10, 0);
  arc.C = new ncCoord(0, 0, 0);
  arc.R = 10;
  arc.Length = (Math.PI * 10) / 2;
  arc.F = 600;

  const mid = interpolateMovePosition(arc, 0.5);
  // Halfway on radius-10 CCW quadrant from (10,0) to (0,10) is (~7.071, ~7.071)
  assert.ok(Math.abs(mid.X - Math.SQRT1_2 * 10) < 0.05);
  assert.ok(Math.abs(mid.Y - Math.SQRT1_2 * 10) < 0.05);
  assert.equal(mid.Z, 0);
});

test('computeCoordinateReadouts calculates Current, Buffer, and Distance to Go', () => {
  const m0 = makeMove(0, 0, 10, 20, 0, 10, 600, MoveType.Linear, 'm0');
  const m1 = makeMove(20, 0, 10, 20, 40, 5, 1000, MoveType.Linear, 'm1');
  const moves = [m0, m1];

  // Mid-move on m0 (progress 0.25): Current = (5,0,10), Buffer = (20,0,10), DTG = (15,0,0), len = 15
  const midReadout = computeCoordinateReadouts(moves, 0, 0.25);
  assert.deepEqual(midReadout.current, { X: 5, Y: 0, Z: 10 });
  assert.deepEqual(midReadout.buffer, { X: 20, Y: 0, Z: 10 });
  assert.deepEqual(midReadout.distanceToGo, { X: 15, Y: 0, Z: 0, length: 15 });

  // End of m0 (progress 1.0): Current = (20,0,10), Buffer = next move target (20,40,5), DTG = (0,40,-5)
  const endReadout = computeCoordinateReadouts(moves, 0, 1.0);
  assert.deepEqual(endReadout.current, { X: 20, Y: 0, Z: 10 });
  assert.deepEqual(endReadout.buffer, { X: 20, Y: 40, Z: 5 });
  assert.deepEqual(endReadout.distanceToGo, {
    X: 0,
    Y: 40,
    Z: -5,
    length: m1.Length,
  });
});
