import { polygonizeArc } from '../core/fao';
import { ncJob } from '../core/ncJob';
import { MoveType, ncMove } from '../core/types';
import { RgbColor } from '../core/util';
import { MoveObject, ViewAnimation } from './cao';
import {
  Mat4,
  Vec3,
  Vec4,
  mat4Clone,
  mat4CreateFromAxisAngle,
  mat4CreateOrthographic,
  mat4FromValues,
  mat4Identity,
  mat4Invert,
  mat4Mult,
  vec3Cross,
  vec3Dot,
  vec3Normalize,
  vec3TransformVector,
  vec4TransformRow,
} from './mat4';
import { CameraRoll, CameraView, ncViewOptions } from './ncViewOptions';
import { FRAGMENT_SHADER, VERTEX_SHADER } from './vsfs';

enum VRenderMode {
  COLOR = 0,
  LIGHT = 1,
  ARROW = 2,
  INVISIBLE = 3,
  SEL_OVER = 4,
  SEL_PTS = 5,
}

enum SRenderMode {
  NONE = 0,
  TRANSPARENT = 1,
  AFTERSEL = 2,
}

class Camera {
  M: Mat4 = mat4FromValues(
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, -1, 0,
    0, 0, 0, 1
  );

  WheelSensitivity = 0.05;
  RotSensitivity = 0.05;

  setCam(v0: Vec3, v1: Vec3, opts: ncViewOptions): Mat4 {
    let newM = mat4Identity();
    const s2 = Math.SQRT2;
    const s6 = Math.sqrt(6);
    const s3 = Math.sqrt(3);

    switch (opts.DefaultView) {
      case CameraView.XY:
        newM = mat4FromValues(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1);
        break;
      case CameraView.XZ:
        newM = mat4FromValues(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1);
        break;
      case CameraView.YZ:
        newM = mat4FromValues(0, 0, -1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1);
        break;
      case CameraView.xy:
        newM = mat4FromValues(1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
        break;
      case CameraView.xz:
        newM = mat4FromValues(-1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1);
        break;
      case CameraView.yz:
        newM = mat4FromValues(0, 0, 1, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1);
        break;
      case CameraView.XYZ:
        newM = mat4FromValues(
          -1 / s2, -1 / s6, -1 / s3, 0,
          1 / s2, -1 / s6, -1 / s3, 0,
          0, 2 / s6, -1 / s3, 0,
          0, 0, 0, 1
        );
        break;
      case CameraView.xYZ:
        newM = mat4FromValues(
          -1 / s2, -1 / s6, -1 / s3, 0,
          1 / s2, -1 / s6, -1 / s3, 0,
          0, 2 / s6, -1 / s3, 0,
          0, 0, 0, 1
        );
        newM = mat4Mult(mat4CreateFromAxisAngle([0, 0, 1], -Math.PI / 2), newM);
        break;
      case CameraView.XyZ:
        newM = mat4FromValues(
          -1 / s2, -1 / s6, -1 / s3, 0,
          1 / s2, -1 / s6, -1 / s3, 0,
          0, 2 / s6, -1 / s3, 0,
          0, 0, 0, 1
        );
        newM = mat4Mult(mat4CreateFromAxisAngle([0, 0, 1], Math.PI / 2), newM);
        break;
      case CameraView.xyZ:
        newM = mat4FromValues(
          -1 / s2, -1 / s6, -1 / s3, 0,
          1 / s2, -1 / s6, -1 / s3, 0,
          0, 2 / s6, -1 / s3, 0,
          0, 0, 0, 1
        );
        newM = mat4Mult(mat4CreateFromAxisAngle([0, 0, 1], Math.PI), newM);
        break;
      case CameraView.XYz:
        newM = mat4FromValues(
          -1 / s2, 1 / s6, -1 / s3, 0,
          1 / s2, 1 / s6, -1 / s3, 0,
          0, 2 / s6, 1 / s3, 0,
          0, 0, 0, 1
        );
        break;
      case CameraView.xYz:
        newM = mat4FromValues(
          -1 / s2, 1 / s6, -1 / s3, 0,
          1 / s2, 1 / s6, -1 / s3, 0,
          0, 2 / s6, 1 / s3, 0,
          0, 0, 0, 1
        );
        newM = mat4Mult(mat4CreateFromAxisAngle([0, 0, 1], -Math.PI / 2), newM);
        break;
      case CameraView.Xyz:
        newM = mat4FromValues(
          -1 / s2, 1 / s6, -1 / s3, 0,
          1 / s2, 1 / s6, -1 / s3, 0,
          0, 2 / s6, 1 / s3, 0,
          0, 0, 0, 1
        );
        newM = mat4Mult(mat4CreateFromAxisAngle([0, 0, 1], Math.PI / 2), newM);
        break;
      case CameraView.xyz:
        newM = mat4FromValues(
          -1 / s2, 1 / s6, -1 / s3, 0,
          1 / s2, 1 / s6, -1 / s3, 0,
          0, 2 / s6, 1 / s3, 0,
          0, 0, 0, 1
        );
        newM = mat4Mult(mat4CreateFromAxisAngle([0, 0, 1], Math.PI), newM);
        break;
    }

    if (opts.DefaultRoll === CameraRoll.R90) {
      newM = mat4Mult(mat4CreateFromAxisAngle([newM[2], newM[6], newM[10]], -Math.PI / 2), newM);
    } else if (opts.DefaultRoll === CameraRoll.R180) {
      newM = mat4Mult(mat4CreateFromAxisAngle([newM[2], newM[6], newM[10]], Math.PI), newM);
    } else if (opts.DefaultRoll === CameraRoll.R270) {
      newM = mat4Mult(mat4CreateFromAxisAngle([newM[2], newM[6], newM[10]], Math.PI / 2), newM);
    }

    const n: Vec3 = [newM[2], newM[6], newM[10]];
    const ex: Vec3 = [newM[0], newM[4], newM[8]];
    const ey: Vec3 = [newM[1], newM[5], newM[9]];

    const corners: Vec3[] = [
      [v0[0], v0[1], v0[2]],
      [v1[0], v0[1], v0[2]],
      [v0[0], v1[1], v0[2]],
      [v1[0], v1[1], v0[2]],
      [v0[0], v0[1], v1[2]],
      [v1[0], v0[1], v1[2]],
      [v0[0], v1[1], v1[2]],
      [v1[0], v1[1], v1[2]],
    ];

    let min: Vec3 = [0, 0, 0];
    let max: Vec3 = [0, 0, 0];

    for (let i = 0; i < 8; i++) {
      const d = vec3Dot(corners[i], n);
      const proj: Vec3 = [
        corners[i][0] - d * n[0],
        corners[i][1] - d * n[1],
        corners[i][2] - d * n[2],
      ];
      const p2: Vec3 = [
        ex[0] * proj[0] + ex[1] * proj[1] + ex[2] * proj[2],
        ey[0] * proj[0] + ey[1] * proj[1] + ey[2] * proj[2],
        0,
      ];
      if (i === 0) {
        min = [...p2];
        max = [...p2];
      } else {
        min[0] = Math.min(min[0], p2[0]);
        min[1] = Math.min(min[1], p2[1]);
        max[0] = Math.max(max[0], p2[0]);
        max[1] = Math.max(max[1], p2[1]);
      }
    }

    const aspect = opts.ViewSizeX > 0 ? opts.ViewSizeY / opts.ViewSizeX : 1;
    let z = Math.max(Math.abs(max[0] - min[0]) * aspect, Math.abs(max[1] - min[1]));

    if (!Number.isFinite(z) || z < 0.01) {
      z = 1;
      min = [0, 0, 0];
      max = [0, 0, 0];
    }

    newM[15] = (z / 2.0) * 1.2;

    const viewInv = mat4Invert(newM);
    const min4 = vec4TransformRow([min[0], min[1], min[2], 0], viewInv);
    const max4 = vec4TransformRow([max[0], max[1], max[2], 0], viewInv);

    newM[12] = -((min4[0] + max4[0]) / 2);
    newM[13] = -((min4[1] + max4[1]) / 2);
    newM[14] = -((min4[2] + max4[2]) / 2);

    return newM;
  }

  rot(dx: number, dy: number): void {
    const R: Vec3 = [this.M[0], this.M[4], this.M[8]];
    const U: Vec3 = [this.M[1], this.M[5], this.M[9]];
    const V: Vec3 = [this.M[2], this.M[6], this.M[10]];

    const newV = vec3Normalize([
      V[0] - dx * R[0] + dy * U[0],
      V[1] - dx * R[1] + dy * U[1],
      V[2] - dx * R[2] + dy * U[2],
    ]);
    const A = vec3Normalize(vec3Cross(V, newV));
    const lenA = Math.hypot(A[0], A[1], A[2]);
    if (lenA < 1e-8) return;

    const dot = Math.max(-1, Math.min(1, vec3Dot(V, newV)));
    const alpha = Math.acos(dot) * this.RotSensitivity;

    const sinHalf = Math.sin(0.5 * alpha);
    const ax = A[0] * sinHalf;
    const ay = A[1] * sinHalf;
    const az = A[2] * sinHalf;
    const w = Math.cos(0.5 * alpha);

    const T = mat4FromValues(
      w * w + ax * ax - ay * ay - az * az,
      2 * ax * ay + 2 * w * az,
      2 * ax * az - 2 * w * ay,
      0,
      2 * ax * ay - 2 * w * az,
      w * w - ax * ax + ay * ay - az * az,
      2 * ay * az + 2 * w * ax,
      0,
      2 * ax * az + 2 * w * ay,
      2 * ay * az - 2 * w * ax,
      w * w - ax * ax - ay * ay + az * az,
      0,
      0,
      0,
      0,
      w * w + ax * ax + ay * ay + az * az
    );

    this.M = mat4Mult(T, this.M);
  }

  zoomWheel(d: number): void {
    this.M[15] += d * this.WheelSensitivity;
    if (this.M[15] < 1e-2) this.M[15] = 1e-2;
    if (this.M[15] > 1e10) this.M[15] = 1e10;
  }

  getViewMatrix(): Mat4 {
    this.WheelSensitivity = this.M[15] / 500.0;
    return this.M;
  }
}

class ObjectsCollection {
  MoveObjList: MoveObject[] = [];

