import { ArcType, MoveType, WorkingPlane, ncCoord, ncMove } from './types';
import { ncTree } from './util';

export class Input {
  Value: number;

  constructor(d?: number) {
    this.Value = d === undefined ? Number.NaN : d;
  }
}

export class CommandCoord extends ncCoord {
  constructor(x?: number, y?: number, z?: number) {
    super(x, y, z);
  }

  override clone(): CommandCoord {
    return new CommandCoord(this.X, this.Y, this.Z);
  }
}

export interface ncMachineDef {
  XYZRelative: boolean;
  IJKType: ArcType;
  IJKModeAutoDetect: boolean;
  CircularMoveCorrection: boolean;
  HomePosXYZ: ncCoord;
  DefaultWorkPlane: WorkingPlane;
  DefaultRapidSpeed: number;
  ConversionFactorX: number;
  ConversionFactorY: number;
  ConversionFactorZ: number;
  ConversionFactorI: number;
  ConversionFactorJ: number;
  ConversionFactorK: number;
  ConversionFactorR: number;
  ConversionFactorF: number;
  ConversionFactorS: number;
  ConversionFactorAngle: number;
}

export function createDefaultMachineDef(): ncMachineDef {
  return {
    DefaultWorkPlane: WorkingPlane.XY,
    DefaultRapidSpeed: 10000,
    ConversionFactorX: 1.0,
    ConversionFactorY: 1.0,
    ConversionFactorZ: 1.0,
    ConversionFactorI: 1.0,
    ConversionFactorJ: 1.0,
    ConversionFactorK: 1.0,
    ConversionFactorR: 1.0,
    ConversionFactorF: 1.0,
    ConversionFactorS: 1.0,
    ConversionFactorAngle: 1.0,
    CircularMoveCorrection: true,
    XYZRelative: false,
    IJKModeAutoDetect: true,
    IJKType: ArcType.Absolute,
    HomePosXYZ: new ncCoord(0, 0, 0),
  };
}

export function cloneMachineDef(def: ncMachineDef): ncMachineDef {
  return {
    ...def,
    HomePosXYZ: def.HomePosXYZ.clone(),
  };
}

export enum CommandLink {
  None = 0,
  Move = 1,
  SetFS = 2,
  SetXYZAbsolute = 3,
  SetIJKAbsolute = 4,
  SetXYZRelative = 5,
  SetIJKRelative = 6,
  SetWorkingPlaneXY = 7,
  SetWorkingPlaneXZ = 8,
  SetWorkingPlaneYZ = 9,
  SetReference = 10,
  WorkOffset = 11,
  Scale = 12,
  Rotate = 13,
  SubCall = 14,
  SubStart = 15,
  SubEnd = 16,
  ToolCall = 17,
  ToolOffsetD = 18,
}

export class Command {
  CmdLink: CommandLink = CommandLink.None;
  Line = 0;
  Block = 0;
  IsReference = false;
  IsUpdated = false;

  constructor(l = 0, b = 0, cl: CommandLink = CommandLink.None) {
    this.Line = l;
    this.Block = b;
    this.CmdLink = cl;
  }
}

export enum SetFMode {
  None = 0,
  Normal = 1,
  Inverted = 2,
}

export class SetFS extends Command {
  FeedRate: Input;
  FMode: SetFMode;
  SpindleSpeed: Input;

  constructor(l: number, b: number, f: Input, s: Input, _e: Input, mode: SetFMode = SetFMode.None) {
    super(l, b, CommandLink.SetFS);
    this.FeedRate = f;
    this.FMode = mode;
    this.SpindleSpeed = s;
  }
}

export class SetReference extends Command {
  Reset = false;
  P = new CommandCoord();
  A = new CommandCoord();

  constructor(l: number, b: number, reset = false) {
    super(l, b, CommandLink.SetReference);
    this.Reset = reset;
  }
}

export class WorkOffSet extends Command {
  XYZOffSet = new CommandCoord();
  RotOffSet = new CommandCoord();

  constructor(l: number, b: number) {
    super(l, b, CommandLink.WorkOffset);
  }
}

export class Scale extends Command {
  ScaleFactor = new CommandCoord(1, 1, 1);
  ScaleCenter = new CommandCoord(0, 0, 0);

  constructor(l: number, b: number) {
    super(l, b, CommandLink.Scale);
  }
}

export class Rotate extends Command {
  RotateAngle = new Input(0.0);
  RotateCenter = new CommandCoord(0, 0, 0);

  constructor(l: number, b: number) {
    super(l, b, CommandLink.Rotate);
  }
}

export class SubCall extends Command {
  SubName = '';
  Repetition = new Input(1);

  constructor(l: number, b: number) {
    super(l, b, CommandLink.SubCall);
  }
}

export class SubStart extends Command {
  SubName = 'Sub';

  constructor(l: number, b: number) {
    super(l, b, CommandLink.SubStart);
  }
}

export class ToolCall extends Command {
  ToolNb: number;

  constructor(l: number, b: number, nb: number) {
    super(l, b, CommandLink.ToolCall);
    this.ToolNb = nb;
  }
}

export class DOffsetCall extends Command {
  DCode: number;

  constructor(l: number, b: number, nb: number) {
    super(l, b, CommandLink.ToolOffsetD);
    this.DCode = nb;
  }
}

class Vec {
  X: number;
  Y: number;
  Z: number;

  constructor(x?: number | ncCoord | CommandCoord, y?: number | ncCoord | CommandCoord, z?: number) {
    if (x === undefined) {
      this.X = 0;
      this.Y = 0;
      this.Z = 0;
    } else if (typeof x === 'number') {
      if (y === undefined) {
        this.X = x;
        this.Y = x;
        this.Z = x;
      } else {
        this.X = x;
        this.Y = typeof y === 'number' ? y : 0;
        this.Z = z ?? 0;
      }
    } else if (y !== undefined && typeof y !== 'number') {
      this.X = y.X - x.X;
      this.Y = y.Y - x.Y;
      this.Z = y.Z - x.Z;
    } else {
      this.X = x.X;
      this.Y = x.Y;
      this.Z = x.Z;
    }
  }

  static Normalyze(v: Vec): Vec {
    const norm = Vec.VecNorm(v);
    return new Vec(v.X / norm, v.Y / norm, v.Z / norm);
  }

  static Scale(v: Vec, s: number): Vec {
    return new Vec(v.X * s, v.Y * s, v.Z * s);
  }

  static VecNorm(v: Vec): number {
    return Math.sqrt(v.X * v.X + v.Y * v.Y + v.Z * v.Z);
  }

  static VecDotProduct(v0: Vec, v1: Vec): number {
    return v0.X * v1.X + v0.Y * v1.Y + v0.Z * v1.Z;
  }

  static VecCrossProduct(v0: Vec, v1: Vec): Vec {
    return new Vec(
      v0.Y * v1.Z - v0.Z * v1.Y,
      -v0.X * v1.Z + v0.Z * v1.X,
      v0.X * v1.Y - v0.Y * v1.X
    );
  }

  static MatVecProduct(m: number[][], v: Vec): Vec {
    return new Vec(
      m[0][0] * v.X + m[0][1] * v.Y + m[0][2] * v.Z,
      m[1][0] * v.X + m[1][1] * v.Y + m[1][2] * v.Z,
      m[2][0] * v.X + m[2][1] * v.Y + m[2][2] * v.Z
    );
  }
}

