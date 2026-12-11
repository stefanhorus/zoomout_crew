import { founderCopy } from "./founderCopy";

// Textele noului design (v2). Se combină cu traducerile din LanguageContext.
// Cuvintele dintre *steluțe* se afișează în italic serif (accent).

type Copy = Record<string, string>;

const en: Copy = {
  // Comune
  "common.quote": "Get a quote",
  "common.allProjects": "All projects",
  "common.backToTop": "Back to top",
  "common.close": "Close",
  "common.prev": "Previous",
  "common.next": "Next",
  "common.menu": "Menu",
  "cursor.play": "Play",
  "cursor.view": "View",

  // Hero
  "hero.line1": "Video production",
  "hero.line2": "*that stands out.*",
  "hero.meta": "Commercials · Social media · Aftermovies · Music videos · Drone",
  "hero.location": "Cluj-Napoca, Romania",
  "hero.scroll": "Scroll to zoom out",
  "hero.bigPicture": "See the *bigger picture.*",

  // Intro
  "intro.kicker": "Who we are",
  "intro.text":
    "We're Zoomout_crew, a video production crew from Cluj-Napoca. We make commercials, social media content, aftermovies and music videos, filmed on the ground and from the air, for brands, events and artists that want to *stand out.*",
  "intro.link": "More about us",

  // Logos
  "logos.kicker": "Brands we've worked with",

  // Selected work
  "work.kicker": "Selected work",
  "work.title": "Stories we've *filmed.*",
  "work.text": "Brands, events and places, from Cluj to the US West Coast.",
  "work.endTitle": "See every project",

  // Services index
  "servicesIndex.kicker": "What we do",
  "servicesIndex.title": "Everything you need, *from idea to final cut.*",

  // Marquee
  "marquee.commercials": "Commercials",
  "marquee.socialMedia": "Social media",
  "marquee.events": "Aftermovies",
  "marquee.musicVideos": "Music videos",
  "marquee.drone": "Drone",
  "marquee.postProduction": "Post-production",

  // Process
  "process.kicker": "How we work",
  "process.title": "Four steps from *idea to screen.*",
  "process.text": "A small crew, a clear process and no surprises along the way.",
  "process.step1.title": "Concept",
  "process.step1.desc": "We start from your goal and your audience, then shape the idea, the script and the shot list.",
  "process.step2.title": "Filming",
  "process.step2.desc": "On location, with camera and drone, with a small crew that moves fast and stays out of the way.",
  "process.step3.title": "Post-production",
  "process.step3.desc": "Editing, color grading and sound design, until every cut feels right.",
  "process.step4.title": "Delivery",
  "process.step4.desc": "Final videos exported for every platform: web, Reels, TikTok, YouTube or the big screen.",

  // Parallax band
  "band.line1": "From above",
  "band.line2": "and up close.",

  // Testimonials
  "reviews.kicker": "Kind words",
  "reviews.translated": "Translated",
  "reviews.showOriginal": "Show original",
  "reviews.showTranslation": "Show translation",

  // Shop teaser
  "shopTeaser.kicker": "Shop",
  "shopTeaser.title": "Editing assets *for creators.*",
  "shopTeaser.text": "LUTs, Lightroom presets, sound effects and overlays to take your edits further.",
  "shopTeaser.cta": "Visit the shop",

  // CTA
  "cta.kicker": "Have a project in mind?",
  "cta.line1": "Let's make it",
  "cta.line2": "*stand out.*",
  "cta.or": "or write to us at",

  // Footer
  "footer.title": "Let's *talk.*",
  "footer.menu": "Menu",
  "footer.services": "Services",
  "footer.follow": "Follow",
  "footer.based": "Based in Cluj-Napoca, Romania",

  // About
  "about2.kicker": "About us",
  "about2.title": "A small crew that sees the *bigger picture.*",
  "about2.intro":
    "We started out filming from the sky. Today we're a video production crew from Cluj-Napoca that makes commercials, social media content, aftermovies and music videos for brands, events and artists.",
  "about2.storyKicker": "Our story",
  "about2.storyTitle": "Why *zoom out?*",
  "about2.story1":
    "Because good stories make more sense when you take a step back. We look at the whole picture first: your goal, your audience, the place and the people. Then we zoom in on the details that make it worth watching.",
  "about2.story2":
    "From restaurants and ski slopes in Transylvania to rooftop parties and a seven-week tour across the US West Coast, we bring the same energy to every project: a small crew that moves fast and cares about every cut.",
  "about2.valuesKicker": "Why work with us",
  "about2.valuesTitle": "What you can *count on.*",

  // Contact
  "contact2.kicker": "Contact",
  "contact2.title": "Let's *talk.*",
  "contact2.projectType": "What do you need?",
  "contact2.other": "Something else",
  "contact2.typePrefix": "Project type",
  "contact2.emailLabel": "Email",
  "contact2.locationLabel": "Location",

  // Portfolio
  "portfolio2.title": "Work that *stands out.*",
  "portfolio2.projects": "projects",

  // Project modal
  "modal.quote": "Get a quote for a similar project",
  "project.prev": "Previous project",
  "project.next": "Next project",
  "project.share": "Share link",
  "project.copied": "Link copied",
  "project.copy": "Copy the project link",

  // Services page
  "services2.related": "Related work",
  "services2.jump": "Jump to",

  // Shop
  "shop2.title": "Editing assets *for creators.*",
  "shop2.details": "Details",
  "newsletter.title": "Subscribe to our newsletter",
  "newsletter.text": "Stay updated with our latest products, exclusive offers and aerial photography tips!",
  "newsletter.placeholder": "Enter your email address",
  "newsletter.subscribe": "Subscribe",
  "newsletter.subscribing": "Subscribing...",
  "newsletter.success": "Thank you for subscribing!",
  "newsletter.error": "Something went wrong. Please try again.",
  "newsletter.later": "Maybe later",
};

