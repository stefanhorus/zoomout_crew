import { getProjectBySlug, isYouTube, muxThumb, projectCover } from "@/lib/projects";
import { shotInfo, type ShotId } from "./engine/shots";

// Cadrul din filmarea adevărată după care a fost făcută fiecare scenă: al câtelea clip al proiectului, secunda și cât de
// jos în cadru e subiectul (în procente; clipurile verticale se văd aici tăiate pe lat). Unde nu e trecut nimic, rămâne
// coperta proiectului, care e chiar scena respectivă.
const MOMENTS: Partial<Record<ShotId, [video: number, second: number, y: number]>> = {
  dinner: [1, 10.1, 78],
  opening: [0, 4.9, 42],
  block: [0, 26.1, 48],
  bike: [0, 17, 50],
  bus: [0, 0.9, 50],
  track: [2, 14.4, 50],
  skates: [1, 19.6, 50],
  train: [1, 5.9, 50],
  arrival: [1, 4.3, 52],
  ministry: [1, 47.9, 46],
  bridge: [0, 36.8, 58],
  canyon: [0, 20.8, 52],
  route: [2, 5.4, 88],
  boat: [0, 24.5, 62],
  jetski: [1, 20.6, 40],
  road: [2, 16.4, 60],
  pool: [1, 18, 10],
  vegas: [3, 10.8, 50],
};

export function realFrame(id: ShotId): { src: string; y: number } | null {
  const project = getProjectBySlug(shotInfo(id).slug);
  if (!project) return null;
  const moment = MOMENTS[id];
  const video = moment && project.videos?.[moment[0]];
  if (video && !isYouTube(video)) return { src: muxThumb(video.playbackId, { time: moment[1], width: 480 }), y: moment[2] };
  const src = projectCover(project, 480);
  return src ? { src, y: 38 } : null;
}