class Mat {
  static MatDet(m: number[][]): number {
    return (
      m[0][0] * m[1][1] * m[2][2] +
      m[0][1] * m[1][2] * m[2][0] +
      m[0][2] * m[1][0] * m[2][1] -
      m[0][2] * m[1][1] * m[2][0] -
      m[0][1] * m[1][0] * m[2][2] -
      m[0][0] * m[1][2] * m[2][1]
    );
  }

  static MatInv(m: number[][]): number[][] {
    const det = Mat.MatDet(m);
    return [
      [
        (m[1][1] * m[2][2] - m[1][2] * m[2][1]) / det,
        -(m[0][1] * m[2][2] - m[0][2] * m[2][1]) / det,
        (m[0][1] * m[1][2] - m[0][2] * m[1][1]) / det,
      ],
      [
        -(m[1][0] * m[2][2] - m[1][2] * m[2][0]) / det,
        (m[0][0] * m[2][2] - m[0][2] * m[2][0]) / det,
        -(m[0][0] * m[1][2] - m[0][2] * m[1][0]) / det,
      ],
      [
        (m[1][0] * m[2][1] - m[1][1] * m[2][0]) / det,
        -(m[0][0] * m[2][1] - m[0][1] * m[2][0]) / det,
        (m[0][0] * m[1][1] - m[0][1] * m[1][0]) / det,
      ],
    ];
  }
}

export function polygonizeArc(move: ncMove, arcsec: number, arcout = false): ncMove[] {
  const polygonization: ncMove[] = [];

  let V0 = new Vec(move.C, move.P0);
  let V1 = new Vec(move.C, move.P);
  let V2 = new Vec(0, 0, 1);

  if (move.WorkPlane === WorkingPlane.XY) {
    V0 = new Vec(new ncCoord(move.C.X, move.C.Y, move.P0.Z), move.P0);
    V1 = new Vec(new ncCoord(move.C.X, move.C.Y, move.P0.Z), new ncCoord(move.P.X, move.P.Y, move.P0.Z));
    V2 = new Vec(new ncCoord(0, 0, 0), new ncCoord(0, 0, 1));
  } else if (move.WorkPlane === WorkingPlane.XZ) {
    V0 = new Vec(new ncCoord(move.C.X, move.P0.Y, move.C.Z), move.P0);
    V1 = new Vec(new ncCoord(move.C.X, move.P0.Y, move.C.Z), new ncCoord(move.P.X, move.P0.Y, move.P.Z));
    V2 = new Vec(new ncCoord(0, 0, 0), new ncCoord(0, 1, 0));
  } else if (move.WorkPlane === WorkingPlane.YZ) {
    V0 = new Vec(new ncCoord(move.P0.X, move.C.Y, move.C.Z), move.P0);
    V1 = new Vec(new ncCoord(move.P0.X, move.C.Y, move.C.Z), new ncCoord(move.P0.X, move.P.Y, move.P.Z));
    V2 = new Vec(new ncCoord(0, 0, 0), new ncCoord(1, 0, 0));
  }

  const TransformMatrix: number[][] = [
    [1.0, 0.0, 0.0],
    [0.0, 1.0, 0.0],
    [0.0, 0.0, 1.0],
  ];

  const v0Norm = Vec.VecNorm(V0);
  if (v0Norm > 1e-12 && Vec.VecNorm(Vec.Normalyze(V2)) !== 0) {
    const Xt = Vec.Normalyze(V0);
    const Zt = Vec.Normalyze(V2);
    const Yt = Vec.VecCrossProduct(Zt, Xt);

    TransformMatrix[0][0] = Xt.X;
    TransformMatrix[0][1] = Xt.Y;
    TransformMatrix[0][2] = Xt.Z;

    TransformMatrix[1][0] = Yt.X;
    TransformMatrix[1][1] = Yt.Y;
    TransformMatrix[1][2] = Yt.Z;

    TransformMatrix[2][0] = Zt.X;
    TransformMatrix[2][1] = Zt.Y;
    TransformMatrix[2][2] = Zt.Z;
  } else {
    polygonization.push(move.clone());
    return polygonization;
  }

  const V0t = Vec.MatVecProduct(TransformMatrix, V0);
  const V1t = Vec.MatVecProduct(TransformMatrix, V1);

  const radius = Vec.VecNorm(V0t);
  const a0 = Math.atan2(V0t.Y, V0t.X);
  let a1 = Math.atan2(V1t.Y, V1t.X);

  if (Math.abs(a1) < 1e-6) {
    a1 = move.Type === MoveType.CircularCW ? -2 * Math.PI : 2 * Math.PI;
  } else if (Math.abs(a1 - Math.PI) < 1e-6) {
    a1 = move.Type === MoveType.CircularCW ? -Math.PI : Math.PI;
  } else {
    if (move.Type === MoveType.CircularCW) {
      if (a1 > 0) a1 = a1 - 2 * Math.PI;
    } else {
      if (a1 < 0) a1 = a1 + 2 * Math.PI;
    }
  }

  const da = (2 * Math.PI) / arcsec;
  const nseg = Math.max(1, Math.ceil(Math.abs(a1 - a0) / da));

  let P0 = new ncCoord(move.P0.X, move.P0.Y, move.P0.Z);
  const InvTransformMatrix = Mat.MatInv(TransformMatrix);

  for (let i = 1; i <= nseg; i++) {
    const SegMove = move.clone();

    if (!arcout) {
      SegMove.Type = MoveType.Linear;
      SegMove.R = 0.0;
    }

    const angle = a0 + (i * (a1 - a0)) / nseg;
    const cx = radius * Math.cos(angle);
    const cy = radius * Math.sin(angle);

    if (move.WorkPlane === WorkingPlane.YZ) {
      SegMove.P = new ncCoord(
        move.P0.X + (i * (move.P.X - move.P0.X)) / nseg,
        InvTransformMatrix[1][0] * cx + InvTransformMatrix[1][1] * cy + move.C.Y,
        InvTransformMatrix[2][0] * cx + InvTransformMatrix[2][1] * cy + move.C.Z
      );
    } else if (move.WorkPlane === WorkingPlane.XZ) {
      SegMove.P = new ncCoord(
        InvTransformMatrix[0][0] * cx + InvTransformMatrix[0][1] * cy + move.C.X,
        move.P0.Y + (i * (move.P.Y - move.P0.Y)) / nseg,
        InvTransformMatrix[2][0] * cx + InvTransformMatrix[2][1] * cy + move.C.Z
      );
    } else {
      SegMove.P = new ncCoord(
        InvTransformMatrix[0][0] * cx + InvTransformMatrix[0][1] * cy + move.C.X,
        InvTransformMatrix[1][0] * cx + InvTransformMatrix[1][1] * cy + move.C.Y,
        move.P0.Z + (i * (move.P.Z - move.P0.Z)) / nseg
      );
    }

    SegMove.P0 = P0.clone();
    P0 = SegMove.P.clone();
    SegMove.Length = move.Length / nseg;
    polygonization.push(SegMove.clone());
  }

  return polygonization;
}

