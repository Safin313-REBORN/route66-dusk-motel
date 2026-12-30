import * as THREE from 'three';

/**
 * Shared live sun direction vector updated by DuskAtmosphere's active cascade.
 * Used by Leaf Translucency / SSS and Grass backlit tip scattering.
 */
export const sharedSunDir = new THREE.Vector3(-0.82, 0.28, 0.50).normalize();

/**
 * Cached 512x512 procedural metallic micro-flake normal map for automotive clearcoat paint.
 * Generates densely packed randomly tilted triangular/hex specular micro-flakes.
 */
let cachedFlakeNormalTex: THREE.CanvasTexture | null = null;
export function getFlakeNormalTexture(): THREE.CanvasTexture {
  if (cachedFlakeNormalTex) return cachedFlakeNormalTex;

  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  // Neutral tangent normal (0, 0, 1) -> (128, 128, 255)
  ctx.fillStyle = 'rgb(128,128,255)';
  ctx.fillRect(0, 0, size, size);

  let seed = 918273;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Paint ~18,000 tiny metallic flakes with randomized tangent-space tilt
  for (let i = 0; i < 18000; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 0.8 + rnd() * 1.45;
    const nx = (rnd() - 0.5) * 0.82;
    const ny = (rnd() - 0.5) * 0.82;
    const nz = Math.sqrt(Math.max(0.05, 1.0 - nx * nx - ny * ny));
    const rr = Math.floor((nx * 0.5 + 0.5) * 255);
    const gg = Math.floor((ny * 0.5 + 0.5) * 255);
    const bb = Math.floor((nz * 0.5 + 0.5) * 255);
    ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
    ctx.fillRect(x, y, r, r);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  cachedFlakeNormalTex = tex;
  return tex;
}

/**
 * Upgrade #10: Clearcoat Flake Shader (Automotive Glossy Paint w/ Micro-Metallic Sparkles).
 * Uses MeshPhysicalMaterial clearcoat + procedural micro-flake normal map +
 * view-dependent anisotropic glitter highlight injected cleanly into outgoingLight.
 */
export function createClearcoatFlakeMaterial(
  colorHex: string,
  envMap?: THREE.Texture | null,
  options?: { roughness?: number; metalness?: number; flakeScale?: number; flakeStrength?: number }
): THREE.MeshPhysicalMaterial {
  const flakeTex = getFlakeNormalTexture();
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(colorHex),
    metalness: options?.metalness ?? 0.78,
    roughness: options?.roughness ?? 0.24,
    clearcoat: 1.0,
    clearcoatRoughness: 0.055,
    reflectivity: 1.0,
    normalMap: flakeTex,
    normalScale: new THREE.Vector2(0.08, 0.08),
    envMap: envMap ?? null,
    envMapIntensity: 1.12,
  });

  const flakeStrength = options?.flakeStrength ?? 0.2;
  const flakeScale = options?.flakeScale ?? 105.0;

  mat.customProgramCacheKey = () => `clearcoat-flake-v1-${flakeScale}-${flakeStrength}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFlakeSunDir = { value: sharedSunDir };
    shader.uniforms.uFlakeScale = { value: flakeScale };
    shader.uniforms.uFlakeStrength = { value: flakeStrength };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vFlakeWorldPos;
varying vec3 vFlakeWorldNorm;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
{
  vec4 _fwPos = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    _fwPos = instanceMatrix * _fwPos;
  #endif
  _fwPos = modelMatrix * _fwPos;
  vFlakeWorldPos = _fwPos.xyz;
  vFlakeWorldNorm = normalize(mat3(modelMatrix) * objectNormal);
}`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uFlakeSunDir;
uniform float uFlakeScale;
uniform float uFlakeStrength;
varying vec3 vFlakeWorldPos;
varying vec3 vFlakeWorldNorm;

float _flakeHash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

