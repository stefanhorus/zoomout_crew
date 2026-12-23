import type { Metadata, Viewport } from "next";
import { GameScreen } from "@/components/game/GameScreen";
import { withBasePath } from "@/lib/base-path";

const title = "One battery. One golden hour. | Zoomout_crew";
const description = "A drone game by Zoomout_crew. Fly over Cluj, London and the American West at sunset, and film scenes from our real projects before the battery runs out. Works on phones too.";

// Imaginea de la pornirea aplicației, la mărimea exactă a fiecărui iPhone (fără ea, iOS arată un ecran alb)
const START = [
  [402, 874, 3], [440, 956, 3], [420, 912, 3], [393, 852, 3], [430, 932, 3], [390, 844, 3], [428, 926, 3], [375, 812, 3], [414, 896, 3], [414, 896, 2], [375, 667, 2],
].map(([w, h, ratio]) => ({
  url: withBasePath(`/assets/v2/game/start/${w}x${h}@${ratio}.jpg`),
  media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)`,
}));

// Se poate pune pe ecranul principal al telefonului ca o aplicație: manifestul și pictogramele sunt doar pe pagina asta,
// restul site-ului rămâne un site obișnuit.
export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "https://zoomoutcrew.com/game" },
  openGraph: { type: "website", siteName: "Zoomout_crew", url: "https://zoomoutcrew.com/game", title, description },
  twitter: { card: "summary_large_image", title, description },
  manifest: withBasePath("/game.webmanifest"),
  appleWebApp: { capable: true, title: "Golden Hour", statusBarStyle: "black-translucent", startupImage: START },
  other: { "apple-mobile-web-app-capable": "yes" },
  icons: { icon: withBasePath("/favicon.ico"), apple: withBasePath("/assets/v2/game/icon-180.png") },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // imaginea ajunge până sub decupajul ecranului; vizorul își lasă singur loc
  themeColor: "#0a0a0b",
};

export default function GamePage() {
  return <GameScreen />;
}