export class CommandMove extends Command {
  Type: MoveType = MoveType.Undefined;
  P = new CommandCoord();
  C = new CommandCoord();
  R = new Input();
  P0 = new CommandCoord();
  PRef = new CommandCoord();
  POffset = new CommandCoord();
  RotateAngle = 0.0;
  RotateCenter = new CommandCoord(0, 0, 0);
  ScaleFactor: CommandCoord | null = null;
  ScaleCenter: CommandCoord | null = null;
  Length = 0;
  WorkPlane: WorkingPlane = WorkingPlane.XY;
  F = new Input();
  InvertedF = false;
  S = new Input();
  ToolNb = 0;
  DOffset: number | null = null;
  IJKType: ArcType = ArcType.Absolute;
  XYZRelative = false;

  constructor(lOrDef: number | ncMachineDef, b = 0, mt: MoveType = MoveType.Undefined) {
    super(typeof lOrDef === 'number' ? lOrDef : 0, b, CommandLink.Move);
    this.IsReference = true;

    if (typeof lOrDef === 'number') {
      this.Type = mt;
    } else {
      const def = lOrDef;
      this.Type = MoveType.Rapid;
      this.P.X = def.HomePosXYZ.X * def.ConversionFactorX;
      this.P.Y = def.HomePosXYZ.Y * def.ConversionFactorY;
      this.P.Z = def.HomePosXYZ.Z * def.ConversionFactorZ;
      this.S = new Input(0.0);
      this.F = new Input(0.0);
      this.PRef = new CommandCoord(0, 0, 0);
      this.POffset = new CommandCoord(0, 0, 0);
      this.P0 = this.P.clone();
      this.RotateAngle = 0.0;
      this.RotateCenter = new CommandCoord(0, 0, 0);
      this.XYZRelative = def.XYZRelative;
      this.IJKType = def.IJKType;
      this.WorkPlane = def.DefaultWorkPlane;
      this.ToolNb = 0;
      this.DOffset = null;
    }
  }

  clone(): CommandMove {
    const NewMove = new CommandMove(this.Line, this.Block, this.Type);
    NewMove.CmdLink = this.CmdLink;
    NewMove.IsReference = this.IsReference;
    NewMove.IsUpdated = this.IsUpdated;
    NewMove.P = this.P.clone();
    NewMove.C = this.C.clone();
    NewMove.R = new Input(this.R.Value);
    NewMove.F = new Input(this.F.Value);
    NewMove.S = new Input(this.S.Value);
    NewMove.P0 = this.P0.clone();
    NewMove.PRef = this.PRef.clone();
    NewMove.POffset = this.POffset.clone();
    NewMove.RotateAngle = this.RotateAngle;
    NewMove.RotateCenter = this.RotateCenter.clone();
    NewMove.ScaleFactor = this.ScaleFactor ? this.ScaleFactor.clone() : null;
    NewMove.ScaleCenter = this.ScaleCenter ? this.ScaleCenter.clone() : null;
    NewMove.Length = this.Length;
    NewMove.WorkPlane = this.WorkPlane;
    NewMove.InvertedF = this.InvertedF;
    NewMove.ToolNb = this.ToolNb;
    NewMove.DOffset = this.DOffset;
    NewMove.IJKType = this.IJKType;
    NewMove.XYZRelative = this.XYZRelative;
    return NewMove;
  }

  convertMove(): ncMove {
    const m = new ncMove();
    m.Line = this.Line;
    m.Block = this.Block;
    m.Type = this.Type;
    m.P = new ncCoord(this.P.X, this.P.Y, this.P.Z);
    m.C = new ncCoord(this.C.X, this.C.Y, this.C.Z);
    m.R = this.R.Value;
    m.F = this.F.Value;
    m.InvertedF = this.InvertedF;
    m.S = this.S.Value;
    m.P0 = new ncCoord(this.P0.X, this.P0.Y, this.P0.Z);
    m.Length = this.Length;
    m.WorkPlane = this.WorkPlane;
    m.ToolNb = this.ToolNb;
    m.DOffset = this.DOffset;
    return m;
  }

  computeMove(mr: CommandMove, def: ncMachineDef): CommandMove {
    this.propertiesFromRef(mr, def);
    this.defP(mr, def);

    if (this.Type === MoveType.CircularCCW || this.Type === MoveType.CircularCW) {
      if (def.IJKModeAutoDetect) {
        this.autoDetectArc(mr, def);
      }
      this.defC(mr, def);
    }

    this.upDateProperties(mr);
    this.upDateMoveRef(mr);
    return this.clone();
  }

