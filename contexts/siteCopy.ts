import { founderCopy } from "./founderCopy";
import { gameCopy } from "./gameCopy";

// Textele noului design (v2). Se combină cu cele din translations.ts.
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

export const siteCopy = { en: { ...en, ...founderCopy.en, ...gameCopy.en } };
