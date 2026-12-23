import type { RunResult } from "./engine/game";
import type { ShotId } from "./engine/shots";
import { withBasePath } from "@/lib/base-path";

// Imaginea de trimis prietenilor sau de pus în story: planșa cu cadrele prinse și scorul, 1080x1920

const W = 1080;
const H = 1920;

const load = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });

export async function shareShots(result: RunResult, name: (id: ShotId) => string, place: string): Promise<"shared" | "saved" | "failed"> {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "failed";
  const css = getComputedStyle(document.body);
  const display = css.getPropertyValue("--font-display-face") || "sans-serif";
  const font = (weight: number, size: number, family = display, style = "") => `${style} ${weight} ${size}px ${family}`;
  const text = (value: string, x: number, y: number, f: string, color = "#f2eee6", align: CanvasTextAlign = "left", spacing = 0) => {
    ctx.font = f;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.letterSpacing = `${spacing}px`;
    ctx.fillText(value, x, y);
  };

  ctx.fillStyle = "#0a0a0b";
  ctx.fillRect(0, 0, W, H);
  // inelele obiectivului, abia vizibile
  for (let i = 0; i < 14; i++) {
    ctx.strokeStyle = `rgba(242,238,230,${0.03 + 0.05 * Math.min(1, i / 8)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(W - 70, 180, 36 * 1.27 ** i, 0, Math.PI * 2);
    ctx.stroke();
  }
  const glow = ctx.createRadialGradient(W - 70, 180, 0, W - 70, 180, 190);
  glow.addColorStop(0, "rgba(255,74,43,.5)");
  glow.addColorStop(1, "rgba(255,74,43,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(W - 270, 0, 270, 380);

  const pad = 72;
  const logo = await load(withBasePath("/assets/logo.png")).catch(() => null);
  if (logo) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(pad + 32, 104, 32, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(logo, pad, 72, 64, 64);
    ctx.restore();
  }
  text("Zoomout_crew", pad + 84, 116, font(600, 34), "#f2eee6", "left", -1);
  text("One battery.", pad, 300, font(600, 104), "#f2eee6", "left", -5);
  text("One golden hour.", pad, 402, font(500, 104, display, "italic"), "#f2eee6", "left", -5);

  text(result.score.toLocaleString("en-US"), pad, 560, font(600, 120), "#ff4a2b", "left", -6);
  const cuts = result.directed ? `, ${result.directed} director's cut${result.directed === 1 ? "" : "s"}` : "";
  text(`${place}: ${result.taken}/${result.total} shots${cuts}`, pad, 612, font(500, 32), "#c7c2b8");

  // planșa: două coloane, la mărimea care încape
  const shots = [...result.shots].sort((a, b) => Number(b.listed) - Number(a.listed)).slice(0, 8);
  const gap = 18;
  const cols = shots.length < 3 ? 1 : 2;
  const rows = Math.ceil(shots.length / cols);
  const top = 672;
  const bottom = H - 150;
  // cadrele umplu lățimea; dacă nu încap pe înălțime, se taie puțin sus și jos
  const w = (W - pad * 2 - gap * (cols - 1)) / cols;
  const h = Math.min(w / 1.5, (bottom - top - gap * (rows - 1)) / rows);
  const images = await Promise.all(shots.map((s) => load(s.still).catch(() => null)));
  images.forEach((image, i) => {
    const x = pad + (i % cols) * (w + gap);
    const y = top + Math.floor(i / cols) * (h + gap);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 14);
    ctx.clip();
    if (image) {
      const sh = (image.width * h) / w;
      ctx.drawImage(image, 0, (image.height - sh) / 2, image.width, sh, x, y, w, h);
    }
    const shade = ctx.createLinearGradient(0, y + h - 90, 0, y + h);
    shade.addColorStop(0, "rgba(10,10,11,0)");
    shade.addColorStop(1, "rgba(10,10,11,.8)");
    ctx.fillStyle = shade;
    ctx.fillRect(x, y + h - 90, w, 90);
    ctx.restore();
    text(name(shots[i].id), x + 20, y + h - 20, font(600, 26));
    text(String(shots[i].points), x + w - 20, y + h - 20, font(600, 26), shots[i].directed ? "#ffb469" : "#c7c2b8", "right");
  });
  text("zoomoutcrew.com/game", pad, H - 72, font(600, 38), "#f2eee6", "left", -1);
  text("Beat it?", W - pad, H - 72, font(500, 38, display, "italic"), "#ff4a2b", "right");

  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.92));
  if (!blob) return "failed";
  const file = new File([blob], "zoomout-golden-hour.jpg", { type: "image/jpeg" });
  if (navigator.canShare?.({ files: [file] }) && window.matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share({ files: [file], title: "One battery. One golden hour.", url: "https://zoomoutcrew.com/game" });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "shared"; // a închis fereastra de trimitere
    }
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = file.name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  return "saved";
}