  reComputeCircularMove(def: ncMachineDef): CommandMove {
    let IsValid = false;
    let d = 0.0;
    let R0 = 0.0;
    let R1 = 0.0;
    let Alpha = 0.0;
    let tol = 0.0;

    if (this.Type === MoveType.CircularCW || this.Type === MoveType.CircularCCW) {
      if (this.WorkPlane === WorkingPlane.YZ) {
        d = Math.hypot(this.P.Y - this.P0.Y, this.P.Z - this.P0.Z);
        R0 = Math.hypot(this.C.Y - this.P0.Y, this.C.Z - this.P0.Z);
        R1 = Math.hypot(this.P.Y - this.C.Y, this.P.Z - this.C.Z);
        this.C.X = this.P.X;
      } else if (this.WorkPlane === WorkingPlane.XZ) {
        d = Math.hypot(this.P.X - this.P0.X, this.P.Z - this.P0.Z);
        R0 = Math.hypot(this.C.X - this.P0.X, this.C.Z - this.P0.Z);
        R1 = Math.hypot(this.P.X - this.C.X, this.P.Z - this.C.Z);
        this.C.Y = this.P.Y;
      } else {
        d = Math.hypot(this.P.X - this.P0.X, this.P.Y - this.P0.Y);
        R0 = Math.hypot(this.C.X - this.P0.X, this.C.Y - this.P0.Y);
        R1 = Math.hypot(this.P.X - this.C.X, this.P.Y - this.C.Y);
        this.C.Z = this.P.Z;
      }

      if (Number.isNaN(this.R.Value)) {
        tol = Math.max(R0, R1) / 100;
        this.R = new Input(0.0);
        if (Math.abs(R0 - R1) < tol) {
          if (Math.abs(R0 * 2 - d) < tol || R0 * 2 > d) {
            IsValid = true;
            this.R.Value = R0;
          }
        } else if (def.CircularMoveCorrection) {
          if (this.WorkPlane === WorkingPlane.YZ) {
            IsValid = true;
            Alpha = Math.atan2(this.P.Z - this.C.Z, this.P.Y - this.C.Y);
            this.P.Y = this.C.Y + R0 * Math.cos(Alpha);
            this.P.Z = this.C.Z + R0 * Math.sin(Alpha);
            this.R.Value = R0;
          } else if (this.WorkPlane === WorkingPlane.XZ) {
            IsValid = true;
            Alpha = Math.atan2(this.P.Z - this.C.Z, this.P.X - this.C.X);
            this.P.X = this.C.X + R0 * Math.cos(Alpha);
            this.P.Z = this.C.Z + R0 * Math.sin(Alpha);
            this.R.Value = R0;
          } else {
            IsValid = true;
            Alpha = Math.atan2(this.P.Y - this.C.Y, this.P.X - this.C.X);
            this.P.X = this.C.X + R0 * Math.cos(Alpha);
            this.P.Y = this.C.Y + R0 * Math.sin(Alpha);
            this.R.Value = R0;
          }
        }
      } else {
        const isCW = this.Type === MoveType.CircularCW;
        this.R.Value = Math.abs(this.R.Value);

        if (this.R.Value * 2 < d && def.CircularMoveCorrection) {
          this.R.Value = d / 2.0;
        }

        if (d > 1e-12) {
          const hDist = Math.sqrt(Math.max(0, this.R.Value * this.R.Value - (d / 2.0) * (d / 2.0)));
          const sign = isCW ? 1 : -1;

          if (this.WorkPlane === WorkingPlane.YZ) {
            const Y2 = (this.P0.Y + this.P.Y) / 2.0;
            const Z2 = (this.P0.Z + this.P.Z) / 2.0;
            IsValid = true;
            this.C.X = this.P.X;
            const dy = hDist * (((this.P.Z - this.P0.Z) / d) * sign);
            const dz = hDist * (((this.P0.Y - this.P.Y) / d) * sign);
            this.C.Y = Y2 + dy;
            this.C.Z = Z2 + dz;
            this.getArcProperties();
            const Larc = this.Length;
            this.C.Y = Y2 - dy;
            this.C.Z = Z2 - dz;
            this.getArcProperties();
            if (Larc < this.Length) {
              this.C.Y = Y2 + dy;
              this.C.Z = Z2 + dz;
            }
            this.getArcProperties();
          } else if (this.WorkPlane === WorkingPlane.XZ) {
            const X2 = (this.P0.X + this.P.X) / 2.0;
            const Z2 = (this.P0.Z + this.P.Z) / 2.0;
            IsValid = true;
            this.C.Y = this.P.Y;
            const dx = hDist * (((this.P.Z - this.P0.Z) / d) * sign);
            const dz = hDist * (((this.P0.X - this.P.X) / d) * sign);
            this.C.X = X2 + dx;
            this.C.Z = Z2 + dz;
            this.getArcProperties();
            const Larc = this.Length;
            this.C.X = X2 - dx;
            this.C.Z = Z2 - dz;
            this.getArcProperties();
            if (Larc < this.Length) {
              this.C.X = X2 + dx;
              this.C.Z = Z2 + dz;
            }
            this.getArcProperties();
          } else {
            const X2 = (this.P0.X + this.P.X) / 2.0;
            const Y2 = (this.P0.Y + this.P.Y) / 2.0;
            IsValid = true;
            this.C.Z = this.P.Z;
            const dx = hDist * (((this.P.Y - this.P0.Y) / d) * sign);
            const dy = hDist * (((this.P0.X - this.P.X) / d) * sign);
            this.C.X = X2 + dx;
            this.C.Y = Y2 + dy;
            this.getArcProperties();
            const Larc = this.Length;
            this.C.X = X2 - dx;
            this.C.Y = Y2 - dy;
            this.getArcProperties();
            if (Larc < this.Length) {
              this.C.X = X2 + dx;
              this.C.Y = Y2 + dy;
            }
            this.getArcProperties();
          }
        }
      }

      if (IsValid) {
        this.getArcProperties();
      } else {
        this.Type = MoveType.Linear;
        this.Length = Math.hypot(this.P.X - this.P0.X, this.P.Y - this.P0.Y, this.P.Z - this.P0.Z);
      }
    } else {
      this.Type = MoveType.Linear;
      this.Length = Math.hypot(this.P.X - this.P0.X, this.P.Y - this.P0.Y, this.P.Z - this.P0.Z);
    }

    return this.clone();
  }

  private upDateMoveRef(mr: CommandMove): void {
    mr.P = this.P.clone();
    mr.C = new CommandCoord();
    mr.R = new Input();
  }

  private autoDetectArc(mr: CommandMove, def: ncMachineDef): void {
    const m = this.clone();
    const mrTmp = mr.clone();

    const mabs = m.clone();
    mrTmp.IJKType = ArcType.Absolute;
    mabs.defC(mrTmp, def);
    const PCAbs = mabs.C.clone();

    const mrel = m.clone();
    mrTmp.IJKType = ArcType.Relative;
    mrel.defC(mrTmp, def);
    const PCrel = mrel.C.clone();

    let R0abs = 0;
    let R1abs = 0;
    let R0rel = 0;
    let R1rel = 0;
    let d = 0;

    if (mr.WorkPlane === WorkingPlane.YZ) {
      d = Math.hypot(m.P.Y - mr.P.Y, m.P.Z - mr.P.Z);
    } else if (mr.WorkPlane === WorkingPlane.XZ) {
      d = Math.hypot(m.P.X - mr.P.X, m.P.Z - mr.P.Z);
    } else {
      d = Math.hypot(m.P.X - mr.P.X, m.P.Y - mr.P.Y);
    }

    if (d < 1e-9) {
      mr.IJKType = ArcType.Relative;
      return;
    }

    if (mr.WorkPlane === WorkingPlane.YZ) {
      R0abs = Math.hypot(mr.P.Y - PCAbs.Y, mr.P.Z - PCAbs.Z);
      R1abs = Math.hypot(m.P.Y - PCAbs.Y, m.P.Z - PCAbs.Z);
      R0rel = Math.hypot(mr.P.Y - PCrel.Y, mr.P.Z - PCrel.Z);
      R1rel = Math.hypot(m.P.Y - PCrel.Y, m.P.Z - PCrel.Z);
    } else if (mr.WorkPlane === WorkingPlane.XZ) {
      R0abs = Math.hypot(mr.P.X - PCAbs.X, mr.P.Z - PCAbs.Z);
      R1abs = Math.hypot(m.P.X - PCAbs.X, m.P.Z - PCAbs.Z);
      R0rel = Math.hypot(mr.P.X - PCrel.X, mr.P.Z - PCrel.Z);
      R1rel = Math.hypot(m.P.X - PCrel.X, m.P.Z - PCrel.Z);
    } else {
      R0abs = Math.hypot(mr.P.X - PCAbs.X, mr.P.Y - PCAbs.Y);
      R1abs = Math.hypot(m.P.X - PCAbs.X, m.P.Y - PCAbs.Y);
      R0rel = Math.hypot(mr.P.X - PCrel.X, mr.P.Y - PCrel.Y);
      R1rel = Math.hypot(m.P.X - PCrel.X, m.P.Y - PCrel.Y);
    }

    let tol = Math.max(R0abs, R1abs) / 1000.0;
    if (Math.abs(R0abs - R1abs) < Math.abs(R0rel - R1rel) / 100.0 && Math.abs(R0rel - R1rel) > tol) {
      mr.IJKType = ArcType.Absolute;
      return;
    }

    tol = Math.max(R0rel, R1rel) / 1000.0;
    if (Math.abs(R0rel - R1rel) < Math.abs(R0abs - R1abs) / 100.0 && Math.abs(R0abs - R1abs) > tol) {
      mr.IJKType = ArcType.Relative;
      return;
    }

    tol = Math.max(R0abs, R1abs) / 100.0;
    if (Math.abs(R0abs - R1abs) < tol) {
      if (mr.IJKType === ArcType.Absolute) return;
      const tolRel = Math.max(R0rel, R1rel) / 100.0;
      if (Math.abs(R0rel - R1rel) > tolRel) {
        if (d > Math.min(R0abs, R1abs) / 100.0) {
          mr.IJKType = ArcType.Absolute;
        }
        return;
      }
    }

    tol = Math.max(R0rel, R1rel) / 100.0;
    if (Math.abs(R0rel - R1rel) < tol) {
      if (mr.IJKType === ArcType.Relative) return;
      const tolAbs = Math.max(R0abs, R1abs) / 100.0;
      if (Math.abs(R0abs - R1abs) > tolAbs) {
        if (d > Math.min(R0rel, R1rel) / 100.0) {
          mr.IJKType = ArcType.Relative;
        }
        return;
      }
    }
  }

