// Row-major 4x4 matrix and vector helpers matching OpenTK Matrix4 / Vector3 / Vector4 conventions.

export type Vec3 = [number, number, number];
export type Vec4 = [number, number, number, number];
export type Mat4 = Float32Array; // 16 elements, row-major: r * 4 + c

export function mat4Identity(): Mat4 {
  const m = new Float32Array(16);
  m[0] = 1;
  m[5] = 1;
  m[10] = 1;
  m[15] = 1;
  return m;
}

export function mat4FromValues(
  m00: number, m01: number, m02: number, m03: number,
  m10: number, m11: number, m12: number, m13: number,
  m20: number, m21: number, m22: number, m23: number,
  m30: number, m31: number, m32: number, m33: number
): Mat4 {
  return new Float32Array([
    m00, m01, m02, m03,
    m10, m11, m12, m13,
    m20, m21, m22, m23,
    m30, m31, m32, m33,
  ]);
}

export function mat4Clone(a: Mat4): Mat4 {
  return new Float32Array(a);
}

export function mat4Mult(a: Mat4, b: Mat4): Mat4 {
  const out = new Float32Array(16);
  for (let r = 0; r < 4; r++) {
    const r4 = r * 4;
    const a0 = a[r4];
    const a1 = a[r4 + 1];
    const a2 = a[r4 + 2];
    const a3 = a[r4 + 3];
    out[r4] = a0 * b[0] + a1 * b[4] + a2 * b[8] + a3 * b[12];
    out[r4 + 1] = a0 * b[1] + a1 * b[5] + a2 * b[9] + a3 * b[13];
    out[r4 + 2] = a0 * b[2] + a1 * b[6] + a2 * b[10] + a3 * b[14];
    out[r4 + 3] = a0 * b[3] + a1 * b[7] + a2 * b[11] + a3 * b[15];
  }
  return out;
}

export function mat4CreateOrthographic(
  width: number,
  height: number,
  zNear: number,
  zFar: number
): Mat4 {
  const m = mat4Identity();
  const invRL = width !== 0 ? 1.0 / width : 1.0;
  const invTB = height !== 0 ? 1.0 / height : 1.0;
  const invFN = 1.0 / (zFar - zNear);

  m[0] = 2.0 * invRL;
  m[5] = 2.0 * invTB;
  m[10] = -2.0 * invFN;
  m[14] = -(zFar + zNear) * invFN;
  m[15] = 1.0;
  return m;
}

// OpenTK Matrix4.CreateFromAxisAngle (row-vector convention)
export function mat4CreateFromAxisAngle(axis: Vec3, angle: number): Mat4 {
  const len = Math.hypot(axis[0], axis[1], axis[2]);
  if (len < 1e-12) return mat4Identity();
  const x = axis[0] / len;
  const y = axis[1] / len;
  const z = axis[2] / len;

  const cos = Math.cos(-angle);
  const sin = Math.sin(-angle);
  const t = 1.0 - cos;

  return mat4FromValues(
    t * x * x + cos,     t * x * y - sin * z, t * x * z + sin * y, 0,
    t * x * y + sin * z, t * y * y + cos,     t * y * z - sin * x, 0,
    t * x * z - sin * y, t * y * z + sin * x, t * z * z + cos,     0,
    0, 0, 0, 1
  );
}

// Row-vector * matrix: v * M (matches OpenTK Vector4.Transform)
export function vec4TransformRow(v: Vec4, m: Mat4): Vec4 {
  return [
    v[0] * m[0] + v[1] * m[4] + v[2] * m[8] + v[3] * m[12],
    v[0] * m[1] + v[1] * m[5] + v[2] * m[9] + v[3] * m[13],
    v[0] * m[2] + v[1] * m[6] + v[2] * m[10] + v[3] * m[14],
    v[0] * m[3] + v[1] * m[7] + v[2] * m[11] + v[3] * m[15],
  ];
}

// OpenTK Vector3.TransformVector (ignores translation)
export function vec3TransformVector(v: Vec3, m: Mat4): Vec3 {
  return [
    v[0] * m[0] + v[1] * m[4] + v[2] * m[8],
    v[0] * m[1] + v[1] * m[5] + v[2] * m[9],
    v[0] * m[2] + v[1] * m[6] + v[2] * m[10],
  ];
}

export function mat4Invert(m: Mat4): Mat4 {
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
  const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
  const a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];

  const b00 = a00 * a11 - a01 * a10;
  const b01 = a00 * a12 - a02 * a10;
  const b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11;
  const b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30;
  const b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31;
  const b10 = a21 * a33 - a23 * a31;
  const b11 = a22 * a33 - a23 * a32;

  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (Math.abs(det) < 1e-12) {
    return mat4Identity();
  }
  det = 1.0 / det;

  return new Float32Array([
    (a11 * b11 - a12 * b10 + a13 * b09) * det,
    (a02 * b10 - a01 * b11 - a03 * b09) * det,
    (a31 * b05 - a32 * b04 + a33 * b03) * det,
    (a22 * b04 - a21 * b05 - a23 * b03) * det,
    (a12 * b08 - a10 * b11 - a13 * b07) * det,
    (a00 * b11 - a02 * b08 + a03 * b07) * det,
    (a32 * b02 - a30 * b05 - a33 * b01) * det,
    (a20 * b05 - a22 * b02 + a23 * b01) * det,
    (a10 * b10 - a11 * b08 + a13 * b06) * det,
    (a01 * b08 - a00 * b10 - a03 * b06) * det,
    (a30 * b04 - a31 * b02 + a33 * b00) * det,
    (a21 * b02 - a20 * b04 - a23 * b00) * det,
    (a11 * b07 - a10 * b09 - a12 * b06) * det,
    (a00 * b09 - a01 * b07 + a02 * b06) * det,
    (a31 * b01 - a30 * b03 - a32 * b00) * det,
    (a20 * b03 - a21 * b01 + a22 * b00) * det,
  ]);
}

export function vec3Normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2]);
  if (len < 1e-12) return [0, 0, 0];
  return [v[0] / len, v[1] / len, v[2] / len];
}

export function vec3Cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function vec3Dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
