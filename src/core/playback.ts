import { polygonizeArc } from './fao';
import { MoveType, ncCoord, ncMove } from './types';

export interface PlaybackPosition {
  X: number;
  Y: number;
  Z: number;
}

export interface PlaybackState {
  moveIndex: number;
  /** Normalized progress within moves[moveIndex], in [0, 1]. */
  progress: number;
  finished: boolean;
}

export interface CoordinateReadouts {
  current: PlaybackPosition;
  buffer: PlaybackPosition;
  distanceToGo: PlaybackPosition & { length: number };
  feedRate: number;
  spindleSpeed: number;
  toolNumber: number;
  dOffset: number | null;
  moveType: MoveType;
  moveLength: number;
}

export const DEFAULT_RAPID_FEED = 10000; // units / min
export const DEFAULT_CUT_FEED = 500; // fallback units / min when F is unset
export const ZERO_LENGTH_DURATION_SEC = 0.02;

/**
 * Builds or retrieves cached polygonized segments for arc moves so tool interpolation
 * follows the exact 3D arc path rendered by the viewport.
 */
export function getMoveArcSegments(
  move: ncMove,
  cache?: Map<string, ncMove[]>,
  arcSectors = 64
): ncMove[] | null {
  if (move.Type !== MoveType.CircularCW && move.Type !== MoveType.CircularCCW) {
    return null;
  }
  if (cache && move.MoveGuid && cache.has(move.MoveGuid)) {
    return cache.get(move.MoveGuid)!;
  }
  const segs = polygonizeArc(move, arcSectors);
  if (cache && move.MoveGuid) {
    cache.set(move.MoveGuid, segs);
  }
  return segs;
}

/**
 * Computes physical duration (in seconds at 1x speed) for a single ncMove
 * based on its feed rate F (units/min, or G93 inverse time) and move length.
 */
export function getMoveDurationSec(
  move: ncMove,
  rapidFeed = DEFAULT_RAPID_FEED,
  fallbackCutFeed = DEFAULT_CUT_FEED
): number {
  const length = Number.isFinite(move.Length) ? Math.max(0, move.Length) : 0;

  if (move.InvertedF && Number.isFinite(move.F) && move.F > 0) {
    return Math.max(ZERO_LENGTH_DURATION_SEC, 60.0 / move.F);
  }

  let feedPerMin = move.F;
  if (!Number.isFinite(feedPerMin) || feedPerMin <= 0) {
    feedPerMin = move.Type === MoveType.Rapid ? rapidFeed : fallbackCutFeed;
  }

  if (length <= 1e-6) {
    return ZERO_LENGTH_DURATION_SEC;
  }

  const feedPerSec = feedPerMin / 60.0;
  return Math.max(1e-4, length / feedPerSec);
}

/**
 * Interpolates tool coordinates [X, Y, Z] along a move at normalized progress in [0, 1].
 */
export function interpolateMovePosition(
  move: ncMove,
  progress: number,
  arcCache?: Map<string, ncMove[]>
): PlaybackPosition {
  const t = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  if (t <= 0) {
    return { X: move.P0.X, Y: move.P0.Y, Z: move.P0.Z };
  }
  if (t >= 1) {
    return { X: move.P.X, Y: move.P.Y, Z: move.P.Z };
  }

  const segs = getMoveArcSegments(move, arcCache);
  if (segs && segs.length > 0) {
    const scaled = t * segs.length;
    const segIdx = Math.min(segs.length - 1, Math.floor(scaled));
    const localT = scaled - segIdx;
    const seg = segs[segIdx];
    return {
      X: seg.P0.X + (seg.P.X - seg.P0.X) * localT,
      Y: seg.P0.Y + (seg.P.Y - seg.P0.Y) * localT,
      Z: seg.P0.Z + (seg.P.Z - seg.P0.Z) * localT,
    };
  }

  return {
    X: move.P0.X + (move.P.X - move.P0.X) * t,
    Y: move.P0.Y + (move.P.Y - move.P0.Y) * t,
    Z: move.P0.Z + (move.P.Z - move.P0.Z) * t,
  };
}

/**
 * Advances playback continuously by elapsed real time * speedMultiplier,
 * honoring each move's feed rate and length.
 */
