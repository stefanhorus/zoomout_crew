import type { Metadata } from "next";
import { GameScreen } from "@/components/game/GameScreen";

const title = "One battery. One golden hour. | Zoomout_crew";
const description = "A drone game by Zoomout_crew. Fly over the city at sunset, keep each scene in the frame while it records and bring back eight shots before the battery runs out.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "https://zoomoutcrew.com/game" },
  openGraph: { type: "website", siteName: "Zoomout_crew", url: "https://zoomoutcrew.com/game", title, description },
  twitter: { card: "summary_large_image", title, description },
};

export default function GamePage() {
  return <GameScreen />;
}
