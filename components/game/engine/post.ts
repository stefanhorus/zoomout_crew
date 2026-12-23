import * as THREE from "three";

// Imaginea finală: lumea se desenează într-o textură HDR, apoi strălucirea (bloom), expunerea, culoarea de film, vigneta,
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
const FINAL = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tex, bloom;
uniform float exposure, bloomK, vignette, grain, seed, bars, flash, glitch, warp, fade, aspect;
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
  vec3 c;
  float ca = warp * .012 + glitch * .012;
  if (ca > .0004) {
    vec2 o = q * dot(q, q) * ca * 6. + vec2(glitch * .006, 0.);
    c = vec3(texture2D(tex, uv + o).r, texture2D(tex, uv).g, texture2D(tex, uv - o).b);
  } else c = texture2D(tex, uv).rgb;
  c += texture2D(bloom, uv).rgb * bloomK;
  c *= exposure;
  float r = length(q * vec2(mix(1., aspect, .35), 1.));
  c *= mix(1., smoothstep(1.02, .28, r), vignette);
  c = aces(c * 1.05);
  c = pow(c, vec3(1. / 2.2));
  // Culoare de film: umbrele trag spre cerneală albăstruie, luminile spre hârtie caldă
  float l = dot(c, vec3(.299, .587, .114));
  c = mix(vec3(l), c, 1.07);
  c += vec3(-.010, .001, .018) * (1. - smoothstep(0., .45, l));
  c *= mix(vec3(1.), vec3(1.02, 1., .965), smoothstep(.5, 1., l));
  c += (h(gl_FragCoord.xy + seed * 731.) - .5) * grain * (1.1 - l * .7);
  if (glitch > .001) c = mix(c, vec3(h(gl_FragCoord.xy * .7 + seed * 91.)), glitch * .34 * step(.5, h(vec2(floor(vUv.y * 46.), floor(seed * 24.)))));
  c = mix(c, vec3(.98, .96, .92), flash);
  float b = smoothstep(bars, bars - .0015, min(vUv.y, 1. - vUv.y)) * step(.0005, bars);
  c = mix(c, vec3(.039, .039, .043), max(b, fade));
  gl_FragColor = vec4(c, 1.);
}
`;

export class Post {
  readonly look = { exposure: 1, bloom: 0.55, vignette: 0.34, grain: 0.028, bars: 0, flash: 0, glitch: 0, warp: 0, fade: 0 };
  bloomOn = true;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad: THREE.Mesh;
  private down: THREE.ShaderMaterial;
  private up: THREE.ShaderMaterial;
  private final: THREE.ShaderMaterial;
  private main: THREE.WebGLRenderTarget;
  private chain: THREE.WebGLRenderTarget[] = [];
  private ups: THREE.WebGLRenderTarget[] = [];
  private black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);

  constructor(private renderer: THREE.WebGLRenderer, samples: number) {
    const mat = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
      new THREE.ShaderMaterial({ vertexShader: QUAD_VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
    const t = () => ({ value: null });
    this.down = mat(DOWN, { tex: t(), px: { value: new THREE.Vector2() }, threshold: { value: 0 } });
    this.up = mat(UP, { tex: t(), base: t(), px: { value: new THREE.Vector2() }, spread: { value: 1 } });
    this.final = mat(FINAL, {
      tex: t(), bloom: t(), exposure: { value: 1 }, bloomK: { value: 0 }, vignette: { value: 0 }, grain: { value: 0 }, seed: { value: 0 },
      bars: { value: 0 }, flash: { value: 0 }, glitch: { value: 0 }, warp: { value: 0 }, fade: { value: 0 }, aspect: { value: 1 },
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.final);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.black.needsUpdate = true;
    this.main = this.target(4, 4, samples, true);
  }
  private target(w: number, h: number, samples = 0, depth = false) {
    return new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, samples, depthBuffer: depth, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false });
  }
  setSize(w: number, h: number) {
    if (this.main.width === w && this.main.height === h) return;
    this.main.setSize(w, h);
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
  render(scene: THREE.Scene, camera: THREE.Camera, time: number, output: THREE.WebGLRenderTarget | null = null, clean = false) {
    const { renderer, chain, ups, look } = this;
    renderer.setRenderTarget(this.main);
    renderer.clear();
    renderer.render(scene, camera);
    let bloom: THREE.Texture = this.black;
    if (this.bloomOn && chain.length > 1) {
      let source: THREE.Texture = this.main.texture;
      let sw = this.main.width;
      let sh = this.main.height;
      chain.forEach((rt, i) => {
        this.down.uniforms.tex.value = source;
        this.down.uniforms.px.value.set(1 / sw, 1 / sh);
        this.down.uniforms.threshold.value = i ? 0 : 1.5 / look.exposure;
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
    const u = this.final.uniforms;
    u.tex.value = this.main.texture;
    u.bloom.value = bloom;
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
  }
  dispose() {
    for (const rt of [this.main, ...this.chain, ...this.ups]) rt.dispose();
    for (const m of [this.down, this.up, this.final]) m.dispose();
    this.quad.geometry.dispose();
    this.black.dispose();
  }
}
