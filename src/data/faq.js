// Shared FAQ content. This is the single source of truth for the visible FAQ
// section on the landing page (InputPhase.jsx) — the FAQPage JSON-LD in
// index.html is generated from this same array at build time (see the
// injectFaqJsonLd plugin in vite.config.js), so the two can never drift.
export const FAQ_ITEMS = [
  {
    q: "What is Commonplace?",
    a: "A free quote organizer. Paste quotes in any shape and it finds the sources, sorts them into categories and builds a library you can search and export.",
  },
  {
    q: "What does it cost?",
    a: "Nothing. There's no account, no subscription and nothing to pay.",
  },
  {
    q: "How does it find the source?",
    a: "It checks 3,700+ known quotes first. If there's no match it looks on Wikiquote and Open Library, and AI takes anything still unsolved. If it's only a guess, it's marked as one.",
  },
  {
    q: "What can I import?",
    a: "Text, CSV, JSON and Markdown files, including exports from Kindle, Readwise and Notion. You can also give it a web page address.",
  },
  {
    q: "Can I get my quotes out again?",
    a: "Any time. Export to CSV, Markdown, JSON, plain text or Anki flashcards, or share a public page that lasts 30 days.",
  },
  {
    q: "Are my quotes private?",
    a: "They're saved in your browser and backed up to the cloud under an anonymous code. No name, email or login is involved. Quotes it can't match are sent to an AI service to find the source. The privacy page says which one.",
  },
];
