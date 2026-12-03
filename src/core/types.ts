import { RgbColor, rgb } from './util';

export enum MoveType {
  Undefined = 0,
  Rapid = 1,
  Linear = 2,
  CircularCW = 3,
  CircularCCW = 4,
}

export enum WorkingPlane {
  XY = 0,
  XZ = 1,
  YZ = 2,
}

export enum ArcType {
  Absolute = 0,
  Relative = 1,
}

export enum CmdType {
  None = 0,
  BlockNumber = 1,
  Rapid = 2,
  Linear = 3,
  CircularCW = 4,
  CircularCCW = 5,
  AxisX = 6,
  AxisY = 7,
  AxisZ = 8,
  ArcCenterX = 9,
  ArcCenterY = 10,
  ArcCenterZ = 11,
  ArcRadius = 12,
  SetFeedRate = 13,
  SetSpindleSpeed = 14,
  SetFeedRateModeInverted = 15,
  SetFeedRateModeNormal = 16,
  Dwell = 17,
  ToolCallByNumber = 18,
  SetWorkingPlaneXY = 19,
  SetWorkingPlaneXZ = 20,
  SetWorkingPlaneYZ = 21,
  SetXYZAbsolute = 22,
  SetIJKAbsolute = 23,
  SetXYZRelative = 24,
  SetIJKRelative = 25,
  SetReference = 26,
  ResetReference = 27,
  WorkOffset = 28,
  Scale = 29,
  ResetScale = 30,
  ScaleX = 31,
  ScaleY = 32,
  ScaleZ = 33,
  ScaleUniform = 34,
  Rotate = 35,
  ResetRotate = 36,
  RotateAngle = 37,
  SubCall = 38,
  SubStart = 39,
  SubName = 40,
  SubRepetitions = 41,
  SubEnd = 42,
  ToolOffsetD = 43,
}

export class ncCoord {
  X: number;
  Y: number;
  Z: number;

  constructor(x?: number, y?: number, z?: number) {
    if (x === undefined || y === undefined || z === undefined) {
      this.X = Number.NaN;
      this.Y = Number.NaN;
      this.Z = Number.NaN;
    } else {
      this.X = x;
      this.Y = y;
      this.Z = z;
    }
  }

  clone(): ncCoord {
    return new ncCoord(this.X, this.Y, this.Z);
  }
}

export class ncMove {
  Line = 0;
  Block = 0;
  MoveGuid = '';
  Type: MoveType = MoveType.Rapid;

  // Target
  P: ncCoord = new ncCoord(0, 0, 0);
  C: ncCoord = new ncCoord(0, 0, 0);
  R = 0.0;

  // Origin
  P0: ncCoord = new ncCoord(0, 0, 0);

  // Params
  Length = 0;

  // Properties
  WorkPlane: WorkingPlane = WorkingPlane.XY;
  F = 0.0;
  InvertedF = false;
  S = 0.0;
  ToolNb = 0;
  DOffset: number | null = null;

  // Color (alpha 0 = unset, use tool color table)
  Color: RgbColor = rgb(0, 0, 0, 0);

  clone(): ncMove {
    const m = new ncMove();
    m.Line = this.Line;
    m.Block = this.Block;
    m.MoveGuid = this.MoveGuid;
    m.Type = this.Type;
    m.P = this.P.clone();
    m.C = this.C.clone();
    m.R = this.R;
    m.P0 = this.P0.clone();
    m.Length = this.Length;
    m.WorkPlane = this.WorkPlane;
    m.F = this.F;
    m.InvertedF = this.InvertedF;
    m.S = this.S;
    m.ToolNb = this.ToolNb;
    m.DOffset = this.DOffset;
    m.Color = { ...this.Color };
    return m;
  }
}