  BackGroundColorTop: Vec3 = [0.39, 0.39, 0.39];
  BackGroundColorBot: Vec3 = [0.08, 0.08, 0.08];
  XAxisColor: Vec3 = [1, 0, 0];
  YAxisColor: Vec3 = [0, 1, 0];
  ZAxisColor: Vec3 = [0, 0, 1];
  HideAxis = false;

  MovesModelMatrix: Mat4 = mat4Identity();

  indicedata: Uint32Array = new Uint32Array(0);
  vertdata: Float32Array = new Float32Array(0);
  normdata: Float32Array = new Float32Array(0);
  coldata: Float32Array = new Float32Array(0);

  private IndiceAtSel = -1;
  private LastIndiceAtSel = -1;
  private IndiceAtOver = -1;

  private SelIdCntToLn = 0;
  private SelTotIdsLn = 0;
  private OverIdCntToLn = 0;
  private OverTotIdsLn = 0;
  private SumAllIdsLn = 0;

  ToolPos: Vec3 = [0, 0, 0];
  ShowTool = false;
  private ToolTriCount = 0;
  private ToolLineCount = 0;
  private ToolPtCount = 0;

  constructor(options: ncViewOptions) {
    this.updateViewOpts(options);
  }

  private getVec3Color(c: RgbColor): Vec3 {
    return [c.r / 255, c.g / 255, c.b / 255];
  }

  updateViewOpts(options: ncViewOptions): void {
    this.BackGroundColorBot = this.getVec3Color(options.BackGroundColorBot);
    this.BackGroundColorTop = this.getVec3Color(options.BackGroundColorTop);
    this.XAxisColor = this.getVec3Color(options.XAxisColor);
    this.YAxisColor = this.getVec3Color(options.YAxisColor);
    this.ZAxisColor = this.getVec3Color(options.ZAxisColor);
    this.HideAxis = options.HideAxis;
  }

