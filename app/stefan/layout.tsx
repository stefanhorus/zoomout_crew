import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Stefan-Horus Corcan - Founder of Zoomout_crew",
  description:
    "Automation engineer, videographer and founder of Zoomout_crew in Cluj-Napoca. Experience, skills, education and CV.",
  alternates: { canonical: "https://zoomoutcrew.com/stefan" },
  openGraph: {
    title: "Stefan-Horus Corcan | Zoomout_crew",
    description: "Automation engineer, videographer and founder of Zoomout_crew in Cluj-Napoca.",
    url: "https://zoomoutcrew.com/stefan",
  },
};

export default function FounderLayout({ children }: { children: React.ReactNode }) {
  return children;
}
