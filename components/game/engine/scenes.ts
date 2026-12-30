import * as THREE from "three";
import type { City } from "./city";
import { place, type PlaceId } from "./layout";
import { club, garden, rooftop, ski, testDrive, truck, waterfall } from "./scenes-cluj";
import { arrival, bus, ministry, ride, skates, track, train } from "./scenes-london";
import { block, chair, dinner, ducks, fire, hoodie, interview, opening, redroom, terrace } from "./scenes-town";
import { boat, canyon, crossing, cruise, jetski, pool, route, vegas } from "./scenes-west";
import type { Uniforms } from "./shaders";
import { Stage } from "./stage";

// Ce scene se construiesc în fiecare loc

const SETS: Record<PlaceId, Array<(stage: Stage) => void>> = {
  cluj: [rooftop, waterfall, ski, club, truck, testDrive, garden, ducks, interview, hoodie, terrace, dinner, opening, block, fire, redroom, chair],
  london: [ride, bus, track, skates, train, arrival, ministry],
  west: [crossing, canyon, route, boat, jetski, cruise, pool, vegas],
};

export function buildScenes(city: City, u: Uniforms, lit: THREE.ShaderMaterial, drops: number) {
  const stage = new Stage(city, u, lit, drops);
  for (const build of SETS[place]) {
    stage.open(null);
    build(stage);
  }
  stage.finish();
  return stage;
}