  private propertiesFromRef(mr: CommandMove, def: ncMachineDef): void {
    this.ToolNb = mr.ToolNb;
    this.DOffset = mr.DOffset;

    if (!Number.isNaN(this.F.Value)) {
      mr.F.Value = this.F.Value * def.ConversionFactorF;
    }
    if (!Number.isNaN(this.S.Value)) {
      mr.S.Value = this.S.Value * def.ConversionFactorS;
    }

    this.F.Value = mr.F.Value;
    if (this.Type === MoveType.Rapid) {
      this.F.Value = def.DefaultRapidSpeed;
    }
    if (this.F.Value >= def.DefaultRapidSpeed) {
      this.Type = MoveType.Rapid;
    }

    this.S.Value = mr.S.Value;
    this.WorkPlane = mr.WorkPlane;
  }

  private upDateProperties(mr: CommandMove): void {
    this.P0 = mr.P.clone();
    this.PRef = mr.PRef.clone();
    this.POffset = mr.POffset.clone();
    this.Length = Math.hypot(this.P.X - mr.P.X, this.P.Y - mr.P.Y, this.P.Z - mr.P.Z);
  }

  private defP(mr: CommandMove, def: ncMachineDef): void {
    let DefPX = false;
    let DefPY = false;
    let DefPZ = false;

    if (Number.isNaN(this.P.X)) {
      this.P.X = mr.P.X;
    } else {
      this.P.X = this.P.X * def.ConversionFactorX;
      if (mr.XYZRelative) {
        this.P.X = mr.ScaleFactor ? mr.P.X + this.P.X * mr.ScaleFactor.X : mr.P.X + this.P.X;
      } else {
        this.P.X += mr.PRef.X + mr.POffset.X;
        if (mr.ScaleFactor && mr.ScaleCenter) {
          this.P.X = mr.ScaleCenter.X + (this.P.X - mr.ScaleCenter.X) * mr.ScaleFactor.X;
        }
      }
      DefPX = true;
    }

    if (Number.isNaN(this.P.Y)) {
      this.P.Y = mr.P.Y;
    } else {
      this.P.Y = this.P.Y * def.ConversionFactorY;
      if (mr.XYZRelative) {
        this.P.Y = mr.ScaleFactor ? mr.P.Y + this.P.Y * mr.ScaleFactor.Y : mr.P.Y + this.P.Y;
      } else {
        this.P.Y += mr.PRef.Y + mr.POffset.Y;
        if (mr.ScaleFactor && mr.ScaleCenter) {
          this.P.Y = mr.ScaleCenter.Y + (this.P.Y - mr.ScaleCenter.Y) * mr.ScaleFactor.Y;
        }
      }
      DefPY = true;
    }

    if (Number.isNaN(this.P.Z)) {
      this.P.Z = mr.P.Z;
    } else {
      this.P.Z = this.P.Z * def.ConversionFactorZ;
      if (mr.XYZRelative) {
        this.P.Z = mr.ScaleFactor ? mr.P.Z + this.P.Z * mr.ScaleFactor.Z : mr.P.Z + this.P.Z;
      } else {
        this.P.Z += mr.PRef.Z + mr.POffset.Z;
        if (mr.ScaleFactor && mr.ScaleCenter) {
          this.P.Z = mr.ScaleCenter.Z + (this.P.Z - mr.ScaleCenter.Z) * mr.ScaleFactor.Z;
        }
      }
      DefPZ = true;
    }

    if (mr.WorkPlane === WorkingPlane.XY) {
      let RX = this.P.X;
      let RY = this.P.Y;
      const DXrel = this.P.X - mr.P.X;
      const DYrel = this.P.Y - mr.P.Y;
      const R0Rel = Math.hypot(mr.P.X - mr.RotateCenter.X, mr.P.Y - mr.RotateCenter.Y);
      const A0Rel = Math.atan2(mr.P.Y - mr.RotateCenter.Y, mr.P.X - mr.RotateCenter.X);

      if (!DefPX) {
        RX = mr.RotateCenter.X + R0Rel * Math.cos(A0Rel - mr.RotateAngle);
      } else if (mr.XYZRelative) {
        RX = mr.RotateCenter.X + R0Rel * Math.cos(A0Rel - mr.RotateAngle) + DXrel;
      }

      if (!DefPY) {
        RY = mr.RotateCenter.Y + R0Rel * Math.sin(A0Rel - mr.RotateAngle);
      } else if (mr.XYZRelative) {
        RY = mr.RotateCenter.Y + R0Rel * Math.sin(A0Rel - mr.RotateAngle) + DYrel;
      }

      const R0 = Math.hypot(RX - mr.RotateCenter.X, RY - mr.RotateCenter.Y);
      const A0 = Math.atan2(RY - mr.RotateCenter.Y, RX - mr.RotateCenter.X);
      this.P.X = mr.RotateCenter.X + R0 * Math.cos(A0 + mr.RotateAngle);
      this.P.Y = mr.RotateCenter.Y + R0 * Math.sin(A0 + mr.RotateAngle);
    } else if (mr.WorkPlane === WorkingPlane.XZ) {
      let RX = this.P.X;
      let RZ = this.P.Z;
      const DXrel = this.P.X - mr.P.X;
      const DZrel = this.P.Z - mr.P.Z;
      const R0Rel = Math.hypot(mr.P.X - mr.RotateCenter.X, mr.P.Z - mr.RotateCenter.Z);
      const A0Rel = Math.atan2(mr.P.Z - mr.RotateCenter.Z, mr.P.X - mr.RotateCenter.X);

      if (!DefPX) {
        RX = mr.RotateCenter.X + R0Rel * Math.cos(A0Rel - mr.RotateAngle);
      } else if (mr.XYZRelative) {
        RX = mr.RotateCenter.X + R0Rel * Math.cos(A0Rel - mr.RotateAngle) + DXrel;
      }

      if (!DefPZ) {
        RZ = mr.RotateCenter.Z + R0Rel * Math.sin(A0Rel - mr.RotateAngle);
      } else if (mr.XYZRelative) {
        RZ = mr.RotateCenter.Z + R0Rel * Math.sin(A0Rel - mr.RotateAngle) + DZrel;
      }

      const R0 = Math.hypot(RX - mr.RotateCenter.X, RZ - mr.RotateCenter.Z);
      const A0 = Math.atan2(RZ - mr.RotateCenter.Z, RX - mr.RotateCenter.X);
      this.P.X = mr.RotateCenter.X + R0 * Math.cos(A0 + mr.RotateAngle);
      this.P.Z = mr.RotateCenter.Z + R0 * Math.sin(A0 + mr.RotateAngle);
    } else {
      let RY = this.P.Y;
      let RZ = this.P.Z;
      const DYrel = this.P.Y - mr.P.Y;
      const DZrel = this.P.Z - mr.P.Z;
      const R0Rel = Math.hypot(mr.P.Y - mr.RotateCenter.Y, mr.P.Z - mr.RotateCenter.Z);
      const A0Rel = Math.atan2(mr.P.Z - mr.RotateCenter.Z, mr.P.Y - mr.RotateCenter.Y);

      if (!DefPY) {
        RY = mr.RotateCenter.Y + R0Rel * Math.cos(A0Rel - mr.RotateAngle);
      } else if (mr.XYZRelative) {
        RY = mr.RotateCenter.Y + R0Rel * Math.cos(A0Rel - mr.RotateAngle) + DYrel;
      }

      if (!DefPZ) {
        RZ = mr.RotateCenter.Z + R0Rel * Math.sin(A0Rel - mr.RotateAngle);
      } else if (mr.XYZRelative) {
        RZ = mr.RotateCenter.Z + R0Rel * Math.sin(A0Rel - mr.RotateAngle) + DZrel;
      }

      const R0 = Math.hypot(RY - mr.RotateCenter.Y, RZ - mr.RotateCenter.Z);
      const A0 = Math.atan2(RZ - mr.RotateCenter.Z, RY - mr.RotateCenter.Y);
      this.P.Y = mr.RotateCenter.Y + R0 * Math.cos(A0 + mr.RotateAngle);
      this.P.Z = mr.RotateCenter.Z + R0 * Math.sin(A0 + mr.RotateAngle);
    }
  }