  reload(): void {
    this.IndiceAtSel = -1;
    this.LastIndiceAtSel = -1;
    this.IndiceAtOver = -1;

    this.SelIdCntToLn = 0;
    this.SelTotIdsLn = 0;
    this.OverIdCntToLn = 0;
    this.OverTotIdsLn = 0;
    this.SumAllIdsLn = 0;

    let vertcount = 0;
    const inds: number[] = [];
    const verts: number[] = [];
    const normals: number[] = [];
    const colors: number[] = [];

    const pushVert = (v: Vec3, c: Vec3) => {
      verts.push(v[0], v[1], v[2]);
      normals.push(1, 1, 1);
      colors.push(c[0], c[1], c[2]);
    };

    // Background quad (6 indices)
    pushVert([-1.05, -1.05, -1], this.BackGroundColorBot);
    pushVert([1.05, -1.05, -1], this.BackGroundColorBot);
    pushVert([1.05, 1.05, -1], this.BackGroundColorTop);
    pushVert([-1.05, 1.05, -1], this.BackGroundColorTop);
    inds.push(0, 1, 2, 0, 2, 3);
    vertcount += 4;

    // Axis (18 indices)
    const L = 1e6;
    const l = 1;
    pushVert([-L, 0, 0], this.XAxisColor);
    pushVert([-l, 0, 0], this.XAxisColor);
    pushVert([l, 0, 0], this.XAxisColor);
    pushVert([L, 0, 0], this.XAxisColor);
    inds.push(4, 5, 5, 6, 6, 7);
    vertcount += 4;

    pushVert([0, -L, 0], this.YAxisColor);
    pushVert([0, -l, 0], this.YAxisColor);
    pushVert([0, l, 0], this.YAxisColor);
    pushVert([0, L, 0], this.YAxisColor);
    inds.push(8, 9, 9, 10, 10, 11);
    vertcount += 4;

    pushVert([0, 0, -L], this.ZAxisColor);
    pushVert([0, 0, -l], this.ZAxisColor);
    pushVert([0, 0, l], this.ZAxisColor);
    pushVert([0, 0, L], this.ZAxisColor);
    inds.push(12, 13, 13, 14, 14, 15);
    vertcount += 4;

    // Moves
    this.SumAllIdsLn = 0;
    for (const obj of this.MoveObjList) {
      obj.IndiceAtLn = vertcount;
      for (const v of obj.VertexLn) {
        pushVert(v, obj.Color);
      }
      const objInds = obj.getIndicesLn(vertcount);
      for (const id of objInds) {
        inds.push(id);
      }
      vertcount += obj.VertexCountLn;
      this.SumAllIdsLn += obj.IndiceCountLn;
    }

    // 2 Selection points placeholders
    pushVert([0, 0, 0], [0, 0, 0]);
    pushVert([0, 0, 0], [0, 0, 0]);
    inds.push(vertcount, vertcount + 1);
    vertcount += 2;

    // 3D Tool Indicator (tip at 0,0,0, spindle axis along +Z)
    this.ToolTriCount = 0;
    this.ToolLineCount = 0;
    this.ToolPtCount = 0;

    const segs = 12;
    const tipR = 0.22;
    const coneH = 0.6;
    const shankH = 1.65;
    const collarR = 0.34;
    const collarH = 2.05;

    // Tapered cutting tip cone (0 -> coneH)
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const shade = 0.78 + 0.22 * Math.cos(a0 - 0.6);
      const coneCol: Vec3 = [1.0 * shade, 0.82 * shade, 0.15 * shade];
      const baseIdx = vertcount;
      pushVert([0, 0, 0], [1.0, 0.96, 0.45]);
      pushVert([tipR * Math.cos(a0), tipR * Math.sin(a0), coneH], coneCol);
      pushVert([tipR * Math.cos(a1), tipR * Math.sin(a1), coneH], coneCol);
      inds.push(baseIdx, baseIdx + 1, baseIdx + 2);
      vertcount += 3;
      this.ToolTriCount += 3;
    }