vec3 _flakeJitter(vec3 cell) {
  float h1 = _flakeHash31(cell);
  float h2 = _flakeHash31(cell + vec3(17.1, 31.7, 9.3));
  float h3 = _flakeHash31(cell + vec3(5.4, 13.9, 41.2));
  return normalize(vec3(h1 - 0.5, h2 - 0.5, h3 - 0.5) + vec3(0.0001));
}`
      )
      .replace(
        '#include <opaque_fragment>',
        `{
  vec3 _fN = normalize(vFlakeWorldNorm);
  vec3 _fV = normalize(cameraPosition - vFlakeWorldPos + vec3(0.0001));
  vec3 _fH = normalize(_fV + normalize(uFlakeSunDir) + vec3(0.0001));
  // Dual-scale procedural micro-metallic paint flake sparkle (glints with camera orbit!)
  vec3 _cellA = floor(vFlakeWorldPos * uFlakeScale);
  vec3 _cellB = floor(vFlakeWorldPos * (uFlakeScale * 1.85) + 11.7);
  vec3 _fnA = normalize(_fN + _flakeJitter(_cellA) * 0.55);
  vec3 _fnB = normalize(_fN + _flakeJitter(_cellB) * 0.65);
  float _glintA = pow(max(0.0001, dot(_fnA, _fH)), 44.0);
  float _glintB = pow(max(0.0001, dot(_fnB, _fH)), 64.0) * 0.8;
  // Secondary dusk sky reflection glint
  vec3 _fH2 = normalize(_fV + normalize(vec3(0.35, 0.72, 0.58)));
  float _glintSky = pow(max(0.0001, dot(_fnA, _fH2)), 52.0) * 0.45;
  float _distFade = clamp(1.0 - length(cameraPosition - vFlakeWorldPos) / 28.0, 0.0, 1.0);
  float _spark = (_glintA + _glintB + _glintSky) * _distFade * uFlakeStrength;
  vec3 _flakeCol = mix(vec3(1.0, 0.86, 0.68), diffuseColor.rgb * 1.45 + vec3(0.28), 0.45);
  outgoingLight += _flakeCol * min(_spark, 0.95);
}
#include <opaque_fragment>`
      );
  };

  mat.needsUpdate = true;
  return mat;
}

/**
 * Upgrade #2: Parallax Occlusion Mapping (POM) via onBeforeCompile.
 * Uses 10-step steep ray-march + 4-step binary refinement in world-space cotangent TBN
 * derived from screen-space dFdx/dFdy (zero extra vertex tangent attributes needed).
 * Strictly NaN-safe for EffectComposer Bloom mip pyramids.
 */
export function applyParallaxOcclusionMapping(
  mat: THREE.MeshStandardMaterial,
  heightTex: THREE.Texture,
  scale = 0.038,
  steps = 10
): THREE.MeshStandardMaterial {
  const safeSteps = Math.max(4, Math.min(16, Math.round(steps)));
  mat.customProgramCacheKey = () => `pom-v1-${safeSteps}-${scale.toFixed(4)}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPomHeightMap = { value: heightTex };
    shader.uniforms.uPomScale = { value: scale };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vPomWorldPos;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
{
  vec4 _pWp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    _pWp = instanceMatrix * _pWp;
  #endif
  _pWp = modelMatrix * _pWp;
  vPomWorldPos = _pWp.xyz;
}`
      );

    // Replace map_fragment, roughnessmap_fragment, and normal_fragment_maps with local UV offsets
    const mapExpanded = THREE.ShaderChunk.map_fragment.replace(
      'texture2D( map, vMapUv )',
      'texture2D( map, vMapUv + _pomOffset )'
    );
    const roughExpanded = THREE.ShaderChunk.roughnessmap_fragment.replace(
      'texture2D( roughnessMap, vRoughnessMapUv )',
      'texture2D( roughnessMap, vRoughnessMapUv + _pomOffset )'
    );
    const normExpanded = THREE.ShaderChunk.normal_fragment_maps.replace(
      'texture2D( normalMap, vNormalMapUv )',
      'texture2D( normalMap, vNormalMapUv + _pomOffset )'
    );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D uPomHeightMap;
uniform float uPomScale;
varying vec3 vPomWorldPos;

