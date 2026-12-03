import { ncMove } from '../core/types';
import { RgbColor } from '../core/util';
import { Mat4, Vec3, mat4Clone } from './mat4';

export class MoveObject {
  IndiceCountLn = 0;
  VertexCountLn = 0;
  IndiceAtLn = 0;

  Color: Vec3 = [1, 1, 1];
  IndicesLn: number[] = [];
  VertexLn: Vec3[] = [];
  MoveGuid = '';

  constructor(guidOrMoves: string | ncMove[], col?: RgbColor) {
    if (typeof guidOrMoves === 'string') {
      this.MoveGuid = guidOrMoves;
    } else if (guidOrMoves.length > 0 && col) {
      this.Color = [col.r / 255, col.g / 255, col.b / 255];
      this.MoveGuid = guidOrMoves[0].MoveGuid;
      this.addLn(guidOrMoves);
    }
  }

  private addLn(movelist: ncMove[]): void {
    this.VertexLn.push([movelist[0].P0.X, movelist[0].P0.Y, movelist[0].P0.Z]);
    this.VertexCountLn++;

    for (let i = 0; i < movelist.length; i++) {
      this.VertexLn.push([movelist[i].P.X, movelist[i].P.Y, movelist[i].P.Z]);
      this.VertexCountLn++;
      this.IndicesLn.push(i, i + 1);
      this.IndiceCountLn += 2;
    }
  }

  getMin(): Vec3 {
    const min: Vec3 = [1e9, 1e9, 1e9];
    for (let i = 0; i < this.IndiceCountLn; i++) {
      const v = this.VertexLn[this.IndicesLn[i]];
      min[0] = Math.min(v[0], min[0]);
      min[1] = Math.min(v[1], min[1]);
      min[2] = Math.min(v[2], min[2]);
    }
    return min;
  }

  getMax(): Vec3 {
    const max: Vec3 = [-1e9, -1e9, -1e9];
    for (let i = 0; i < this.IndiceCountLn; i++) {
      const v = this.VertexLn[this.IndicesLn[i]];
      max[0] = Math.max(v[0], max[0]);
      max[1] = Math.max(v[1], max[1]);
      max[2] = Math.max(v[2], max[2]);
    }
    return max;
  }

  getIndicesLn(offset = 0): number[] {
    if (this.IndiceCountLn < 1) return [];
    const ids = new Array<number>(this.IndiceCountLn);
    for (let i = 0; i < this.IndiceCountLn; i++) {
      ids[i] = this.IndicesLn[i] + offset;
    }
    return ids;
  }
}

export class ViewAnimation {
  CurStep = 0;
  TotStep: number;
  StartMatrix: Mat4;
  EndMatrix: Mat4;

  constructor(nt: number, m0: Mat4, m1: Mat4) {
    this.TotStep = Math.max(1, nt);
    this.StartMatrix = mat4Clone(m0);
    this.EndMatrix = mat4Clone(m1);
  }
}
