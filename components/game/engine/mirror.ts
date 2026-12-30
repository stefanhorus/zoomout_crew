import * as THREE from "three";
import { WATER_Y } from "./layout";
import type { Uniforms } from "./shaders";

// Apa ca oglindă: lumea se desenează încă o dată, văzută de sub nivelul apei, iar apa citește imaginea asta clătinată de
// valuri (WATER_FRAGMENT). Intră doar ce stă pe stratul MIRROR; cerul vine din harta lui, `uEnv`.

export const MIRROR = 2;

export class Mirror {
  private camera = new THREE.PerspectiveCamera();
  private target: THREE.WebGLRenderTarget;
  private plane = new THREE.Plane();
  private clip = new THREE.Vector4();
  private q = new THREE.Vector4();
  private eye = new THREE.Vector3();
  private look = new THREE.Vector3();
  private turn = new THREE.Matrix4();
  private color = new THREE.Color();

  constructor(private u: Uniforms) {
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    this.camera.layers.set(MIRROR);
  }
  setSize(w: number, h: number) {
    this.target.setSize(Math.max(2, Math.round(w)), Math.max(2, Math.round(h)));
  }
  off() {
    this.u.uMirrorOn.value = 0;
  }
  // `strength` 0..1: cât de mult se vede, ca să poată apărea și dispărea lin
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, strength = 1) {
    const { u, camera: c, eye, look, turn } = this;
    const flip = (v: THREE.Vector3) => v.setY(2 * WATER_Y - v.y);
    eye.setFromMatrixPosition(camera.matrixWorld);
    if (eye.y < WATER_Y + 0.2) return this.off();
    turn.extractRotation(camera.matrixWorld);
    look.set(0, 0, -1).applyMatrix4(turn).add(eye);
    c.position.copy(flip(eye));
    c.up.set(0, 1, 0).applyMatrix4(turn);
    c.up.y *= -1;
    c.lookAt(flip(look));
    c.far = camera.far;
    c.updateMatrixWorld();
    c.projectionMatrix.copy(camera.projectionMatrix);
    c.projectionMatrix.elements[8] *= -1; // la rezultate imaginea e împinsă într-o parte; în oglindă, în cealaltă
    c.projectionMatrix.elements[12] *= -1;
    u.uMirrorM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // planul apropiat devine chiar suprafața apei, ca fundul să nu intre în oglindă
    this.plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, WATER_Y + 0.02, 0)).applyMatrix4(c.matrixWorldInverse);
    const clip = this.clip.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant);
    const p = c.projectionMatrix;
    const q = this.q.set((Math.sign(clip.x) + p.elements[8]) / p.elements[0], (Math.sign(clip.y) + p.elements[9]) / p.elements[5], -1, (1 + p.elements[10]) / p.elements[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    p.elements[2] = clip.x;
    p.elements[6] = clip.y;
    p.elements[10] = clip.z + 1;
    p.elements[14] = clip.w;
    c.projectionMatrixInverse.copy(p).invert();

    renderer.getClearColor(this.color);
    const alpha = renderer.getClearAlpha();
    const last = u.uMirror.value;
    u.uMirror.value = null; // nu poate fi citită cât se desenează în ea
    u.uLite.value = 1;
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, c);
    renderer.setRenderTarget(null);
    renderer.setClearColor(this.color, alpha);
    u.uLite.value = 0;
    u.uMirror.value = last ?? this.target.texture;
    u.uMirrorOn.value = strength;
  }
  dispose() {
    this.target.dispose();
  }
}