  private defC(mr: CommandMove, def: ncMachineDef): void {
    let MaxScaleFactor = 1.0;
    if (mr.ScaleFactor) {
      MaxScaleFactor = Math.max(
        Math.abs(mr.ScaleFactor.X),
        Math.abs(mr.ScaleFactor.Y),
        Math.abs(mr.ScaleFactor.Z)
      );
    }

    let DefCX = false;
    let DefCY = false;
    let DefCZ = false;

    if (Number.isNaN(this.C.X)) {
      this.C.X = mr.P.X;
    } else {
      this.C.X = this.C.X * def.ConversionFactorI;
      if (mr.IJKType === ArcType.Relative) {
        if (mr.ScaleFactor) this.C.X *= mr.ScaleFactor.X;
        this.C.X += mr.P.X;
      } else {
        this.C.X += mr.PRef.X + mr.POffset.X;
        if (mr.ScaleFactor && mr.ScaleCenter) {
          this.C.X = mr.ScaleCenter.X + (this.C.X - mr.ScaleCenter.X) * mr.ScaleFactor.X;
        }
      }
      DefCX = true;
    }

    if (Number.isNaN(this.C.Y)) {
      this.C.Y = mr.P.Y;
    } else {
      this.C.Y = this.C.Y * def.ConversionFactorJ;
      if (mr.IJKType === ArcType.Relative) {
        if (mr.ScaleFactor) this.C.Y *= mr.ScaleFactor.Y;
        this.C.Y += mr.P.Y;
      } else {
        this.C.Y += mr.PRef.Y + mr.POffset.Y;
        if (mr.ScaleFactor && mr.ScaleCenter) {
          this.C.Y = mr.ScaleCenter.Y + (this.C.Y - mr.ScaleCenter.Y) * mr.ScaleFactor.Y;
        }
      }
      DefCY = true;
    }

    if (Number.isNaN(this.C.Z)) {
      this.C.Z = mr.P.Z;
    } else {
      this.C.Z = this.C.Z * def.ConversionFactorK;
      if (mr.IJKType === ArcType.Relative) {
        if (mr.ScaleFactor) this.C.Z *= mr.ScaleFactor.Z;
        this.C.Z += mr.P.Z;
      } else {
        this.C.Z += mr.PRef.Z + mr.POffset.Z;
        if (mr.ScaleFactor && mr.ScaleCenter) {
          this.C.Z = mr.ScaleCenter.Z + (this.C.Z - mr.ScaleCenter.Z) * mr.ScaleFactor.Z;
        }
      }
      DefCZ = true;
    }

    if (!Number.isNaN(this.R.Value)) {
      this.R.Value = this.R.Value * def.ConversionFactorR * MaxScaleFactor;
    }

    if (mr.WorkPlane === WorkingPlane.XY) {
      let RX = this.C.X;
      let RY = this.C.Y;
      const DXrel = this.C.X - mr.P.X;
      const DYrel = this.C.Y - mr.P.Y;
      const R0rel = Math.hypot(mr.P.X - mr.RotateCenter.X, mr.P.Y - mr.RotateCenter.Y);
      const A0rel = Math.atan2(mr.P.Y - mr.RotateCenter.Y, mr.P.X - mr.RotateCenter.X);

      if (!DefCX) {
        RX = mr.RotateCenter.X + R0rel * Math.cos(A0rel - mr.RotateAngle);
      } else if (mr.IJKType === ArcType.Relative) {
        RX = mr.RotateCenter.X + R0rel * Math.cos(A0rel - mr.RotateAngle) + DXrel;
      }

      if (!DefCY) {
        RY = mr.RotateCenter.Y + R0rel * Math.sin(A0rel - mr.RotateAngle);
      } else if (mr.IJKType === ArcType.Relative) {
        RY = mr.RotateCenter.Y + R0rel * Math.sin(A0rel - mr.RotateAngle) + DYrel;
      }

      const R0 = Math.hypot(RX - mr.RotateCenter.X, RY - mr.RotateCenter.Y);
      const A0 = Math.atan2(RY - mr.RotateCenter.Y, RX - mr.RotateCenter.X);
      this.C.X = mr.RotateCenter.X + R0 * Math.cos(A0 + mr.RotateAngle);
      this.C.Y = mr.RotateCenter.Y + R0 * Math.sin(A0 + mr.RotateAngle);
    } else if (mr.WorkPlane === WorkingPlane.XZ) {
      let RX = this.C.X;
      let RZ = this.C.Z;
      const DXrel = this.C.X - mr.P.X;
      const DZrel = this.C.Z - mr.P.Z;
      const R0rel = Math.hypot(mr.P.X - mr.RotateCenter.X, mr.P.Z - mr.RotateCenter.Z);
      const A0rel = Math.atan2(mr.P.Z - mr.RotateCenter.Z, mr.P.X - mr.RotateCenter.X);
      const ang = (mr.RotateAngle * def.ConversionFactorAngle * Math.PI) / 180.0;

      if (!DefCX) {
        RX = mr.RotateCenter.X + R0rel * Math.cos(A0rel - ang);
      } else if (mr.IJKType === ArcType.Relative) {
        RX = mr.RotateCenter.X + R0rel * Math.cos(A0rel - ang) + DXrel;
      }

      if (!DefCZ) {
        RZ = mr.RotateCenter.Z + R0rel * Math.sin(A0rel - ang);
      } else if (mr.IJKType === ArcType.Relative) {
        RZ = mr.RotateCenter.Z + R0rel * Math.sin(A0rel - ang) + DZrel;
      }

      const R0 = Math.hypot(RX - mr.RotateCenter.X, RZ - mr.RotateCenter.Z);
      const A0 = Math.atan2(RZ - mr.RotateCenter.Z, RX - mr.RotateCenter.X);
      this.C.X = mr.RotateCenter.X + R0 * Math.cos(A0 + ang);
      this.C.Z = mr.RotateCenter.Z + R0 * Math.sin(A0 + ang);
    } else {
      let RY = this.C.Y;
      let RZ = this.C.Z;
      const DYrel = this.C.Y - mr.P.Y;
      const DZrel = this.C.Z - mr.P.Z;
      const R0rel = Math.hypot(mr.P.Y - mr.RotateCenter.Y, mr.P.Z - mr.RotateCenter.Z);
      const A0rel = Math.atan2(mr.P.Z - mr.RotateCenter.Z, mr.P.Y - mr.RotateCenter.Y);
      const ang = (mr.RotateAngle * def.ConversionFactorAngle * Math.PI) / 180.0;

      if (!DefCY) {
        RY = mr.RotateCenter.Y + R0rel * Math.cos(A0rel - ang);
      } else if (mr.IJKType === ArcType.Relative) {
        RY = mr.RotateCenter.Y + R0rel * Math.cos(A0rel - ang) + DYrel;
      }

      if (!DefCZ) {
        RZ = mr.RotateCenter.Z + R0rel * Math.sin(A0rel - ang);
      } else if (mr.IJKType === ArcType.Relative) {
        RZ = mr.RotateCenter.Z + R0rel * Math.sin(A0rel - ang) + DZrel;
      }

      const R0 = Math.hypot(RY - mr.RotateCenter.Y, RZ - mr.RotateCenter.Z);
      const A0 = Math.atan2(RZ - mr.RotateCenter.Z, RY - mr.RotateCenter.Y);
      this.C.Y = mr.RotateCenter.Y + R0 * Math.cos(A0 + ang);
      this.C.Z = mr.RotateCenter.Z + R0 * Math.sin(A0 + ang);
    }
  }