export function advancePlayback(
  moves: ncMove[],
  state: PlaybackState,
  dtSec: number,
  speedMultiplier: number
): PlaybackState {
  if (moves.length === 0) {
    return { moveIndex: 0, progress: 0, finished: true };
  }

  let moveIndex = Math.max(0, Math.min(moves.length - 1, state.moveIndex));
  let progress = Math.max(0, Math.min(1, state.progress));
  let remainingSimSec = Math.max(0, dtSec) * Math.max(0.01, speedMultiplier);

  if (state.finished && moveIndex >= moves.length - 1 && progress >= 1) {
    return { moveIndex: moves.length - 1, progress: 1, finished: true };
  }

  while (remainingSimSec > 1e-9) {
    const move = moves[moveIndex];
    const duration = getMoveDurationSec(move);
    const remainingInMove = Math.max(0, (1 - progress) * duration);

    if (remainingSimSec < remainingInMove) {
      progress += remainingSimSec / duration;
      remainingSimSec = 0;
    } else {
      remainingSimSec -= remainingInMove;
      if (moveIndex >= moves.length - 1) {
        progress = 1;
        return { moveIndex, progress, finished: true };
      }
      moveIndex += 1;
      progress = 0;
    }
  }

  return { moveIndex, progress, finished: false };
}

function safeCoord(c: ncCoord): PlaybackPosition {
  return {
    X: Number.isFinite(c.X) ? c.X : 0,
    Y: Number.isFinite(c.Y) ? c.Y : 0,
    Z: Number.isFinite(c.Z) ? c.Z : 0,
  };
}

/**
 * Computes the three CNC DRO coordinate sets:
 * - current: live interpolated tool coordinates
 * - buffer: next target (go-to) coordinates
 * - distanceToGo: vector (buffer - current) and remaining distance to target
 */
export function computeCoordinateReadouts(
  moves: ncMove[],
  moveIndex: number,
  progress: number,
  arcCache?: Map<string, ncMove[]>
): CoordinateReadouts {
  if (moves.length === 0) {
    return {
      current: { X: 0, Y: 0, Z: 0 },
      buffer: { X: 0, Y: 0, Z: 0 },
      distanceToGo: { X: 0, Y: 0, Z: 0, length: 0 },
      feedRate: 0,
      spindleSpeed: 0,
      toolNumber: 0,
      dOffset: null,
      moveType: MoveType.Rapid,
      moveLength: 0,
    };
  }

  const idx = Math.max(0, Math.min(moves.length - 1, moveIndex));
  const t = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const curMove = moves[idx];
  const current = interpolateMovePosition(curMove, t, arcCache);

  // If resting at the end of move `idx` (e.g. paused/scrubbed to move `idx`)
  // and there is a following move, the next go-to coordinate is moves[idx + 1].P.
  // While actively traversing move `idx` (t < 1), the target coordinate is curMove.P.
  const atEndOfMove = t >= 1 - 1e-6;
  const hasNext = idx + 1 < moves.length;
  const targetMove = atEndOfMove && hasNext ? moves[idx + 1] : curMove;
  const buffer = safeCoord(targetMove.P);

  const dx = buffer.X - current.X;
  const dy = buffer.Y - current.Y;
  const dz = buffer.Z - current.Z;

  let remainingLen: number;
  if (atEndOfMove) {
    remainingLen = hasNext && Number.isFinite(targetMove.Length) ? targetMove.Length : 0;
  } else if (curMove.Type === MoveType.CircularCW || curMove.Type === MoveType.CircularCCW) {
    remainingLen = Number.isFinite(curMove.Length) ? Math.max(0, (1 - t) * curMove.Length) : Math.hypot(dx, dy, dz);
  } else {
    remainingLen = Math.hypot(dx, dy, dz);
  }

  return {
    current,
    buffer,
    distanceToGo: {
      X: Math.abs(dx) < 1e-7 ? 0 : dx,
      Y: Math.abs(dy) < 1e-7 ? 0 : dy,
      Z: Math.abs(dz) < 1e-7 ? 0 : dz,
      length: Math.abs(remainingLen) < 1e-7 ? 0 : remainingLen,
    },
    feedRate: Number.isFinite(curMove.F) ? curMove.F : 0,
    spindleSpeed: Number.isFinite(curMove.S) ? curMove.S : 0,
    toolNumber: curMove.ToolNb,
    dOffset: curMove.DOffset ?? null,
    moveType: curMove.Type,
    moveLength: Number.isFinite(curMove.Length) ? curMove.Length : 0,
  };
}
