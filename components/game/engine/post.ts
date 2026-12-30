import * as THREE from "three";
import type { Quality } from "./quality";
import { SHADOW, detail, type Uniforms } from "./shaders";

// Imaginea finală. Lumea se desenează într-o textură HDR, cu adâncimea ei; din adâncime ies umbra din colțuri (ambient
// occlusion) și razele de lumină prin aer (volumetric light), apoi strălucirea, expunerea, culoarea de film, vigneta,
// granulația și efectele de cameră (benzi de cinema, blitz, semnal pierdut).

const QUAD_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0., 1.);
}
`;
const DOWN = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tex;
uniform vec2 px;
uniform float threshold;
void main() {
  vec3 c = texture2D(tex, vUv).rgb * 4.;
  c += texture2D(tex, vUv + px * vec2(-1., -1.)).rgb + texture2D(tex, vUv + px * vec2(1., -1.)).rgb;
  c += texture2D(tex, vUv + px * vec2(-1., 1.)).rgb + texture2D(tex, vUv + px * vec2(1., 1.)).rgb;
  c /= 8.;
  if (threshold > 0.) {
    if (!(c.r + c.g + c.b >= 0.)) c = vec3(0.);
    c = min(c, vec3(14.));
    float l = max(c.r, max(c.g, c.b));
    c *= smoothstep(threshold * .75, threshold * 2.4, l);
  }
  gl_FragColor = vec4(c, 1.);
}
`;
const UP = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tex, base;
uniform vec2 px;
uniform float spread;
void main() {
  vec3 c = texture2D(tex, vUv + px * vec2(-1., 0.)).rgb + texture2D(tex, vUv + px * vec2(1., 0.)).rgb
         + texture2D(tex, vUv + px * vec2(0., -1.)).rgb + texture2D(tex, vUv + px * vec2(0., 1.)).rgb;
  c += (texture2D(tex, vUv + px * vec2(-.7, -.7)).rgb + texture2D(tex, vUv + px * vec2(.7, -.7)).rgb
      + texture2D(tex, vUv + px * vec2(-.7, .7)).rgb + texture2D(tex, vUv + px * vec2(.7, .7)).rgb) * 1.4;
  gl_FragColor = vec4(texture2D(base, vUv).rgb + c / 9.6 * spread, 1.);
}
`;

// Din adâncimea unui pixel, locul lui față de cameră
const DEPTH = /* glsl */ `
precision highp float;
precision highp sampler2DShadow;
varying vec2 vUv;
uniform sampler2D depth;
uniform vec4 lens; // 1/P00, 1/P11, P02, P12
uniform vec2 range; // aproape, departe
float metres(vec2 uv) {
  float z = texture(depth, uv).r;
  return range.x * range.y / (range.y - z * (range.y - range.x));
}
vec3 place(vec2 uv, float d) { return vec3((uv * 2. - 1. + lens.zw) * lens.xy * d, -d); }
float dither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
`;
const CORNERS = /* glsl */ `
${DEPTH}
uniform vec2 px;
uniform float scale; // pixeli pentru 1 m aflat la 1 m
void main() {
  float d = metres(vUv);
  if (d > 420.) { gl_FragColor = vec4(1., d, 0., 1.); return; }
  vec3 p = place(vUv, d);
  // normala, din vecinul cel mai apropiat pe fiecare direcție
  float dl = metres(vUv - vec2(px.x, 0.)), dr = metres(vUv + vec2(px.x, 0.)), db = metres(vUv - vec2(0., px.y)), dt = metres(vUv + vec2(0., px.y));
  vec3 ex = abs(dl - d) < abs(dr - d) ? p - place(vUv - vec2(px.x, 0.), dl) : place(vUv + vec2(px.x, 0.), dr) - p;
  vec3 ey = abs(db - d) < abs(dt - d) ? p - place(vUv - vec2(0., px.y), db) : place(vUv + vec2(0., px.y), dt) - p;
  vec3 n = normalize(cross(ex, ey));
  float reach = clamp(2.6 * scale / d, 3., 90.);
  float a = dither(gl_FragCoord.xy) * 6.2831853;
  float sum = 0.;
  for (int i = 0; i < 10; i++) {
    float k = (float(i) + .5) / 10.;
    float b = a + float(i) * 2.399963;
    vec2 uv = vUv + vec2(cos(b), sin(b)) * k * reach * px;
    vec3 v = place(uv, metres(uv)) - p;
    float vv = dot(v, v);
    sum += max(dot(v, n) - .02 - d * .0016, 0.) / (vv + .12) * smoothstep(9., 2., vv);
  }
  float ao = pow(clamp(1. - sum * .34, 0., 1.), 1.5);
  gl_FragColor = vec4(mix(ao, 1., smoothstep(220., 420., d)), d, 0., 1.);
}
`;
const AIR = /* glsl */ `
${DEPTH}
${SHADOW}
uniform shadowMap uShadow;
uniform sampler2D uNoise, uLight, uEnv;
uniform mat4 uShadowM, view;
uniform vec3 uSunDir, uSunCol, eye;
uniform float uShadowOn, uNight, uTime, thick;
void main() {
  float d = metres(vUv);
  vec3 q = place(vUv, 1.);
  float stretch = length(q);
  vec3 dir = mat3(view) * (q / stretch);
  float end = min(d * stretch, 340.);
  float jitter = dither(gl_FragCoord.xy + 17.);
  float mu = dot(dir, uSunDir);
  float g = .76;
  float phase = (1. - g * g) / pow(1. + g * g - 2. * g * mu, 1.5) * .055 + .024;
  vec3 sum = vec3(0.), lamps = vec3(0.);
  float walked = 0.;
  for (int i = 0; i < STEPS; i++) {
    // pașii sunt deși aproape și rari departe
    float k = (float(i) + jitter) / float(STEPS);
    float t = end * k * k;
    float dt = end * (2. * k) / float(STEPS);
    vec3 p = eye + dir * t;
    vec3 s = (uShadowM * vec4(p, 1.)).xyz;
    vec3 e = abs(s - .5);
    float open = max(e.x, max(e.y, e.z)) < .5 ? tap(uShadow, s) : 1.;
    float mist = exp(-max(p.y + 3., 0.) * .032) * (.55 + .9 * texture(uNoise, p.xz * .0045 + vec2(uTime * .0011, p.y * .004)).b);
    sum += open * mist * dt;
    if (uNight > .02) {
      vec4 l = texture(uLight, p.xz / 640. + .5);
      lamps += l.rgb * l.rgb * exp(-max(p.y - l.a * 100., 0.) * .2) * dt * exp(-t * .006);
    }
    walked += dt;
  }
  vec3 c = uSunCol * uShadowOn * sum * phase * .0036 + lamps * uNight * .0075;
  gl_FragColor = vec4(c * thick, d);
}
`;
// Netezire care nu trece peste margini: vecinii aflați mult mai aproape sau mai departe nu se amestecă
const SMOOTH = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tex;
uniform vec2 px;
uniform float packed; // 1 = umbra din colțuri (r = umbra, g = adâncimea), 0 = razele (rgb, a = adâncimea)
void main() {
  vec4 c = texture2D(tex, vUv);
  float d = packed > .5 ? c.g : c.a, w = 1.;
  vec4 sum = c;
  for (int i = 0; i < 4; i++) {
    float o = i < 2 ? 1.4 : 3.3;
    vec4 q = texture2D(tex, vUv + px * (i % 2 == 0 ? o : -o));
    float k = (i < 2 ? .8 : .45) * exp(-abs((packed > .5 ? q.g : q.a) - d) / (d * .03 + .25));
    sum += q * k;
    w += k;
  }
  gl_FragColor = sum / w;
}
`;
const FINAL = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tex, bloom, corners, air;
uniform float exposure, bloomK, vignette, grain, seed, bars, flash, glitch, warp, fade, aspect, night;
uniform vec2 airPx;
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// Curba de film ACES, varianta lui Stephen Hill
vec3 aces(vec3 c) {
  c = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * c;
  c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081);
  return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0., 1.);
}
void main() {
  vec2 uv = vUv, q = vUv - .5;
  if (glitch > .001) {
    float row = floor(uv.y * 90.);
    float k = step(.82 - glitch * .3, h(vec2(row, floor(seed * 40.))));
    uv.x += (h(vec2(row, seed)) - .5) * .09 * glitch * k;
  }
  vec4 main = texture2D(tex, uv);
  vec3 c = main.rgb;
  float ca = warp * .0065 + glitch * .012 + .0012;
  vec2 o = q * dot(q, q) * ca * 6. + vec2(glitch * .006, 0.);
  c.r = texture2D(tex, uv + o).r;
  c.b = texture2D(tex, uv - o).b;
  // umbra din colțuri întunecă doar lumina care vine din jur, nu și soarele
  c *= 1. - clamp(main.a, 0., 1.) * (1. - texture2D(corners, uv).r);
  c += texture2D(air, uv).rgb;
  // în jurul luminilor puternice filmul prinde o margine caldă
  c += texture2D(bloom, uv).rgb * bloomK * vec3(1.1, .97, .88);
  c *= exposure;
  float r = length(q * vec2(mix(1., aspect, .35), 1.));
  c *= mix(1., smoothstep(1.02, .28, r), vignette);
  c = aces(c * 1.05);
  c = pow(c, vec3(1. / 2.2));
  // Culoarea de film: contrast în mijloc, umbre spre cerneală verzuie-albastră, lumini spre chihlimbar
  float l = dot(c, vec3(.299, .587, .114));
  c = mix(c, c * c * (3. - 2. * c), .26);
  float sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  c = mix(vec3(l), c, 1. + .24 * smoothstep(.0, .35, l) * (1. - smoothstep(.25, .75, sat)) - .1 * smoothstep(.6, 1., sat)); // culorile stinse prind viață, cele aprinse nu mai cresc
  float dark = 1. - smoothstep(0., .5, l), light = smoothstep(.42, 1., l);
  c += mix(vec3(-.016, .006, .022), vec3(-.002, -.006, .026), night) * dark;
  c *= mix(vec3(1.), vec3(1.035, 1.004, .93), light * (1. - night * .5));
  c = c * .985 + .008;
  c += (h(gl_FragCoord.xy + seed * 731.) - .5) * grain * (1.1 - l * .7);
  if (glitch > .001) c = mix(c, vec3(h(gl_FragCoord.xy * .7 + seed * 91.)), glitch * .34 * step(.5, h(vec2(floor(vUv.y * 46.), floor(seed * 24.)))));
  c = mix(c, vec3(.98, .96, .92), flash);
  float b = smoothstep(bars, bars - .0015, min(vUv.y, 1. - vUv.y)) * step(.0005, bars);
  c = mix(c, vec3(.039, .039, .043), max(b, fade));
  gl_FragColor = vec4(c, 1.);
}
`;

export class Post {
  readonly look = { exposure: 1, bloom: 0.5, vignette: 0.34, grain: 0.03, bars: 0, flash: 0, glitch: 0, warp: 0, fade: 0, air: 1 };
  bloomOn = true;
  cornersOn = true;
  airOn = true;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad: THREE.Mesh;
  private down: THREE.ShaderMaterial;
  private up: THREE.ShaderMaterial;
  private corners: THREE.ShaderMaterial;
  private air: THREE.ShaderMaterial;
  private smooth: THREE.ShaderMaterial;
  private final: THREE.ShaderMaterial;
  private main: THREE.WebGLRenderTarget;
  private half: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private quarter: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private chain: THREE.WebGLRenderTarget[] = [];
  private ups: THREE.WebGLRenderTarget[] = [];
  private black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  private white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);

  constructor(private renderer: THREE.WebGLRenderer, u: Uniforms, private quality: Quality, samples = quality.samples) {
    const mat = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, defines: Record<string, string | number> = {}) =>
      new THREE.ShaderMaterial({ vertexShader: QUAD_VERTEX, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false });
    const t = () => ({ value: null });
    const v2 = () => ({ value: new THREE.Vector2() });
    const view = { depth: t(), lens: { value: new THREE.Vector4() }, range: v2() };
    this.down = mat(DOWN, { tex: t(), px: v2(), threshold: { value: 0 } });
    this.up = mat(UP, { tex: t(), base: t(), px: v2(), spread: { value: 1 } });
    this.corners = mat(CORNERS, { ...view, px: v2(), scale: { value: 1 } });
    this.air = mat(AIR, {
      ...view, eye: { value: new THREE.Vector3() }, view: { value: new THREE.Matrix4() }, thick: { value: 1 },
      uShadow: u.uShadow, uShadowM: u.uShadowM, uSunDir: u.uSunDir, uSunCol: u.uSunCol, uShadowOn: u.uShadowOn, uNight: u.uNight, uTime: u.uTime, uNoise: u.uNoise, uLight: u.uLight,
    }, { ...detail(), STEPS: quality.shafts });
    this.smooth = mat(SMOOTH, { tex: t(), px: v2(), packed: { value: 0 } });
    this.final = mat(FINAL, {
      tex: t(), bloom: t(), corners: t(), air: t(), airPx: v2(), exposure: { value: 1 }, bloomK: { value: 0 }, vignette: { value: 0 }, grain: { value: 0 }, seed: { value: 0 },
      bars: { value: 0 }, flash: { value: 0 }, glitch: { value: 0 }, warp: { value: 0 }, fade: { value: 0 }, aspect: { value: 1 }, night: u.uNight,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.final);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.black.needsUpdate = this.white.needsUpdate = true;
    this.main = this.target(4, 4, samples, true);
    this.half = [this.target(2, 2), this.target(2, 2)];
    this.quarter = [this.target(2, 2), this.target(2, 2)];
  }
  private target(w: number, h: number, samples = 0, depth = false) {
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, samples, depthBuffer: depth, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false });
    if (depth) {
      rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
      rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.NearestFilter;
    }
    return rt;
  }
  setSize(w: number, h: number) {
    if (this.main.width === w && this.main.height === h) return;
    this.main.setSize(w, h);
    for (const rt of this.half) rt.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1));
    const k = this.quality.mobile ? 4 : 3;
    for (const rt of this.quarter) rt.setSize(Math.max(2, Math.round(w / k)), Math.max(2, Math.round(h / k)));
    for (const rt of [...this.chain, ...this.ups]) rt.dispose();
    this.chain = [];
    this.ups = [];
    let a = Math.max(2, w >> 1);
    let b = Math.max(2, h >> 1);
    for (let i = 0; i < 5 && Math.min(a, b) >= 6; i++) {
      this.chain.push(this.target(a, b));
      if (i) this.ups.push(this.target(this.chain[i - 1].width, this.chain[i - 1].height));
      a = Math.max(2, a >> 1);
      b = Math.max(2, b >> 1);
    }
  }
  private pass(material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.camera);
  }
  private soften([a, b]: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget], packed: number) {
    const u = this.smooth.uniforms;
    u.packed.value = packed;
    u.tex.value = a.texture;
    u.px.value.set(1 / a.width, 0);
    this.pass(this.smooth, b);
    u.tex.value = b.texture;
    u.px.value.set(0, 1 / a.height);
    this.pass(this.smooth, a);
    return a.texture;
  }
  // `mark` anunță începutul fiecărei treceri, pentru cronometrul din bancul de probă
  mark: (name: string) => void = () => {};
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, time: number, output: THREE.WebGLRenderTarget | null = null, clean = false) {
    const { renderer, chain, ups, look } = this;
    this.mark("lumea");
    renderer.setRenderTarget(this.main);
    renderer.clear();
    renderer.render(scene, camera);

    const p = camera.projectionMatrix.elements;
    for (const m of [this.corners, this.air]) {
      m.uniforms.depth.value = this.main.depthTexture;
      m.uniforms.lens.value.set(1 / p[0], 1 / p[5], p[8], p[9]);
      m.uniforms.range.value.set(camera.near, camera.far);
    }
    let corners: THREE.Texture = this.white;
    if (this.cornersOn) {
      this.mark("colțuri");
      const [a] = this.half;
      this.corners.uniforms.px.value.set(1 / a.width, 1 / a.height);
      this.corners.uniforms.scale.value = (p[5] * a.height) / 2;
      this.pass(this.corners, a);
      corners = this.soften(this.half, 1);
    }
    let air: THREE.Texture = this.black;
    if (this.airOn && look.air > 0.01) {
      this.mark("aer");
      const v = this.air.uniforms;
      v.eye.value.setFromMatrixPosition(camera.matrixWorld);
      v.view.value.copy(camera.matrixWorld);
      v.thick.value = look.air;
      this.pass(this.air, this.quarter[0]);
      air = this.soften(this.quarter, 0);
    }
    let bloom: THREE.Texture = this.black;
    if (this.bloomOn && chain.length > 1) {
      this.mark("strălucire");
      let source: THREE.Texture = this.main.texture;
      let sw = this.main.width;
      let sh = this.main.height;
      chain.forEach((rt, i) => {
        this.down.uniforms.tex.value = source;
        this.down.uniforms.px.value.set(1 / sw, 1 / sh);
        this.down.uniforms.threshold.value = i ? 0 : 2 / look.exposure;
        this.pass(this.down, rt);
        source = rt.texture;
        sw = rt.width;
        sh = rt.height;
      });
      for (let i = chain.length - 1; i > 0; i--) {
        const from = i === chain.length - 1 ? chain[i] : ups[i];
        this.up.uniforms.tex.value = from.texture;
        this.up.uniforms.base.value = chain[i - 1].texture;
        this.up.uniforms.px.value.set(1 / from.width, 1 / from.height);
        this.up.uniforms.spread.value = 0.92;
        this.pass(this.up, ups[i - 1]);
      }
      bloom = ups[0].texture;
    }
    this.mark("final");
    const u = this.final.uniforms;
    u.tex.value = this.main.texture;
    u.bloom.value = bloom;
    u.corners.value = corners;
    u.air.value = air;
    u.exposure.value = look.exposure;
    u.bloomK.value = look.bloom;
    u.vignette.value = look.vignette;
    u.grain.value = look.grain;
    u.seed.value = (time * 7.13) % 1;
    u.bars.value = clean ? 0 : look.bars;
    u.flash.value = clean ? 0 : look.flash;
    u.glitch.value = clean ? 0 : look.glitch;
    u.warp.value = clean ? 0 : look.warp;
    u.fade.value = clean ? 0 : look.fade;
    u.aspect.value = this.main.width / this.main.height;
    this.pass(this.final, output);
    renderer.setRenderTarget(null);
    this.mark("");
  }
  dispose() {
    this.main.depthTexture?.dispose();
    for (const rt of [this.main, ...this.half, ...this.quarter, ...this.chain, ...this.ups]) rt.dispose();
    for (const m of [this.down, this.up, this.corners, this.air, this.smooth, this.final]) m.dispose();
    this.quad.geometry.dispose();
    this.black.dispose();
    this.white.dispose();
  }
}
