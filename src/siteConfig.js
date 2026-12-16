// Single place for site-wide identity and settings.
// Fill in or change these values here; the pages, footer, and server-rendered article pages all read them.

export const SITE_NAME = "Newsphere";
export const SITE_TAGLINE = "Original news summaries and explainers";
export const SITE_DESCRIPTION =
  "Newsphere publishes original, AI-assisted news summaries and explainers, each linked to the original reporting.";

// Owner details shown on the About, Contact, Privacy Policy, Terms, and Editorial Policy pages.
export const SITE_OWNER_NAME = "Laura Brady";
export const CONTACT_EMAIL = "laurabrady281@gmail.com";

// Canonical production origin, used for canonical URLs, Open Graph URLs, and the sitemap.
export const SITE_URL = "https://castnews.vercel.app";

// Google AdSense publisher ID, for example "ca-pub-XXXXXXXXXXXXXXXX".
// Leave empty until AdSense provides one. Once set, add the AdSense script to index.html
// and create public/ads.txt with: google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0
export const ADSENSE_PUBLISHER_ID = "";

export const POLICY_PAGES = [
  { path: "/about", label: "About" },
  { path: "/contact", label: "Contact" },
  { path: "/privacy-policy", label: "Privacy Policy" },
  { path: "/terms", label: "Terms of Use" },
  { path: "/editorial-policy", label: "Editorial Policy" },
];