vec2 _computePomOffset(vec2 uv, vec3 wPos, vec3 wViewDir) {
  float _dist = length(cameraPosition - wPos);
  float _fade = clamp(1.0 - _dist / 36.0, 0.0, 1.0);
  if (_fade <= 0.01) return vec2(0.0);

  vec3 _dp1 = dFdx(wPos);
  vec3 _dp2 = dFdy(wPos);
  vec2 _duv1 = dFdx(uv);
  vec2 _duv2 = dFdy(uv);

  float _det = _duv1.x * _duv2.y - _duv1.y * _duv2.x;
  if (abs(_det) < 0.000001) return vec2(0.0);

  vec3 _wN = normalize(cross(_dp1, _dp2) + vec3(0.00001));
  if (dot(_wN, wViewDir) < 0.0) _wN = -_wN;

  float _invDet = 1.0 / _det;
  vec3 _wT = (_dp1 * _duv2.y - _dp2 * _duv1.y) * _invDet;
  vec3 _wB = (_dp2 * _duv1.x - _dp1 * _duv2.x) * _invDet;
  float _tLen = length(_wT);
  float _bLen = length(_wB);
  if (_tLen < 0.0001 || _bLen < 0.0001) return vec2(0.0);
  _wT /= _tLen;
  _wB /= _bLen;

  vec3 _tView = vec3(
    dot(wViewDir, _wT),
    dot(wViewDir, _wB),
    max(0.18, abs(dot(wViewDir, _wN)))
  );

  vec2 _maxShift = (_tView.xy / _tView.z) * (uPomScale * _fade);
  _maxShift = clamp(_maxShift, vec2(-0.08), vec2(0.08));

  float _numSteps = ${safeSteps}.0;
  float _layerDepth = 1.0 / _numSteps;
  vec2 _stepUv = _maxShift / _numSteps;

  vec2 _curUv = uv;
  float _curLayer = 0.0;
  float _curDepth = 1.0 - texture2D(uPomHeightMap, _curUv).g;

  for (int i = 0; i < ${safeSteps}; i++) {
    if (_curLayer >= _curDepth) break;
    _curUv -= _stepUv;
    _curDepth = 1.0 - texture2D(uPomHeightMap, _curUv).g;
    _curLayer += _layerDepth;
  }

  // 4-step binary refinement for crisp stone/crack depth silhouette
  vec2 _halfUv = _stepUv * 0.5;
  float _halfDepth = _layerDepth * 0.5;
  for (int j = 0; j < 4; j++) {
    _halfUv *= 0.5;
    _halfDepth *= 0.5;
    float _d = 1.0 - texture2D(uPomHeightMap, _curUv).g;
    if (_curLayer >= _d) {
      _curUv += _halfUv;
      _curLayer -= _halfDepth;
    } else {
      _curUv -= _halfUv;
      _curLayer += _halfDepth;
    }
  }

  return (_curUv - uv) * _fade;
}`
      )
      .replace(
        '#include <map_fragment>',
        `vec2 _pomOffset = vec2(0.0);
#ifdef USE_MAP
  _pomOffset = _computePomOffset(vMapUv, vPomWorldPos, normalize(cameraPosition - vPomWorldPos + vec3(0.0001)));
#endif
${mapExpanded}`
      )
      .replace('#include <roughnessmap_fragment>', roughExpanded)
      .replace('#include <normal_fragment_maps>', normExpanded);
  };

  mat.needsUpdate = true;
  return mat;
}

/**
 * Upgrade #3: Leaf Translucency / Subsurface Scattering via onBeforeCompile.
 * Adds warm backlit sun transmission through thin foliage canopies & falling leaves.
 */
export function applyLeafTranslucency(
  mat: THREE.MeshStandardMaterial,
  sunDirRef: THREE.Vector3 = sharedSunDir,
  tintHex = '#e09a44',
  strength = 0.58
): THREE.MeshStandardMaterial {
  const tint = new THREE.Color(tintHex);
  mat.customProgramCacheKey = () => `leaf-sss-v1-${tintHex}-${strength.toFixed(2)}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSssSunDir = { value: sunDirRef };
    shader.uniforms.uSssColor = { value: tint };
    shader.uniforms.uSssStrength = { value: strength };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vSssWorldPos;
varying vec3 vSssWorldNorm;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
{
  vec4 _sWp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    _sWp = instanceMatrix * _sWp;
  #endif
  _sWp = modelMatrix * _sWp;
  vSssWorldPos = _sWp.xyz;
  mat3 _sNormMat = mat3(modelMatrix);
  #ifdef USE_INSTANCING
    _sNormMat = _sNormMat * mat3(instanceMatrix);
  #endif
  vSssWorldNorm = normalize(_sNormMat * objectNormal + vec3(0.0001));
}`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uSssSunDir;
uniform vec3 uSssColor;
uniform float uSssStrength;
varying vec3 vSssWorldPos;
varying vec3 vSssWorldNorm;`
      )
      .replace(
        '#include <opaque_fragment>',
        `{
  vec3 _sV = normalize(cameraPosition - vSssWorldPos + vec3(0.0001));
  vec3 _sL = normalize(uSssSunDir + vec3(0.0001));
  // Forward-scattered backlit sunlight passing through thin foliage blades
  float _backLit = pow(max(0.0001, dot(_sV, -_sL)), 3.0);
  // Thin edge wrap lighting so leaves glow warmly from the side too
  float _wrap = clamp(dot(vSssWorldNorm, -_sL) * 0.5 + 0.5, 0.0, 1.0);
  float _sss = (_backLit * 0.85 + _wrap * 0.25) * uSssStrength;
  outgoingLight += diffuseColor.rgb * uSssColor * _sss;
}
#include <opaque_fragment>`
      );
  };

  mat.needsUpdate = true;
  return mat;
}
