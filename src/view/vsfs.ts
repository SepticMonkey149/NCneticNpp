export const VERTEX_SHADER = `
precision mediump float;

varying vec4 sColor;

attribute vec3 vPosition;
attribute vec3 vNormal;
attribute vec3 vColor;

uniform int vRenderMode;
uniform vec3 vCustomColor;

uniform mat4 vProjection;
uniform mat4 vModel;
uniform mat4 vView;

const float lightAway = 1000.0;
const float kd = 0.9;

void main() {
  gl_Position = vProjection * vView * vModel * vec4(vPosition, 1.0);
  gl_PointSize = 7.0;
  sColor = vec4(vColor.r, vColor.g, vColor.b, 1.0);

  if (vRenderMode == 1 || vRenderMode == 2) {
    vec3 eyepos = -lightAway * vView[3][3] * vec3(vView[0][2], vView[1][2], vView[2][2]);
    mat3 modelMat3 = mat3(vModel[0].xyz, vModel[1].xyz, vModel[2].xyz);
    vec3 worldpos = modelMat3 * vPosition;
    vec3 V = normalize(eyepos - worldpos);

    vec3 worldnorm1 = normalize(modelMat3 * vNormal);
    vec3 worldnorm2 = normalize(modelMat3 * -vNormal);

    float diffuse1 = kd * max(0.0, dot(V, worldnorm1));
    float diffuse2 = kd * max(0.0, dot(V, worldnorm2));
    float light = max(diffuse1, diffuse2);

    if (vRenderMode == 1) {
      sColor = vec4(light * vColor.r, light * vColor.g, light * vColor.b, sColor.a);
    } else {
      sColor = vec4(light * vCustomColor.r, light * vCustomColor.g, light * vCustomColor.b, sColor.a);
    }
  } else if (vRenderMode == 3) {
    gl_Position = vec4(0.0, 0.0, 0.0, 0.0);
    sColor.a = 0.0;
  } else if (vRenderMode == 4) {
    sColor = vec4(min(1.0, 1.5 * vColor.r), min(1.0, 1.5 * vColor.g), min(1.0, 1.5 * vColor.b), sColor.a);
  } else if (vRenderMode == 5) {
    sColor = vec4(vCustomColor.r, vCustomColor.g, vCustomColor.b, 1.0);
  }
}
`;

export const FRAGMENT_SHADER = `
precision mediump float;

varying vec4 sColor;

uniform int sRenderMode;

void main() {
  gl_FragColor = sColor;

  if (sRenderMode == 1) {
    gl_FragColor.a = 0.5;
  } else if (sRenderMode == 2) {
    gl_FragColor.a = 0.25;
  }
}
`;
