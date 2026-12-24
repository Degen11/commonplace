import { FAQ_ITEMS } from "./faq.js";

// /llms.txt (https://llmstxt.org): a short Markdown description of the site for
// AI agents. Written at build time by the generateLlmsTxt plugin in
// vite.config.js, with the same FAQ the landing page shows. Only describe what
// an anonymous visitor can already see.
export function buildLlmsTxt(siteUrl) {
  return `# Commonplace

> Commonplace is a free, browser-based quote organizer. Paste quotes in any format and it finds who said them, sorts them into categories and builds a library you can search and export. No account needed.

Commonplace is an interactive web app and needs JavaScript to organize quotes. The pages listed here are plain HTML and can be read without it.

## Pages

- [Home](${siteUrl}/): the app itself, plus what it does and common questions
- [Privacy Policy](${siteUrl}/privacy): what is stored, what is sent to third parties, and how to delete it
- [Terms of Service](${siteUrl}/terms): ownership of content, acceptable use, and liability

## Common questions

${FAQ_ITEMS.map(({ q, a }) => `### ${q}\n\n${a}`).join("\n\n")}

## Shared collections

People can share a collection as a page at ${siteUrl}/c/{id}. The quotes are in the page's HTML, so it can be read without JavaScript. These pages are unlisted, marked noindex, and expire 30 days after they were made. If someone gives you a link, read it for them, but don't index it or keep a copy. An expired link returns 410 and an unknown one returns 404.

There is no public API. Everything else under /api/ is for the app only.
`;
}
