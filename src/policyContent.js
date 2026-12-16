// Text for the policy and trust pages. Used by the React app and by the server-rendered HTML route.
import { SITE_NAME, SITE_OWNER_NAME, CONTACT_EMAIL } from "./siteConfig.js";

const mail = CONTACT_EMAIL;

export const POLICIES = {
  "/about": {
    title: "About",
    description: `About ${SITE_NAME}, an independent news site publishing original, AI-assisted summaries and explainers.`,
    sections: [
      {
        heading: `About ${SITE_NAME}`,
        paragraphs: [
          `${SITE_NAME} is an independent news site owned and operated by ${SITE_OWNER_NAME}. We follow the day's major stories and publish short summaries for our homepage cards together with longer explainers on each story's own page.`,
          "Each explainer sets out what happened and why it matters, and ends with links to the original reporting so readers can check the source and read further.",
        ],
      },
      {
        heading: "How our stories are written",
        paragraphs: [
          "Our summaries and explainers are drafted with the help of an AI language model, working only from headlines and short descriptions supplied by news feeds such as Google News and the BBC, plus related coverage of the same story.",
          "We ask the model to write in its own words, to stay within the supplied facts, and never to invent facts or quotes. Stories that could not be written this way are shown only as short briefs that link to the original source, and are labelled as briefs.",
          "Read more on our Editorial Policy page.",
        ],
      },
      {
        heading: "Contact",
        paragraphs: [`Questions, corrections, or feedback? Email ${SITE_OWNER_NAME} at ${mail}.`],
      },
    ],
  },
  "/contact": {
    title: "Contact",
    description: `How to contact ${SITE_NAME}.`,
    sections: [
      {
        heading: `Contact ${SITE_NAME}`,
        paragraphs: [
          `${SITE_NAME} is owned and operated by ${SITE_OWNER_NAME}.`,
          `Email: ${mail}`,
          "We welcome corrections, questions about our coverage, privacy requests, and general feedback. If you are reporting an error, please include the link to the story.",
        ],
      },
    ],
  },
  "/privacy-policy": {
    title: "Privacy Policy",
    description: `How ${SITE_NAME} handles information, cookies, and advertising.`,
    sections: [
      {
        heading: "Who we are",
        paragraphs: [
          `This Privacy Policy explains how ${SITE_NAME}, owned and operated by ${SITE_OWNER_NAME}, handles information when you visit this website. Questions can be sent to ${mail}.`,
        ],
      },
      {
        heading: "Information we collect",
        paragraphs: [
          "We do not require an account to read this site. Like most websites, our hosting provider may automatically record standard technical information such as IP address, browser type, pages requested, and the time of the request, in order to deliver and secure the site.",
          "If you email us, we use your email address and message only to respond to you.",
        ],
      },
      {
        heading: "Cookies",
        paragraphs: [
          "Cookies are small files stored on your device. We may use cookies for basic site functionality. Third parties, including advertising partners, may also set cookies when ads are shown.",
        ],
      },
      {
        heading: "Advertising and Google AdSense",
        paragraphs: [
          "This site may display ads served by Google AdSense and other third-party vendors.",
          "Third-party vendors, including Google, use cookies to serve ads based on your prior visits to this website or other websites.",
          "Google's use of advertising cookies enables it and its partners to serve ads to you based on your visits to this site and/or other sites on the Internet.",
          "You may opt out of personalized advertising by visiting Google's Ads Settings at https://adssettings.google.com. You can also opt out of some third-party vendors' use of cookies for personalized advertising by visiting https://www.aboutads.info.",
          "For more information about how Google uses information from sites that use its services, see https://policies.google.com/technologies/partner-sites.",
        ],
      },
      {
        heading: "Links to other sites",
        paragraphs: [
          "Our stories link to original reporting on other websites. We are not responsible for the privacy practices of those sites.",
        ],
      },
      {
        heading: "Your choices",
        paragraphs: [
          "You can block or delete cookies in your browser settings. You may contact us to ask about information you have sent us.",
        ],
      },
      {
        heading: "Changes and contact",
        paragraphs: [
          `We may update this policy from time to time. For privacy questions, contact ${SITE_OWNER_NAME} at ${mail}.`,
        ],
      },
    ],
  },
  "/terms": {
    title: "Terms of Use",
    description: `Terms of use for ${SITE_NAME}.`,
    sections: [
      {
        heading: "Acceptance",
        paragraphs: [
          `By using ${SITE_NAME}, you agree to these Terms of Use. The site is operated by ${SITE_OWNER_NAME}.`,
        ],
      },
      {
        heading: "Content",
        paragraphs: [
          "Our summaries and explainers are provided for general information. They are based on reporting by third-party publishers, which we link to as sources. We aim for accuracy but do not guarantee that every detail is complete or current; please consult the linked original reporting.",
          "Headlines, linked articles, and trademarks belong to their respective owners.",
        ],
      },
      {
        heading: "Acceptable use",
        paragraphs: [
          "You may read and share links to our pages. You may not scrape the site at a rate that disrupts it, attempt to interfere with its operation, or republish our written content as your own.",
        ],
      },
      {
        heading: "Liability",
        paragraphs: [
          "The site is provided as is. To the extent permitted by law, we are not liable for decisions made based on information on this site.",
        ],
      },
      {
        heading: "Contact",
        paragraphs: [`Questions about these terms: ${mail}.`],
      },
    ],
  },
  "/editorial-policy": {
    title: "Editorial Policy",
    description: `How ${SITE_NAME} produces, reviews, and sources its stories.`,
    sections: [
      {
        heading: "AI-assisted writing",
        paragraphs: [
          `${SITE_NAME} uses an AI language model to draft summaries and explainers from headlines, feed descriptions, and related coverage. The model is instructed to write original text, rely only on the supplied material, and not invent facts or quotes.`,
          "AI-assisted summaries are reviewed: automated checks reject text that is too short or too long, repeats a headline, or copies wording from the source material, and the site owner reviews published stories and corrects or removes items that do not meet these standards.",
        ],
      },
      {
        heading: "Sources",
        paragraphs: [
          "Every story page links to the original reporting it is based on, including the Google News or BBC item and related coverage where available. Readers are encouraged to follow those links.",
        ],
      },
      {
        heading: "Briefs",
        paragraphs: [
          "When an original explainer could not be produced, for example because the writing service was unavailable, the story is published only as a short brief that links to the source. Briefs are clearly labelled and are not presented as full articles.",
        ],
      },
      {
        heading: "Corrections",
        paragraphs: [
          `If you spot an error, please email ${SITE_OWNER_NAME} at ${mail} with the story link. We review correction requests and update or remove content when needed.`,
        ],
      },
      {
        heading: "Independence",
        paragraphs: [
          "Advertising, if shown, does not determine which stories we cover or how we describe them.",
        ],
      },
    ],
  },
};
