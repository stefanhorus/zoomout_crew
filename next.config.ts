import type { NextConfig } from "next";
import { withNextVideo } from 'next-video/process';

// Din 2026-11-10 noul design e site-ul principal, la zoomoutcrew.com. Site-ul vechi a rămas la zoomoutcrew.com/2:
// îl servește proiectul Vercel „zoomout-crew-v2” (ramura v2, cu basePath /2), iar rewrites de mai jos îl aduc sub domeniu.
// Un prefix aici ar muta iar noul design sub el (și ar opri indexarea în Google, vezi app/layout.tsx).
const BASE_PATH = "";
const OLD_SITE = "https://zoomout-crew-v2.vercel.app";

const nextConfig: NextConfig = {
  basePath: BASE_PATH || undefined,
  env: { NEXT_PUBLIC_BASE_PATH: BASE_PATH },

  async redirects() {
    // Sub un prefix, rădăcina domeniului duce la el
    if (BASE_PATH) return [{ source: "/", destination: BASE_PATH, basePath: false, permanent: false }];
    // Linkurile proiectelor trimise cât timp noul design stătea la /2 (ex. zoomoutcrew.com/2/portfolio/lepas)
    return [{ source: "/2/portfolio/:slug", destination: "/portfolio/:slug", permanent: true }];
  },

  // zoomoutcrew.com/2 = site-ul vechi. beforeFiles: pe Vercel, cererile prin care paginile se preîncarcă (antetul RSC)
  // ajung la el neschimbate; altfel Vercel le modifică adresa, iar site-ul de la /2 răspunde cu 404.
  async rewrites() {
    if (BASE_PATH) return [];
    return {
      beforeFiles: [
        { source: "/2", destination: `${OLD_SITE}/2` },
        { source: "/2/:path*", destination: `${OLD_SITE}/2/:path*` },
      ],
      // Pagini de pitch pentru clienți: fișiere statice în public/<slug>/ (cu <base href="/<slug>/"> în index.html),
      // servite la zoomoutcrew.com/<slug>. Sursa lor e în /Volumes/Extreme SSD/outreach/pitch/.
      afterFiles: [
        { source: "/miami-music-week", destination: "/miami-music-week/index.html" },
        { source: "/dranabucur", destination: "/dranabucur/index.html" },
        { source: "/18", destination: "/18/index.html" },
        { source: "/suncebeat2027", destination: "/suncebeat2027/index.html" },
        { source: "/disconnect", destination: "/disconnect/index.html" },
        { source: "/lepetit", destination: "/lepetit/index.html" },
        { source: "/snowfest", destination: "/snowfest/index.html" },
        { source: "/hive2027", destination: "/hive2027/index.html" },
        { source: "/obeach2027", destination: "/obeach2027/index.html" },
        { source: "/meibiza2027", destination: "/meibiza2027/index.html" },
        { source: "/sunandbass2027", destination: "/sunandbass2027/index.html" },
        { source: "/boardmasters2027", destination: "/boardmasters2027/index.html" },
        { source: "/festivalrepublic2027", destination: "/festivalrepublic2027/index.html" },
        { source: "/afronation2027", destination: "/afronation2027/index.html" },
        { source: "/ontheblock", destination: "/ontheblock/index.html" },
        { source: "/heartsociety", destination: "/heartsociety/index.html" },
        { source: "/iammorbid", destination: "/iammorbid/index.html" },
        { source: "/cafedelmarphuket", destination: "/cafedelmarphuket/index.html" },
        { source: "/blackframe", destination: "/blackframe/index.html" },
        { source: "/dornatechno", destination: "/dornatechno/index.html" },
        { source: "/quitelucky", destination: "/quitelucky/index.html" },
        { source: "/keepcomin", destination: "/keepcomin/index.html" },
        { source: "/matter", destination: "/matter/index.html" },
        { source: "/flyingcircus", destination: "/flyingcircus/index.html" },
        { source: "/borgore", destination: "/borgore/index.html" },
        { source: "/festival", destination: "/festival/index.html" },
        { source: "/dj", destination: "/dj/index.html" },
        { source: "/experimentalbeach", destination: "/experimentalbeach/index.html" },
        { source: "/rampage", destination: "/rampage/index.html" },
        { source: "/corporate", destination: "/corporate/index.html" },
        { source: "/conferinte", destination: "/conferinte/index.html" },
        { source: "/locatii", destination: "/locatii/index.html" },
        { source: "/galant", destination: "/galant/index.html" },
        { source: "/daydreaming", destination: "/daydreaming/index.html" },
        { source: "/reddot", destination: "/reddot/index.html" },
        { source: "/offlinesociety", destination: "/offlinesociety/index.html" },
        { source: "/teoriaperfekta", destination: "/teoriaperfekta/index.html" },
        { source: "/cloud8", destination: "/cloud8/index.html" },
        { source: "/discotecaculturala", destination: "/discotecaculturala/index.html" },
        { source: "/mmnw", destination: "/mmnw/index.html" },
        { source: "/mamacita", destination: "/mamacita/index.html" },
        { source: "/telega", destination: "/telega/index.html" },
        { source: "/clujrave", destination: "/clujrave/index.html" },
        { source: "/dreamscape", destination: "/dreamscape/index.html" },
        { source: "/heartcore", destination: "/heartcore/index.html" },
        { source: "/level0", destination: "/level0/index.html" },
        { source: "/atemporal", destination: "/atemporal/index.html" },
        { source: "/cultatum", destination: "/cultatum/index.html" },
        { source: "/papacito", destination: "/papacito/index.html" },
        { source: "/picnic", destination: "/picnic/index.html" },
        { source: "/santsat", destination: "/santsat/index.html" },
        { source: "/zoneparty", destination: "/zoneparty/index.html" },
        { source: "/unitedlatino", destination: "/unitedlatino/index.html" },
        { source: "/ruffinaments", destination: "/ruffinaments/index.html" },
        { source: "/tmf", destination: "/tmf/index.html" },
        { source: "/noa", destination: "/noa/index.html" },
        { source: "/aftereight", destination: "/aftereight/index.html" },
        { source: "/planb", destination: "/planb/index.html" },
        { source: "/euphoria", destination: "/euphoria/index.html" },
        { source: "/machines", destination: "/machines/index.html" },
        { source: "/edison", destination: "/edison/index.html" },
        { source: "/iconicgarden", destination: "/iconicgarden/index.html" },
        { source: "/lostandfound", destination: "/lostandfound/index.html" },
        { source: "/caminul", destination: "/caminul/index.html" },
        { source: "/ukyo", destination: "/ukyo/index.html" },
        { source: "/booha", destination: "/booha/index.html" },
        { source: "/atelier", destination: "/atelier/index.html" },
        { source: "/frame", destination: "/frame/index.html" },
        { source: "/mina", destination: "/mina/index.html" },
        { source: "/urbio", destination: "/urbio/index.html" },
        { source: "/casaboema", destination: "/casaboema/index.html" },
        { source: "/cottonclub", destination: "/cottonclub/index.html" },
        { source: "/revive", destination: "/revive/index.html" },
        { source: "/soviet", destination: "/soviet/index.html" },
        { source: "/bardot", destination: "/bardot/index.html" },
        { source: "/obsession", destination: "/obsession/index.html" },
        { source: "/spatiu", destination: "/spatiu/index.html" },
        { source: "/carrousel", destination: "/carrousel/index.html" },
        { source: "/yolka", destination: "/yolka/index.html" },
      ],
    };
  },

  // app/portfolio/[slug]/opengraph-image.tsx citește copertele din public/ doar la build. Fără excluderea asta, Vercel
  // pune tot public/ (cu video-urile) în funcția paginilor de proiect, peste limita de 250 MB, și deploy-ul pică.
  outputFileTracingExcludes: {
    "/portfolio/**": ["public/**/*"],
  },

  // Optimizări pentru imagini
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 60,
    // Copertele proiectelor vin direct de la Mux
    remotePatterns: [{ protocol: "https", hostname: "image.mux.com" }],
    // Local (npm run dev) servim imaginile direct: pe SSD-ul exFAT macOS creează fișiere "._*" în
    // .next/dev/cache/images, iar Next le citește în locul imaginii (imagini stricate în browser).
    // În producție (Vercel) optimizarea rămâne activă.
    unoptimized: process.env.NODE_ENV === "development",
  },

  // Optimizări pentru build
  experimental: {
    optimizePackageImports: ['react-simple-typewriter'],
  },

  // Configurație Turbopack (Next.js 16 folosește Turbopack implicit)
  turbopack: {},

  // Compresie
  compress: true,
  
  // Power optimizations
  poweredByHeader: false,

  // Headers pentru fișiere video
  async headers() {
    return [
      {
        source: '/:path*.mp4',
        headers: [
          {
            key: 'Content-Type',
            value: 'video/mp4',
          },
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/:path*.mov',
        headers: [
          {
            key: 'Content-Type',
            value: 'video/quicktime',
          },
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
    ];
  },
};

export default withNextVideo(nextConfig);