    // Cylindrical shank (coneH -> shankH)
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const shade = 0.68 + 0.32 * Math.cos(a0 - 0.6);
      const shankCol: Vec3 = [0.68 * shade, 0.86 * shade, 0.98 * shade];
      const c0: Vec3 = [tipR * Math.cos(a0), tipR * Math.sin(a0), coneH];
      const c1: Vec3 = [tipR * Math.cos(a1), tipR * Math.sin(a1), coneH];
      const t0: Vec3 = [tipR * Math.cos(a0), tipR * Math.sin(a0), shankH];
      const t1: Vec3 = [tipR * Math.cos(a1), tipR * Math.sin(a1), shankH];
      const baseIdx = vertcount;
      pushVert(c0, shankCol);
      pushVert(c1, shankCol);
      pushVert(t1, shankCol);
      pushVert(t0, shankCol);
      inds.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);
      vertcount += 4;
      this.ToolTriCount += 6;
    }

    // Holder collar (shankH -> collarH)
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const shade = 0.65 + 0.35 * Math.cos(a0 - 0.6);
      const collarCol: Vec3 = [0.95 * shade, 0.48 * shade, 0.16 * shade];
      const c0: Vec3 = [collarR * Math.cos(a0), collarR * Math.sin(a0), shankH];
      const c1: Vec3 = [collarR * Math.cos(a1), collarR * Math.sin(a1), shankH];
      const t0: Vec3 = [collarR * Math.cos(a0), collarR * Math.sin(a0), collarH];
      const t1: Vec3 = [collarR * Math.cos(a1), collarR * Math.sin(a1), collarH];
      const baseIdx = vertcount;
      pushVert(c0, collarCol);
      pushVert(c1, collarCol);
      pushVert(t1, collarCol);
      pushVert(t0, collarCol);
      inds.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);
      vertcount += 4;
      this.ToolTriCount += 6;
    }

    // Tool crosshair at z = 0 + shoulder ring lines
    const crossR = 0.38;
    const crossCol: Vec3 = [0.3, 1.0, 1.0];
    const crossStart = vertcount;
    pushVert([-crossR, 0, 0], crossCol);
    pushVert([crossR, 0, 0], crossCol);
    pushVert([0, -crossR, 0], crossCol);
    pushVert([0, crossR, 0], crossCol);
    inds.push(crossStart, crossStart + 1, crossStart + 2, crossStart + 3);
    vertcount += 4;
    this.ToolLineCount += 4;

    const ringCol: Vec3 = [0.15, 0.15, 0.18];
    const ringStart = vertcount;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pushVert([tipR * Math.cos(a), tipR * Math.sin(a), coneH], ringCol);
    }
    for (let i = 0; i < segs; i++) {
      inds.push(ringStart + i, ringStart + ((i + 1) % segs));
      this.ToolLineCount += 2;
    }
    vertcount += segs;

    // Tool tip highlight point
    pushVert([0, 0, 0], [1.0, 1.0, 0.25]);
    inds.push(vertcount);
    vertcount += 1;
    this.ToolPtCount = 1;

    this.vertdata = new Float32Array(verts);
    this.indicedata = new Uint32Array(inds);
    this.normdata = new Float32Array(normals);
    this.coldata = new Float32Array(colors);
  }

  setMoveHighLighted(move: MoveObject | null): void {
    this.IndiceAtOver = move ? move.IndiceAtLn : -1;
    this.computeOverIds();
  }

  setMoveSelection(move: MoveObject | null): void {
    if (move) {
      this.IndiceAtSel = move.IndiceAtLn;
      this.LastIndiceAtSel = move.IndiceAtLn + move.VertexCountLn - 1;
    } else {
      this.IndiceAtSel = -1;
      this.LastIndiceAtSel = -1;
    }
    this.computeSelIds();
  }

  private computeSelIds(): void {
    if (this.IndiceAtSel === this.IndiceAtOver) {
      this.IndiceAtOver = -1;
      this.OverIdCntToLn = 0;
      this.OverTotIdsLn = 0;
    }

    if (this.IndiceAtSel < 0) {
      this.SelIdCntToLn = this.SumAllIdsLn;
      this.SelTotIdsLn = 0;
      return;
    }

    let selIdCntToLn = 0;
    let selTotIdsLn = 0;

    for (const obj of this.MoveObjList) {
      if (this.IndiceAtSel > obj.IndiceAtLn) {
        selIdCntToLn += obj.IndiceCountLn;
      } else if (this.IndiceAtSel === obj.IndiceAtLn) {
        selTotIdsLn = obj.IndiceCountLn;
      } else {
        this.SelIdCntToLn = selIdCntToLn;
        this.SelTotIdsLn = selTotIdsLn;
        return;
      }
    }

    this.SelIdCntToLn = selIdCntToLn;
    this.SelTotIdsLn = selTotIdsLn;
  }

  private computeOverIds(): void {
    let overIdCntToLn = 0;
    let overTotIdsLn = 0;

    if (this.IndiceAtOver > 0) {
      for (const obj of this.MoveObjList) {
        if (this.IndiceAtOver > obj.IndiceAtLn) {
          overIdCntToLn += obj.IndiceCountLn;
        } else if (this.IndiceAtOver === obj.IndiceAtLn) {
          overTotIdsLn = obj.IndiceCountLn;
        } else {
          this.OverIdCntToLn = overIdCntToLn;
          this.OverTotIdsLn = overTotIdsLn;
          return;
        }
      }
    }

    this.OverIdCntToLn = overIdCntToLn;
    this.OverTotIdsLn = overTotIdsLn;
  }

  draw(
    gl: WebGL2RenderingContext,
    projection: Mat4,
    globalModel: Mat4,
    view: Mat4,
    uniforms: Record<string, WebGLUniformLocation | null>,
    camZoomScale = 1
  ): void {
    let indiceat = 0;
    const modelMat = mat4Mult(this.MovesModelMatrix, globalModel);

    indiceat = this.drawScene(gl, indiceat, projection, modelMat, view, uniforms);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    indiceat = this.drawMoves(gl, indiceat, projection, modelMat, view, uniforms);
    indiceat = this.drawSelPoints(gl, indiceat, projection, modelMat, view, uniforms);
    this.drawToolIndicator(gl, indiceat, projection, modelMat, view, uniforms, camZoomScale);
    gl.clear(gl.DEPTH_BUFFER_BIT);
  }

  private drawScene(
    gl: WebGL2RenderingContext,
    indiceat: number,
    projection: Mat4,
    model: Mat4,
    view: Mat4,
    u: Record<string, WebGLUniformLocation | null>
  ): number {
    gl.disable(gl.DEPTH_TEST);
    const id = mat4Identity();
    gl.uniformMatrix4fv(u.vModel, false, id);
    gl.uniformMatrix4fv(u.vView, false, id);
    gl.uniformMatrix4fv(u.vProjection, false, id);

    gl.uniform1i(u.vRenderMode, VRenderMode.COLOR);
    gl.uniform1i(u.sRenderMode, SRenderMode.NONE);

    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_INT, indiceat * 4);
    indiceat += 6;

    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);

    if (this.HideAxis) {
      gl.uniform1i(u.vRenderMode, VRenderMode.INVISIBLE);
    }

    gl.uniformMatrix4fv(u.vModel, false, model);
    gl.uniformMatrix4fv(u.vView, false, view);
    gl.uniformMatrix4fv(u.vProjection, false, projection);

    gl.lineWidth(1.25);
    gl.drawElements(gl.LINES, 18, gl.UNSIGNED_INT, indiceat * 4);
    indiceat += 18;

    return indiceat;
  }

  private drawMoves(
    gl: WebGL2RenderingContext,
    indiceat: number,
    projection: Mat4,
    model: Mat4,
    view: Mat4,
    u: Record<string, WebGLUniformLocation | null>
  ): number {
    gl.uniformMatrix4fv(u.vModel, false, model);
    gl.uniformMatrix4fv(u.vView, false, view);
    gl.uniformMatrix4fv(u.vProjection, false, projection);
    gl.enable(gl.DEPTH_TEST);

    let localIndiceat = 0;

    if (this.OverIdCntToLn < this.SelIdCntToLn) {
      gl.lineWidth(1.25);
      gl.uniform1i(u.sRenderMode, SRenderMode.NONE);
      gl.uniform1i(u.vRenderMode, VRenderMode.COLOR);
      if (this.OverIdCntToLn > 0) {
        gl.drawElements(gl.LINES, this.OverIdCntToLn, gl.UNSIGNED_INT, indiceat * 4);
      }
      indiceat += this.OverIdCntToLn;
      localIndiceat += this.OverIdCntToLn;

      gl.lineWidth(3.25);
      gl.uniform1i(u.vRenderMode, VRenderMode.SEL_OVER);
      if (this.OverTotIdsLn > 0) {
        gl.drawElements(gl.LINES, this.OverTotIdsLn, gl.UNSIGNED_INT, indiceat * 4);
      }
      indiceat += this.OverTotIdsLn;
      localIndiceat += this.OverTotIdsLn;

      gl.lineWidth(1.25);
      gl.uniform1i(u.vRenderMode, VRenderMode.COLOR);
      const midCount = this.SelIdCntToLn - localIndiceat;
      if (midCount > 0) {
        gl.drawElements(gl.LINES, midCount, gl.UNSIGNED_INT, indiceat * 4);
        indiceat += midCount;
        localIndiceat += midCount;
      }

      gl.lineWidth(3.25);
      gl.uniform1i(u.vRenderMode, VRenderMode.SEL_OVER);
      if (this.SelTotIdsLn > 0) {
        gl.drawElements(gl.LINES, this.SelTotIdsLn, gl.UNSIGNED_INT, indiceat * 4);
      }
      indiceat += this.SelTotIdsLn;
      localIndiceat += this.SelTotIdsLn;

      gl.lineWidth(0.5);
      gl.uniform1i(u.vRenderMode, VRenderMode.COLOR);
      gl.uniform1i(u.sRenderMode, SRenderMode.AFTERSEL);
      const tailCount = this.SumAllIdsLn - localIndiceat;
      if (tailCount > 0) {
        gl.drawElements(gl.LINES, tailCount, gl.UNSIGNED_INT, indiceat * 4);
      }
      indiceat += tailCount;
    } else {
      gl.lineWidth(1.25);
      gl.uniform1i(u.sRenderMode, SRenderMode.NONE);
      gl.uniform1i(u.vRenderMode, VRenderMode.COLOR);
      if (this.SelIdCntToLn > 0) {
        gl.drawElements(gl.LINES, this.SelIdCntToLn, gl.UNSIGNED_INT, indiceat * 4);
      }
      indiceat += this.SelIdCntToLn;
      localIndiceat += this.SelIdCntToLn;

      gl.lineWidth(3.25);
      gl.uniform1i(u.vRenderMode, VRenderMode.SEL_OVER);
      if (this.SelTotIdsLn > 0) {
        gl.drawElements(gl.LINES, this.SelTotIdsLn, gl.UNSIGNED_INT, indiceat * 4);
      }
      indiceat += this.SelTotIdsLn;
      localIndiceat += this.SelTotIdsLn;

      gl.lineWidth(0.5);
      gl.uniform1i(u.vRenderMode, VRenderMode.COLOR);
      gl.uniform1i(u.sRenderMode, SRenderMode.AFTERSEL);
      const midCount = this.OverIdCntToLn - localIndiceat;
      if (midCount > 0) {
        gl.drawElements(gl.LINES, midCount, gl.UNSIGNED_INT, indiceat * 4);
        indiceat += midCount;
        localIndiceat += midCount;
      }

      gl.lineWidth(3.25);
      gl.uniform1i(u.vRenderMode, VRenderMode.SEL_OVER);
      gl.uniform1i(u.sRenderMode, SRenderMode.AFTERSEL);
      if (this.OverTotIdsLn > 0) {
        gl.drawElements(gl.LINES, this.OverTotIdsLn, gl.UNSIGNED_INT, indiceat * 4);
      }
      indiceat += this.OverTotIdsLn;
      localIndiceat += this.OverTotIdsLn;

      gl.lineWidth(0.5);
      gl.uniform1i(u.vRenderMode, VRenderMode.COLOR);
      gl.uniform1i(u.sRenderMode, SRenderMode.AFTERSEL);
      const tailCount = this.SumAllIdsLn - localIndiceat;
      if (tailCount > 0) {
        gl.drawElements(gl.LINES, tailCount, gl.UNSIGNED_INT, indiceat * 4);
      }
      indiceat += tailCount;
    }

    gl.lineWidth(1.25);
    return indiceat;
  }

  private drawSelPoints(
    gl: WebGL2RenderingContext,
    indiceat: number,
    projection: Mat4,
    model: Mat4,
    view: Mat4,
    u: Record<string, WebGLUniformLocation | null>
  ): number {
    let pt0: Vec3 = [0, 0, 0];
    let pt1: Vec3 = [0, 0, 0];
    let col: Vec3 = [0, 0, 0];

    if (this.IndiceAtSel >= 0 && this.LastIndiceAtSel >= 0) {
      const i0 = this.IndiceAtSel * 3;
      const i1 = this.LastIndiceAtSel * 3;
      pt0 = [this.vertdata[i0], this.vertdata[i0 + 1], this.vertdata[i0 + 2]];
      pt1 = [this.vertdata[i1], this.vertdata[i1 + 1], this.vertdata[i1 + 2]];
      col = [this.coldata[i0], this.coldata[i0 + 1], this.coldata[i0 + 2]];
    }

    gl.uniformMatrix4fv(u.vView, false, view);
    gl.uniformMatrix4fv(u.vProjection, false, projection);
    gl.enable(gl.DEPTH_TEST);
    gl.uniform1i(u.sRenderMode, SRenderMode.NONE);

    if (this.IndiceAtSel >= 0) {
      gl.uniform3f(u.vCustomColor, col[0], col[1], col[2]);
      gl.uniform1i(u.vRenderMode, VRenderMode.SEL_PTS);
    } else {
      gl.uniform1i(u.vRenderMode, VRenderMode.INVISIBLE);
    }

    const m0 = mat4Identity();
    m0[12] = pt0[0];
    m0[13] = pt0[1];
    m0[14] = pt0[2];
    gl.uniformMatrix4fv(u.vModel, false, mat4Mult(m0, model));
    gl.drawElements(gl.POINTS, 1, gl.UNSIGNED_INT, indiceat * 4);
    indiceat++;

    const m1 = mat4Identity();
    m1[12] = pt1[0];
    m1[13] = pt1[1];
    m1[14] = pt1[2];
    gl.uniformMatrix4fv(u.vModel, false, mat4Mult(m1, model));
    gl.drawElements(gl.POINTS, 1, gl.UNSIGNED_INT, indiceat * 4);
    indiceat++;

    return indiceat;
  }

  private drawToolIndicator(
    gl: WebGL2RenderingContext,
    indiceat: number,
    projection: Mat4,
    model: Mat4,
    view: Mat4,
    u: Record<string, WebGLUniformLocation | null>,
    camZoomScale: number
  ): void {
    if (!this.ShowTool) return;

    const toolScale = Math.max(1e-3, camZoomScale * 0.09);
    const mTool = mat4Identity();
    mTool[0] = toolScale;
    mTool[5] = toolScale;
    mTool[10] = toolScale;
    mTool[12] = this.ToolPos[0];
    mTool[13] = this.ToolPos[1];
    mTool[14] = this.ToolPos[2];

    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.uniformMatrix4fv(u.vModel, false, mat4Mult(mTool, model));
    gl.uniformMatrix4fv(u.vView, false, view);
    gl.uniformMatrix4fv(u.vProjection, false, projection);
    gl.uniform1i(u.sRenderMode, SRenderMode.NONE);

    if (this.ToolTriCount > 0) {
      gl.uniform1i(u.vRenderMode, VRenderMode.COLOR);
      gl.drawElements(gl.TRIANGLES, this.ToolTriCount, gl.UNSIGNED_INT, indiceat * 4);
      indiceat += this.ToolTriCount;
    }

    if (this.ToolLineCount > 0) {
      gl.lineWidth(1.25);
      gl.uniform1i(u.vRenderMode, VRenderMode.COLOR);
      gl.drawElements(gl.LINES, this.ToolLineCount, gl.UNSIGNED_INT, indiceat * 4);
      indiceat += this.ToolLineCount;
    }

    if (this.ToolPtCount > 0) {
      gl.uniform3f(u.vCustomColor, 1.0, 1.0, 0.25);
      gl.uniform1i(u.vRenderMode, VRenderMode.SEL_PTS);
      gl.drawElements(gl.POINTS, this.ToolPtCount, gl.UNSIGNED_INT, indiceat * 4);
    }
  }
}