  private getArcProperties(): void {
    let h = 0;
    let V0 = new Vec(this.C, this.P0);
    let V1 = new Vec(this.C, this.P);
    let V2 = new Vec();

    if (this.WorkPlane === WorkingPlane.XY) {
      h = this.P0.Z - this.P.Z;
      V0 = new Vec(new CommandCoord(this.C.X, this.C.Y, this.P0.Z), this.P0);
      V1 = new Vec(new CommandCoord(this.C.X, this.C.Y, this.P0.Z), new CommandCoord(this.P.X, this.P.Y, this.P0.Z));
      V2 = new Vec(new CommandCoord(0, 0, 0), new CommandCoord(0, 0, 1));
    } else if (this.WorkPlane === WorkingPlane.XZ) {
      h = this.P0.Y - this.P.Y;
      V0 = new Vec(new CommandCoord(this.C.X, this.P0.Y, this.C.Z), this.P0);
      V1 = new Vec(new CommandCoord(this.C.X, this.P0.Y, this.C.Z), new CommandCoord(this.P.X, this.P0.Y, this.P.Z));
      V2 = new Vec(new CommandCoord(0, 0, 0), new CommandCoord(0, 1, 0));
    } else {
      h = this.P0.X - this.P.X;
      V0 = new Vec(new CommandCoord(this.P0.X, this.C.Y, this.C.Z), this.P0);
      V1 = new Vec(new CommandCoord(this.P0.X, this.C.Y, this.C.Z), new CommandCoord(this.P0.X, this.P.Y, this.P.Z));
      V2 = new Vec(new CommandCoord(0, 0, 0), new CommandCoord(1, 0, 0));
    }

    const TransformMatrix: number[][] = [
      [1.0, 0.0, 0.0],
      [0.0, 1.0, 0.0],
      [0.0, 0.0, 1.0],
    ];

    if (Vec.VecNorm(V0) > 1e-12 && Vec.VecNorm(Vec.Normalyze(V2)) !== 0) {
      const Xt = Vec.Normalyze(V0);
      let Zt = Vec.Normalyze(V2);
      const dir = Vec.VecDotProduct(new Vec(new CommandCoord(1, 1, 1)), V2);
      if (dir < 0) Zt = Vec.Scale(Zt, -1);
      const Yt = Vec.VecCrossProduct(Zt, Xt);

      TransformMatrix[0][0] = Xt.X;
      TransformMatrix[0][1] = Xt.Y;
      TransformMatrix[0][2] = Xt.Z;

      TransformMatrix[1][0] = Yt.X;
      TransformMatrix[1][1] = Yt.Y;
      TransformMatrix[1][2] = Yt.Z;

      TransformMatrix[2][0] = Zt.X;
      TransformMatrix[2][1] = Zt.Y;
      TransformMatrix[2][2] = Zt.Z;
    } else {
      this.Length = 0.0;
      return;
    }

    const V0t = Vec.MatVecProduct(TransformMatrix, V0);
    const V1t = Vec.MatVecProduct(TransformMatrix, V1);

    const radius = Vec.VecNorm(V0t);
    const a0 = Math.atan2(V0t.Y, V0t.X);
    let a1 = Math.atan2(V1t.Y, V1t.X);

    if (Math.abs(a1) < 1e-6) {
      a1 = this.Type === MoveType.CircularCW ? -2 * Math.PI : 2 * Math.PI;
    } else if (Math.abs(a1 - Math.PI) < 1e-6) {
      a1 = this.Type === MoveType.CircularCW ? -Math.PI : Math.PI;
    } else {
      if (this.Type === MoveType.CircularCW) {
        if (a1 > 0) a1 = a1 - 2 * Math.PI;
      } else {
        if (a1 < 0) a1 = a1 + 2 * Math.PI;
      }
    }

    const n = (a1 - a0) / 2 / Math.PI;
    this.Length = Math.abs(n * Math.sqrt(Math.pow(2 * Math.PI * radius, 2) + Math.pow(h / n, 2)));
    if (Number.isNaN(this.Length)) {
      this.Length = 0.0;
    }
  }
}

export class Sub {
  Name = 'MAIN';
  Commands: Command[] = [];
}

export class SubCollection {
  Moves: ncMove[] = [];
  Sub: ncTree<Sub>;

  constructor() {
    this.Sub = new ncTree<Sub>(new Sub());
  }

  reprocess(def: ncMachineDef): SubCollection {
    const MoveRef = new CommandMove(def);
    const reprocessed = this.reprocessWithRef(cloneMachineDef(def), MoveRef);

    if (reprocessed.Moves.length === 0) {
      MoveRef.Line = -999;
      MoveRef.Type = MoveType.Rapid;
      reprocessed.Moves.push(MoveRef.convertMove());
    } else {
      const firstToolMove = reprocessed.Moves.find((x) => x.ToolNb !== 0);
      if (firstToolMove) {
        const tnb = firstToolMove.ToolNb;
        for (let i = 0; i < reprocessed.Moves.length; i++) {
          if (reprocessed.Moves[i].ToolNb === 0) {
            reprocessed.Moves[i].ToolNb = tnb;
          } else {
            break;
          }
        }
      }
    }

    return reprocessed;
  }