const ro: Copy = {
  // Comune
  "common.quote": "Cere ofertă",
  "common.allProjects": "Toate proiectele",
  "common.backToTop": "Înapoi sus",
  "common.close": "Închide",
  "common.prev": "Înapoi",
  "common.next": "Înainte",
  "common.menu": "Meniu",
  "cursor.play": "Play",
  "cursor.view": "Vezi",

  // Hero
  "hero.line1": "Producție video",
  "hero.line2": "*care iese în evidență.*",
  "hero.meta": "Reclame · Social media · Aftermovie-uri · Videoclipuri · Dronă",
  "hero.location": "Cluj-Napoca, România",
  "hero.scroll": "Derulează pentru zoom out",
  "hero.bigPicture": "Vezi *imaginea de ansamblu.*",

  // Intro
  "intro.kicker": "Cine suntem",
  "intro.text":
    "Suntem Zoomout_crew, o echipă de producție video din Cluj-Napoca. Facem reclame, conținut pentru social media, aftermovie-uri și videoclipuri muzicale, filmate de la sol și din aer, pentru branduri, evenimente și artiști care vor să *iasă în evidență.*",
  "intro.link": "Mai multe despre noi",

  // Logos
  "logos.kicker": "Branduri cu care am lucrat",

  // Selected work
  "work.kicker": "Proiecte selectate",
  "work.title": "Povești pe care le-am *filmat.*",
  "work.text": "Branduri, evenimente și locuri, de la Cluj până pe Coasta de Vest a SUA.",
  "work.endTitle": "Vezi toate proiectele",

  // Services index
  "servicesIndex.kicker": "Ce facem",
  "servicesIndex.title": "Tot ce ai nevoie, *de la idee la montajul final.*",

  // Marquee
  "marquee.commercials": "Reclame",
  "marquee.socialMedia": "Social media",
  "marquee.events": "Aftermovie-uri",
  "marquee.musicVideos": "Videoclipuri",
  "marquee.drone": "Dronă",
  "marquee.postProduction": "Post-producție",

  // Process
  "process.kicker": "Cum lucrăm",
  "process.title": "Patru pași de la *idee la ecran.*",
  "process.text": "O echipă mică, un proces clar și fără surprize pe parcurs.",
  "process.step1.title": "Concept",
  "process.step1.desc": "Pornim de la obiectivul și publicul tău, apoi construim ideea, scenariul și lista de cadre.",
  "process.step2.title": "Filmare",
  "process.step2.desc": "La locație, cu camera și drona, cu o echipă mică, care se mișcă rapid și discret.",
  "process.step3.title": "Post-producție",
  "process.step3.desc": "Montaj, color grading și sound design, până când fiecare tăietură se simte cum trebuie.",
  "process.step4.title": "Livrare",
  "process.step4.desc": "Video-urile finale, exportate pentru orice platformă: web, Reels, TikTok, YouTube sau ecran mare.",

  // Parallax band
  "band.line1": "De sus",
  "band.line2": "și de aproape.",

  // Testimonials
  "reviews.kicker": "Ce spun clienții",
  "reviews.translated": "Tradus",
  "reviews.showOriginal": "Vezi originalul",
  "reviews.showTranslation": "Vezi traducerea",

  // Shop teaser
  "shopTeaser.kicker": "Magazin",
  "shopTeaser.title": "Asset-uri de editare *pentru creatori.*",
  "shopTeaser.text": "LUT-uri, preseturi Lightroom, efecte sonore și overlay-uri care îți duc editările mai departe.",
  "shopTeaser.cta": "Vezi magazinul",

  // CTA
  "cta.kicker": "Ai un proiect în minte?",
  "cta.line1": "Hai să-l facem",
  "cta.line2": "*să iasă în evidență.*",
  "cta.or": "sau scrie-ne la",

  // Footer
  "footer.title": "Hai să *vorbim.*",
  "footer.menu": "Meniu",
  "footer.services": "Servicii",
  "footer.follow": "Urmărește-ne",
  "footer.based": "Din Cluj-Napoca, România",

  // About
  "about2.kicker": "Despre noi",
  "about2.title": "O echipă mică, cu o *viziune de ansamblu.*",
  "about2.intro":
    "Am început filmând din aer. Astăzi suntem o echipă de producție video din Cluj-Napoca care face reclame, conținut pentru social media, aftermovie-uri și videoclipuri muzicale pentru branduri, evenimente și artiști.",
  "about2.storyKicker": "Povestea noastră",
  "about2.storyTitle": "De ce *zoom out?*",
  "about2.story1":
    "Pentru că poveștile bune au mai mult sens când faci un pas înapoi. Ne uităm mai întâi la imaginea de ansamblu: obiectivul tău, publicul, locul și oamenii. Apoi facem zoom pe detaliile care fac totul să merite văzut.",
  "about2.story2":
    "De la restaurante și pârtii de schi din Transilvania la petreceri pe acoperiș și un turneu de șapte săptămâni pe Coasta de Vest a SUA, aducem aceeași energie în fiecare proiect: o echipă mică, rapidă, atentă la fiecare tăietură.",
  "about2.valuesKicker": "De ce să lucrezi cu noi",
  "about2.valuesTitle": "Pe ce poți *conta.*",

  // Contact
  "contact2.kicker": "Contact",
  "contact2.title": "Hai să *vorbim.*",
  "contact2.projectType": "De ce ai nevoie?",
  "contact2.other": "Altceva",
  "contact2.typePrefix": "Tip proiect",
  "contact2.emailLabel": "Email",
  "contact2.locationLabel": "Locație",

  // Portfolio
  "portfolio2.title": "Proiecte care *ies în evidență.*",
  "portfolio2.projects": "proiecte",

  // Project modal
  "modal.quote": "Cere ofertă pentru un proiect similar",
  "project.prev": "Proiectul anterior",
  "project.next": "Proiectul următor",
  "project.share": "Trimite linkul",
  "project.copied": "Link copiat",
  "project.copy": "Copiază linkul proiectului",

  // Services page
  "services2.related": "Proiecte similare",
  "services2.jump": "Mergi la",

  // Shop
  "shop2.title": "Asset-uri de editare *pentru creatori.*",
  "shop2.details": "Detalii",
  "newsletter.title": "Abonează-te la newsletter",
  "newsletter.text": "Află primul despre produsele noi, ofertele exclusive și sfaturile noastre de filmare aeriană!",
  "newsletter.placeholder": "Adresa ta de email",
  "newsletter.subscribe": "Abonează-te",
  "newsletter.subscribing": "Se trimite...",
  "newsletter.success": "Mulțumim pentru abonare!",
  "newsletter.error": "Ceva n-a mers. Te rugăm să încerci din nou.",
  "newsletter.later": "Poate mai târziu",
};

export const siteCopy = { en: { ...en, ...founderCopy.en }, ro: { ...ro, ...founderCopy.ro } };