export class ncView {
  private _selGuid = '';
  private _selId = -1;

  Options: ncViewOptions;
  private Cam = new Camera();
  private ObjCollection: ObjectsCollection;

  private Anims: ViewAnimation[] = [];
  private ViewReCenterAnimTime = 400.0;

  private GlobalViewMatrix: Mat4 = mat4Identity();
  private GlobalModelMatrix: Mat4 = mat4Identity();
  private GlobalProjectionMatrix: Mat4 = mat4Identity();

  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private posBuffer: WebGLBuffer | null = null;
  private normBuffer: WebGLBuffer | null = null;
  private colBuffer: WebGLBuffer | null = null;
  private idxBuffer: WebGLBuffer | null = null;

  private attribs: Record<string, number> = {};
  private uniforms: Record<string, WebGLUniformLocation | null> = {};

  onMoveSelected?: (guid: string, id: number) => void;
  onNeedsRender?: () => void;

  constructor(options: ncViewOptions) {
    this.Options = options.clone();
    this.ObjCollection = new ObjectsCollection(this.Options);
    this.ObjCollection.reload();
  }

  get SelGuid(): string {
    return this._selGuid;
  }

  get SelId(): number {
    return this._selId;
  }

  initWebGL(canvas: HTMLCanvasElement): void {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
    if (!gl) return;
    this.gl = gl;

    const vs = this.compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(prog));
      gl.deleteProgram(prog);
      return;
    }
    this.program = prog;
    gl.useProgram(prog);

    this.attribs = {
      vPosition: gl.getAttribLocation(prog, 'vPosition'),
      vNormal: gl.getAttribLocation(prog, 'vNormal'),
      vColor: gl.getAttribLocation(prog, 'vColor'),
    };

    this.uniforms = {
      vRenderMode: gl.getUniformLocation(prog, 'vRenderMode'),
      vCustomColor: gl.getUniformLocation(prog, 'vCustomColor'),
      vProjection: gl.getUniformLocation(prog, 'vProjection'),
      vModel: gl.getUniformLocation(prog, 'vModel'),
      vView: gl.getUniformLocation(prog, 'vView'),
      sRenderMode: gl.getUniformLocation(prog, 'sRenderMode'),
    };

    this.posBuffer = gl.createBuffer();
    this.normBuffer = gl.createBuffer();
    this.colBuffer = gl.createBuffer();
    this.idxBuffer = gl.createBuffer();

    gl.clearColor(0.7, 0.7, 0.7, 1.0);
    gl.depthMask(true);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.BLEND);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1, 1);

    this.Options.ViewSizeX = canvas.width || 1;
    this.Options.ViewSizeY = canvas.height || 1;
    gl.viewport(0, 0, this.Options.ViewSizeX, this.Options.ViewSizeY);

    this.ObjCollection.reload();
    if (this._selGuid) {
      const selObj = this.ObjCollection.MoveObjList.find((x) => x.MoveGuid === this._selGuid) ?? null;
      this.ObjCollection.setMoveSelection(selObj);
    } else {
      this.ObjCollection.setMoveSelection(null);
    }
    this.viewPortUpdate();
    this.bind();
    if (!this._selGuid) {
      this.selectMove(new ncMove());
    }
  }

  private compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  private bind(): void {
    const gl = this.gl;
    if (!gl || !this.program) return;

    gl.useProgram(this.program);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.ObjCollection.vertdata, gl.STATIC_DRAW);
    if (this.attribs.vPosition >= 0) {
      gl.enableVertexAttribArray(this.attribs.vPosition);
      gl.vertexAttribPointer(this.attribs.vPosition, 3, gl.FLOAT, false, 0, 0);
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, this.normBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.ObjCollection.normdata, gl.STATIC_DRAW);
    if (this.attribs.vNormal >= 0) {
      gl.enableVertexAttribArray(this.attribs.vNormal);
      gl.vertexAttribPointer(this.attribs.vNormal, 3, gl.FLOAT, false, 0, 0);
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, this.colBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.ObjCollection.coldata, gl.STATIC_DRAW);
    if (this.attribs.vColor >= 0) {
      gl.enableVertexAttribArray(this.attribs.vColor);
      gl.vertexAttribPointer(this.attribs.vColor, 3, gl.FLOAT, false, 0, 0);
    }

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.idxBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.ObjCollection.indicedata, gl.STATIC_DRAW);
  }

  private viewPortUpdate(): void {
    this.GlobalViewMatrix = this.Cam.getViewMatrix();
    const aspect = this.Options.ViewSizeY > 0 ? this.Options.ViewSizeX / this.Options.ViewSizeY : 1;
    this.GlobalProjectionMatrix = mat4CreateOrthographic(2.0 * aspect, 2.0, 100.0, -100.0);
  }

  viewChangeSize(sizeX: number, sizeY: number): void {
    this.Options.ViewSizeX = Math.max(1, sizeX);
    this.Options.ViewSizeY = Math.max(1, sizeY);
    this.viewPortUpdate();
  }

  stepAnimations(): boolean {
    if (this.Anims.length === 0) return false;
    const remaining: ViewAnimation[] = [];

    for (const a of this.Anims) {
      a.CurStep++;
      const t = a.CurStep / a.TotStep;

      const sR: Vec3 = [a.StartMatrix[0], a.StartMatrix[4], a.StartMatrix[8]];
      const eR: Vec3 = [a.EndMatrix[0], a.EndMatrix[4], a.EndMatrix[8]];
      const newR = vec3Normalize([
        sR[0] + t * (eR[0] - sR[0]),
        sR[1] + t * (eR[1] - sR[1]),
        sR[2] + t * (eR[2] - sR[2]),
      ]);

      const sU: Vec3 = [a.StartMatrix[1], a.StartMatrix[5], a.StartMatrix[9]];
      const eU: Vec3 = [a.EndMatrix[1], a.EndMatrix[5], a.EndMatrix[9]];
      let newU = vec3Normalize([
        sU[0] + t * (eU[0] - sU[0]),
        sU[1] + t * (eU[1] - sU[1]),
        sU[2] + t * (eU[2] - sU[2]),
      ]);

      const newV = vec3Normalize(vec3Cross(newU, newR));
      newU = vec3Normalize(vec3Cross(newR, newV));

      this.Cam.M[0] = newR[0];
      this.Cam.M[4] = newR[1];
      this.Cam.M[8] = newR[2];

      this.Cam.M[1] = newU[0];
      this.Cam.M[5] = newU[1];
      this.Cam.M[9] = newU[2];

      this.Cam.M[2] = newV[0];
      this.Cam.M[6] = newV[1];
      this.Cam.M[10] = newV[2];

      this.Cam.M[15] = a.StartMatrix[15] + t * (a.EndMatrix[15] - a.StartMatrix[15]);

      this.GlobalModelMatrix[12] = a.StartMatrix[12] + t * (a.EndMatrix[12] - a.StartMatrix[12]);
      this.GlobalModelMatrix[13] = a.StartMatrix[13] + t * (a.EndMatrix[13] - a.StartMatrix[13]);
      this.GlobalModelMatrix[14] = a.StartMatrix[14] + t * (a.EndMatrix[14] - a.StartMatrix[14]);

      if (a.CurStep < a.TotStep) {
        remaining.push(a);
      }
    }

    this.Anims = remaining;
    this.viewPortUpdate();
    return true;
  }

  viewPortPaint(): void {
    const gl = this.gl;
    if (!gl || !this.program) return;

    this.stepAnimations();

    gl.useProgram(this.program);
    gl.viewport(0, 0, this.Options.ViewSizeX, this.Options.ViewSizeY);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    this.ObjCollection.draw(
      gl,
      this.GlobalProjectionMatrix,
      this.GlobalModelMatrix,
      this.GlobalViewMatrix,
      this.uniforms,
      this.Cam.M[15]
    );
    gl.flush();
  }

  setToolPosition(pos: Vec3 | null, triggerRender = true): void {
    if (pos) {
      this.ObjCollection.ToolPos = [pos[0], pos[1], pos[2]];
      this.ObjCollection.ShowTool = true;
    } else {
      this.ObjCollection.ShowTool = false;
    }
    if (triggerRender) {
      this.onNeedsRender?.();
    }
  }

  updateViewOpts(opts: ncViewOptions): void {
    opts.ViewSizeX = this.Options.ViewSizeX;
    opts.ViewSizeY = this.Options.ViewSizeY;
    this.Options = opts.clone();
    this.ObjCollection.updateViewOpts(this.Options);
  }

  loadJob(job: ncJob): void {
    const moveList: MoveObject[] = [];
    const colorTable = new Map<number, RgbColor>();

    const colors: RgbColor[] = [
      this.Options.FeedColor0,
      this.Options.FeedColor1,
      this.Options.FeedColor2,
      this.Options.FeedColor3,
      this.Options.FeedColor4,
      this.Options.FeedColor5,
      this.Options.FeedColor6,
      this.Options.FeedColor7,
      this.Options.FeedColor8,
      this.Options.FeedColor9,
    ];

    let curColorId = 0;
    if (job.MoveList.length > 0) {
      let curNb = job.MoveList[0].ToolNb;
      colorTable.set(curNb, colors[curColorId]);
      curColorId++;
      for (const m of job.MoveList) {
        if (m.ToolNb !== curNb) {
          curNb = m.ToolNb;
          if (!colorTable.has(curNb)) {
            colorTable.set(curNb, colors[curColorId]);
            curColorId++;
            if (curColorId >= 9) curColorId = 0;
          }
        }
      }
    }

    for (const src of job.MoveList) {
      const m = src.clone();
      switch (m.Type) {
        case MoveType.Rapid:
          if (!this.Options.HideRapids) {
            moveList.push(new MoveObject([m], this.Options.RapidColor));
          } else {
            moveList.push(new MoveObject(m.MoveGuid));
          }
          break;
        case MoveType.Linear: {
          const col = m.Color.a > 0 ? m.Color : (colorTable.get(m.ToolNb) ?? this.Options.FeedColor0);
          moveList.push(new MoveObject([m], col));
          break;
        }
        case MoveType.CircularCW:
        case MoveType.CircularCCW: {
          const segList = polygonizeArc(m, this.Options.ArcSectors);
          const col = m.Color.a > 0 ? m.Color : (colorTable.get(m.ToolNb) ?? this.Options.FeedColor0);
          moveList.push(new MoveObject(segList, col));
          break;
        }
      }
    }

    this.ObjCollection.MoveObjList = moveList;
    this.ObjCollection.reload();
    this.ObjCollection.setMoveSelection(null);
    this._selGuid = '';
    this._selId = -1;
    this.viewPortUpdate();
    this.bind();
  }

  selectMove(move: ncMove): void {
    const cm = this.ObjCollection.MoveObjList.find((x) => x.MoveGuid === move.MoveGuid) ?? null;
    this.ObjCollection.setMoveSelection(cm);

    if (!cm) {
      this._selGuid = '';
      this._selId = -1;
    } else {
      this._selGuid = move.MoveGuid;
      this._selId = this.ObjCollection.MoveObjList.findIndex((x) => x.MoveGuid === move.MoveGuid);
    }
    this.onNeedsRender?.();
  }

  recenter(): void {
    let isdef = false;
    let min: Vec3 = [0, 0, 0];
    let max: Vec3 = [0, 0, 0];

    for (const obj of this.ObjCollection.MoveObjList) {
      if (obj.IndiceCountLn > 0) {
        const minObj = obj.getMin();
        const maxObj = obj.getMax();
        if (!isdef) {
          min = [...minObj];
          max = [...maxObj];
          isdef = true;
        } else {
          min[0] = Math.min(minObj[0], min[0]);
          min[1] = Math.min(minObj[1], min[1]);
          min[2] = Math.min(minObj[2], min[2]);
          max[0] = Math.max(maxObj[0], max[0]);
          max[1] = Math.max(maxObj[1], max[1]);
          max[2] = Math.max(maxObj[2], max[2]);
        }
      }
    }

    const startMatrix = mat4Clone(this.Cam.M);
    startMatrix[12] = this.GlobalModelMatrix[12];
    startMatrix[13] = this.GlobalModelMatrix[13];
    startMatrix[14] = this.GlobalModelMatrix[14];

    const endMatrix = this.Cam.setCam(min, max, this.Options);
    const steps = Math.max(1, Math.round(this.ViewReCenterAnimTime / this.Options.RefreshTime));
    this.Anims = [new ViewAnimation(steps, startMatrix, endMatrix)];
    this.onNeedsRender?.();
  }

  wheelZoom(X: number, Y: number, delta: number): void {
    let V: Vec4 = [
      (((X - this.Options.ViewSizeX / 2) / this.Options.ViewSizeY) / 2) * this.Cam.M[15] * Math.sign(delta),
      ((-((Y - this.Options.ViewSizeY / 2) / this.Options.ViewSizeY)) / 2) * this.Cam.M[15] * Math.sign(delta),
      0,
      1,
    ];
    const viewInvCam = mat4Invert(this.Cam.M);
    V = vec4TransformRow(V, viewInvCam);

    this.GlobalModelMatrix[12] += V[0];
    this.GlobalModelMatrix[13] += V[1];
    this.GlobalModelMatrix[14] += V[2];

    this.Cam.zoomWheel(delta);
    this.viewPortUpdate();
    this.onNeedsRender?.();
  }

  mousePan(dX: number, dY: number): void {
    let V: Vec4 = [
      (dX / this.Options.ViewSizeY) * 2 * this.Cam.M[15],
      (-dY / this.Options.ViewSizeY) * 2 * this.Cam.M[15],
      0,
      1,
    ];
    const viewInvCam = mat4Invert(this.Cam.M);
    V = vec4TransformRow(V, viewInvCam);

    this.GlobalModelMatrix[12] += V[0];
    this.GlobalModelMatrix[13] += V[1];
    this.GlobalModelMatrix[14] += V[2];
    this.viewPortUpdate();
    this.onNeedsRender?.();
  }

  mouseRotate(dX: number, dY: number): void {
    this.Cam.rot(dX, dY);
    this.viewPortUpdate();
    this.onNeedsRender?.();
  }

  mouseHighlight(X: number, Y: number): void {
    const ms = this.getMoveByMousePos(X, Y);
    this.ObjCollection.setMoveHighLighted(ms.move);
    this.onNeedsRender?.();
  }

  mouseMoveSelect(X: number, Y: number): void {
    const ms = this.getMoveByMousePos(X, Y);
    if (!ms.move) {
      this.onMoveSelected?.('', -1);
    } else {
      this.onMoveSelected?.(ms.move.MoveGuid, ms.moveId);
    }
  }

  private getMoveByMousePos(X: number, Y: number): { move: MoveObject | null; moveId: number } {
    try {
      const vec = this.unProjectMouseClick(X, Y);
      const rayOrigin: Vec3 = [
        vec[0] - this.GlobalModelMatrix[12] - this.ObjCollection.MovesModelMatrix[12],
        vec[1] - this.GlobalModelMatrix[13] - this.ObjCollection.MovesModelMatrix[13],
        vec[2] - this.GlobalModelMatrix[14] - this.ObjCollection.MovesModelMatrix[14],
      ];
      const rayDir: Vec3 = [this.GlobalViewMatrix[2], this.GlobalViewMatrix[6], this.GlobalViewMatrix[10]];

      let hit = false;
      let id = -1;
      let mint = 0;

      for (let i = 0; i < this.ObjCollection.MoveObjList.length; i++) {
        const obj = this.ObjCollection.MoveObjList[i];
        for (let j = 0; j < obj.IndiceCountLn; j += 2) {
          const vec0 = vec3TransformVector(
            obj.VertexLn[obj.IndicesLn[j]],
            this.ObjCollection.MovesModelMatrix
          );
          const vec1 = vec3TransformVector(
            obj.VertexLn[obj.IndicesLn[j + 1]],
            this.ObjCollection.MovesModelMatrix
          );

          const res = this.rayLnIntersection(rayOrigin, rayDir, vec0, vec1);
          if (res.hit) {
            if (!hit || res.t < mint) {
              hit = true;
              id = i;
              mint = res.t;
            }
          }
        }
      }

      if (hit && id >= 0) {
        return { move: this.ObjCollection.MoveObjList[id], moveId: id };
      }
      return { move: null, moveId: -1 };
    } catch {
      return { move: null, moveId: -1 };
    }
  }

  private unProjectMouseClick(X: number, Y: number): Vec4 {
    let vec: Vec4 = [
      (2.0 * X) / this.Options.ViewSizeX - 1.0,
      -((2.0 * Y) / this.Options.ViewSizeY - 1.0),
      0.0,
      1.0,
    ];

    const viewInv = mat4Invert(this.GlobalViewMatrix);
    const projInv = mat4Invert(this.GlobalProjectionMatrix);

    vec = vec4TransformRow(vec, projInv);
    vec = vec4TransformRow(vec, viewInv);

    if (Math.abs(vec[3]) > 1e-6) {
      vec[0] /= vec[3];
      vec[1] /= vec[3];
      vec[2] /= vec[3];
    }
    return vec;
  }

  private rayLnIntersection(
    rayOrigin: Vec3,
    rayDir: Vec3,
    vec0: Vec3,
    vec1: Vec3,
    eps = 1e-2
  ): { hit: boolean; t: number } {
    const uu = vec3Dot(rayDir, rayDir);
    const vec10: Vec3 = [vec1[0] - vec0[0], vec1[1] - vec0[1], vec1[2] - vec0[2]];
    const L = Math.hypot(vec10[0], vec10[1], vec10[2]);
    if (L < 1e-9) return { hit: false, t: 0 };

    const movedir: Vec3 = [vec10[0] / L, vec10[1] / L, vec10[2] / L];
    const vecro0: Vec3 = [rayOrigin[0] - vec0[0], rayOrigin[1] - vec0[1], rayOrigin[2] - vec0[2]];
    const vecro1: Vec3 = [vec1[0] - rayOrigin[0], vec1[1] - rayOrigin[1], vec1[2] - rayOrigin[2]];

    const c0 = vec3Cross(vecro0, rayDir);
    const d0 = Math.hypot(c0[0], c0[1], c0[2]);
    const c1 = vec3Cross(vecro1, rayDir);
    const d1 = Math.hypot(c1[0], c1[1], c1[2]);

    const uv = vec3Dot(rayDir, movedir);
    const vv = vec3Dot(movedir, movedir);
    const uw = vec3Dot(rayDir, vecro0);
    const vw = vec3Dot(movedir, vecro0);

    let d = 1e9;
    let t = 0;

    if (Math.abs(uu * vv - uv * uv) < eps) {
      d = d0;
    } else {
      const sc = (uv * vw - vv * uw) / (uu * vv - uv * uv);
      const tc = (uu * vw - uv * uw) / (uu * vv - uv * uv);
      if (tc >= 0 && tc <= L) {
        const dp: Vec3 = [
          rayOrigin[0] - vec0[0] + sc * rayDir[0] - tc * movedir[0],
          rayOrigin[1] - vec0[1] + sc * rayDir[1] - tc * movedir[1],
          rayOrigin[2] - vec0[2] + sc * rayDir[2] - tc * movedir[2],
        ];
        d = Math.hypot(dp[0], dp[1], dp[2]);
        t = sc;
      } else {
        t = vec3Dot(vecro1, rayDir) / uu;
        d = d0 < d1 ? d0 : d1;
      }
    }

    if (d / this.Cam.M[15] < eps) {
      return { hit: true, t };
    }
    return { hit: false, t: 0 };
  }

  hasActiveAnimations(): boolean {
    return this.Anims.length > 0;
  }
}