  reprocessWithRef(def: ncMachineDef, MoveRef: CommandMove): SubCollection {
    const reprocessed = new SubCollection();
    reprocessed.Sub.data.Name = this.Sub.data.Name;

    for (let cnt = 0; cnt < this.Sub.data.Commands.length; cnt++) {
      const cmd = this.Sub.data.Commands[cnt];

      switch (cmd.CmdLink) {
        case CommandLink.Move: {
          const m = cmd as CommandMove;
          if (m.Type === MoveType.Undefined) {
            m.Type = MoveRef.Type;
          } else {
            MoveRef.Type = m.Type;
          }

          switch (m.Type) {
            case MoveType.Rapid:
            case MoveType.Linear:
              reprocessed.Moves.push(m.clone().computeMove(MoveRef, def).convertMove());
              break;
            case MoveType.CircularCW:
            case MoveType.CircularCCW:
              reprocessed.Moves.push(m.clone().computeMove(MoveRef, def).reComputeCircularMove(def).convertMove());
              break;
          }
          break;
        }

        case CommandLink.SetFS: {
          const sf = cmd as SetFS;
          if (!Number.isNaN(sf.FeedRate.Value)) {
            MoveRef.F.Value = sf.FeedRate.Value * def.ConversionFactorF;
          }
          if (!Number.isNaN(sf.SpindleSpeed.Value)) {
            MoveRef.S.Value = sf.SpindleSpeed.Value * def.ConversionFactorS;
          }
          if (sf.FMode === SetFMode.Normal) {
            MoveRef.InvertedF = false;
          } else if (sf.FMode === SetFMode.Inverted) {
            MoveRef.InvertedF = true;
          }
          break;
        }

        case CommandLink.ToolCall: {
          const tc = cmd as ToolCall;
          MoveRef.ToolNb = tc.ToolNb;
          MoveRef.DOffset = null;
          break;
        }

        case CommandLink.ToolOffsetD: {
          const dc = cmd as DOffsetCall;
          MoveRef.DOffset = dc.DCode;
          break;
        }

        case CommandLink.SetXYZAbsolute:
          MoveRef.XYZRelative = false;
          break;

        case CommandLink.SetIJKAbsolute:
          MoveRef.IJKType = ArcType.Absolute;
          break;

        case CommandLink.SetXYZRelative:
          MoveRef.XYZRelative = true;
          break;

        case CommandLink.SetIJKRelative:
          MoveRef.IJKType = ArcType.Relative;
          break;

        case CommandLink.SetWorkingPlaneXY:
          if (MoveRef.WorkPlane !== WorkingPlane.XY) {
            MoveRef.RotateAngle = 0.0;
            MoveRef.RotateCenter = new CommandCoord(0, 0, 0);
            MoveRef.WorkPlane = WorkingPlane.XY;
          }
          break;

        case CommandLink.SetWorkingPlaneXZ:
          if (MoveRef.WorkPlane !== WorkingPlane.XZ) {
            MoveRef.RotateAngle = 0.0;
            MoveRef.RotateCenter = new CommandCoord(0, 0, 0);
            MoveRef.WorkPlane = WorkingPlane.XZ;
          }
          break;

        case CommandLink.SetWorkingPlaneYZ:
          if (MoveRef.WorkPlane !== WorkingPlane.YZ) {
            MoveRef.RotateAngle = 0.0;
            MoveRef.RotateCenter = new CommandCoord(0, 0, 0);
            MoveRef.WorkPlane = WorkingPlane.YZ;
          }
          break;

        case CommandLink.SetReference: {
          const sr = cmd as SetReference;
          if (sr.Reset) {
            MoveRef.PRef.X = 0.0;
            MoveRef.PRef.Y = 0.0;
            MoveRef.PRef.Z = 0.0;
          } else {
            if (!Number.isNaN(sr.P.X)) MoveRef.PRef.X = -sr.P.X * def.ConversionFactorX + MoveRef.P.X;
            if (!Number.isNaN(sr.P.Y)) MoveRef.PRef.Y = -sr.P.Y * def.ConversionFactorY + MoveRef.P.Y;
            if (!Number.isNaN(sr.P.Z)) MoveRef.PRef.Z = -sr.P.Z * def.ConversionFactorZ + MoveRef.P.Z;
          }
          break;
        }

        case CommandLink.WorkOffset: {
          const wo = cmd as WorkOffSet;
          if (!Number.isNaN(wo.XYZOffSet.X)) MoveRef.POffset.X = wo.XYZOffSet.X * def.ConversionFactorX;
          if (!Number.isNaN(wo.XYZOffSet.Y)) MoveRef.POffset.Y = wo.XYZOffSet.Y * def.ConversionFactorY;
          if (!Number.isNaN(wo.XYZOffSet.Z)) MoveRef.POffset.Z = wo.XYZOffSet.Z * def.ConversionFactorZ;
          break;
        }

        case CommandLink.Scale: {
          const sl = cmd as Scale;
          if (!MoveRef.ScaleFactor) {
            MoveRef.ScaleFactor = new CommandCoord(1.0, 1.0, 1.0);
            MoveRef.ScaleCenter = new CommandCoord(0.0, 0.0, 0.0);
          }
          if (MoveRef.ScaleCenter) {
            MoveRef.ScaleCenter.X = sl.ScaleCenter.X * def.ConversionFactorX + MoveRef.PRef.X + MoveRef.POffset.X;
            MoveRef.ScaleCenter.Y = sl.ScaleCenter.Y * def.ConversionFactorY + MoveRef.PRef.Y + MoveRef.POffset.Y;
            MoveRef.ScaleCenter.Z = sl.ScaleCenter.Z * def.ConversionFactorZ + MoveRef.PRef.Z + MoveRef.POffset.Z;
          }
          MoveRef.ScaleFactor = sl.ScaleFactor.clone();
          break;
        }

        case CommandLink.Rotate: {
          const rt = cmd as Rotate;
          MoveRef.RotateCenter.X = rt.RotateCenter.X * def.ConversionFactorX + MoveRef.PRef.X + MoveRef.POffset.X;
          MoveRef.RotateCenter.Y = rt.RotateCenter.Y * def.ConversionFactorY + MoveRef.PRef.Y + MoveRef.POffset.Y;
          MoveRef.RotateCenter.Z = rt.RotateCenter.Z * def.ConversionFactorZ + MoveRef.PRef.Z + MoveRef.POffset.Z;
          MoveRef.RotateAngle = (rt.RotateAngle.Value * def.ConversionFactorAngle * Math.PI) / 180.0;
          break;
        }

        case CommandLink.SubCall: {
          const sc = cmd as SubCall;
          for (const SubPgmNode of this.Sub.children) {
            if (SubPgmNode.data.Name === sc.SubName) {
              const reps = Number.isNaN(sc.Repetition.Value) ? 1 : sc.Repetition.Value;
              for (let i = 0; i < reps; i++) {
                const ChildSub = new SubCollection();
                ChildSub.Sub.children = this.Sub.children;
                ChildSub.Sub.data = SubPgmNode.data;
                const ReprocessedChild = ChildSub.reprocessWithRef(def, MoveRef);
                reprocessed.Moves.push(...ReprocessedChild.Moves);
              }
            }
          }
          break;
        }
      }
    }

    return reprocessed;
  }
}

let guidCounter = 0;
function nextMoveGuid(): string {
  guidCounter += 1;
  return `mv_${guidCounter}_${Math.random().toString(36).slice(2, 8)}`;
}

export function getMoveList(subs: SubCollection, def: ncMachineDef): ncMove[] {
  const sc = subs.reprocess(def);
  for (const move of sc.Moves) {
    move.MoveGuid = nextMoveGuid();
  }
  return sc.Moves;
}
