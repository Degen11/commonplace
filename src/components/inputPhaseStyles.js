import { FONT_SANS } from "./styles";

// ── Landing page palette ─────────────────────────────────────────────────────
// The landing page is light only, so these are fixed colors, not theme tokens.
// (The .lp class in baseCSS also pins the --cp-* tokens to their light values
// for anything shared with the app.)
export const LP = {
  ink: "#14181F",
  inkSoft: "#4B5360",
  sky: "#A5CEF2",
  yellow: "#FFDD55",
  pink: "#FFB9CB",
  green: "#BFE8C9",
  orange: "#FF5B3A",
  cream: "#FDFAF3",
  line: "#E8E3D8",
  blue: "#1B4F8A",
  paper: "#FFFFFF",
};

const FONTS = {
  hand: "'Caveat',cursive",
  serif: "Georgia,'Times New Roman',serif",
  mono: "'Courier New',Courier,monospace",
  sans: FONT_SANS,
};

const PAGE_X = "clamp(18px,4vw,56px)";
const SECTION_Y = "clamp(40px,4.6vw,70px)";

// Buttons
const button = {
  display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 10,
  minHeight: 52, padding: "0 24px", border: "none", borderRadius: 4,
  fontFamily: "inherit", fontSize: 17, fontWeight: 700, whiteSpace: "nowrap", cursor: "pointer",
};
export const textButton = {
  border: "none", background: "none", padding: 0, minHeight: 44, cursor: "pointer",
  fontFamily: "inherit", fontSize: 15, fontWeight: 700, color: LP.ink,
  textDecoration: "underline", textUnderlineOffset: 4,
};

const featureTitle = { fontSize: 29, lineHeight: 1.05, letterSpacing: "-0.03em", fontWeight: 700 };
const footerLink = { display: "inline-flex", alignItems: "center", gap: 8, minHeight: 44, color: LP.ink };

export const HP = {
  page: { position: "relative", overflow: "clip", minHeight: "100dvh", fontFamily: FONT_SANS, color: LP.ink, background: LP.paper, lineHeight: 1.5 },

  // Hero
  hero: { background: LP.sky, padding: `env(safe-area-inset-top) ${PAGE_X} clamp(28px,3vw,48px)` },
  nav: { display: "flex", alignItems: "center", gap: 28, padding: "14px 0", fontSize: 16, fontWeight: 500 },
  navBrand: { display: "flex", alignItems: "center", gap: 9, marginRight: "auto", minHeight: 48 },
  navLink: { padding: "12px 0", color: LP.ink },
  heroSplit: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "28px 44px", paddingTop: 10 },
  heroCopy: { flex: "1 1 400px", minWidth: 0 },
  heroDesk: { flex: "1.75 1 560px", minWidth: 0 },
  headline: { fontSize: "clamp(50px,6.3vw,92px)", lineHeight: 0.93, letterSpacing: "-0.055em", fontWeight: 700 },
  // Each word rises out of its own clipped box. The negative margins cancel the
  // padding that keeps descenders and the tight tracking from being cut off.
  headlineWord: { display: "inline-block", overflow: "hidden", padding: "0 .06em .12em 0", margin: "0 -.06em -.12em 0", verticalAlign: "top" },
  headlineInner: { display: "inline-block" },
  heroSub: { margin: "20px 0 24px", maxWidth: 540, fontSize: "clamp(18px,1.5vw,21px)", lineHeight: 1.42, fontWeight: 500, textWrap: "pretty" },
  heroFinePrint: { marginTop: 14, maxWidth: 540, fontSize: 15, lineHeight: 1.45, fontWeight: 500, textWrap: "pretty" },

  // Import strip
  strip: { background: LP.ink, padding: "26px 0", overflow: "hidden" },
  stripTrack: { display: "inline-flex" },
  stripItem: { display: "inline-flex", alignItems: "center", height: 58, marginRight: 18, padding: "0 24px", borderRadius: 4, fontSize: 20, fontWeight: 500, whiteSpace: "nowrap", color: LP.ink },

  // Section headings
  sectionHead: { display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "end", gap: "14px 40px" },
  h2: { fontSize: "clamp(36px,4.8vw,68px)", lineHeight: 1, letterSpacing: "-0.04em", fontWeight: 700, textWrap: "balance" },
  sectionIntro: { flex: "0 1 370px", fontSize: 18, lineHeight: 1.45 },

  // Three places to look
  sources: { background: LP.yellow, padding: `${SECTION_Y} ${PAGE_X}` },
  slip: { background: LP.paper, borderRadius: 4, padding: "14px 18px", fontSize: "clamp(13px,1.4vw,19px)", lineHeight: 1.25, fontWeight: 700, boxShadow: "0 6px 16px rgba(20,24,31,.16)" },
  stop: { borderTop: `6px solid ${LP.ink}`, padding: "18px 12px 0 0" },
  stopTitle: { marginBottom: 6, fontSize: "clamp(20px,2.1vw,30px)", lineHeight: 1.1, letterSpacing: "-0.03em", fontWeight: 700 },
  stopText: { fontSize: 16, lineHeight: 1.45 },
  stopResult: { marginTop: 10, fontSize: 16, fontWeight: 700 },

  // Library
  library: { background: LP.cream, padding: `${SECTION_Y} ${PAGE_X}` },

  // Features
  features: { background: LP.cream, padding: `0 ${PAGE_X} ${SECTION_Y}`, display: "flex", flexWrap: "wrap", gap: 18 },
  feature: { borderRadius: 6, padding: "clamp(22px,2.4vw,32px)" },
  featurePicture: { flex: "1 1 340px", minWidth: 0, overflow: "hidden", background: LP.sky, display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 10 },
  featureStack: { flex: "1.35 1 340px", minWidth: 0, display: "flex", flexDirection: "column", gap: 18 },
  featureRow: { flex: 1, display: "flex", flexWrap: "wrap", alignItems: "center", gap: "20px 32px" },
  featureCopy: { flex: "1 1 230px", minWidth: 0 },
  featureTitle,
  featureText: { marginTop: 8, fontSize: 17, lineHeight: 1.45 },
  pictures: { position: "relative", height: 304 },
  picture: { position: "absolute", left: "50%", top: 26, width: 200, height: 250, marginLeft: -100, padding: "24px 20px", borderRadius: 4, boxShadow: "0 6px 16px rgba(20,24,31,.18)", display: "flex", flexDirection: "column", justifyContent: "center", gap: 14 },
  pictureQuote: { borderLeft: "2px solid", paddingLeft: 12, fontFamily: FONTS.serif, fontStyle: "italic", fontSize: 20, lineHeight: 1.3 },
  pictureSource: { paddingLeft: 14, fontSize: 14, fontWeight: 500 },
  dupes: { flex: "1.1 1 250px", minWidth: 0, position: "relative", height: 140 },
  dupe: { position: "absolute", left: 0, right: 0, borderRadius: 4, padding: "12px 16px", fontSize: 17, lineHeight: 1.35, boxShadow: "0 4px 12px rgba(20,24,31,.14)" },
  dupeKeep: { float: "right", fontWeight: 700 },
  formats: { flex: "1.1 1 250px", minWidth: 0, display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: "16px 10px", padding: "8px 0" },
  format: { height: 52, background: LP.paper, borderRadius: 4, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15, fontWeight: 700 },

  // FAQ
  faq: { background: LP.ink, color: LP.paper, padding: `${SECTION_Y} ${PAGE_X}`, display: "flex", flexWrap: "wrap", gap: "28px 72px" },
  faqHead: { flex: "1 1 320px" },
  faqList: { flex: "2 1 520px", minWidth: 0, borderBottom: `2px solid ${LP.paper}` },
  faqItem: { borderTop: `2px solid ${LP.paper}` },
  faqQuestion: { listStyle: "none", cursor: "pointer", padding: "18px 0", display: "flex", justifyContent: "space-between", gap: 16, fontSize: 19, fontWeight: 700, lineHeight: 1.3 },
  faqAnswer: { margin: "-8px 40px 18px 0", fontSize: 16, lineHeight: 1.55, color: "#D3DAE4" },

  // Closing band
  closing: { background: LP.orange, padding: `clamp(36px,4.4vw,64px) ${PAGE_X}`, display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 26 },
  closingTitle: { flex: "1 1 600px", minWidth: 0, fontSize: "clamp(44px,7.4vw,108px)", lineHeight: 0.92, letterSpacing: "-0.055em", fontWeight: 700 },
  closingButton: { ...button, minHeight: 64, padding: "0 32px", fontSize: 20, background: LP.ink, color: LP.paper },

  // Footer
  footer: { background: LP.paper, color: LP.ink, padding: `12px ${PAGE_X} calc(12px + env(safe-area-inset-bottom))`, display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0 18px", fontSize: 15 },
  footerName: { flex: "1 1 240px", padding: "10px 0", fontWeight: 700 },
  footerLink,
};

const STRIP_FILLS = { white: LP.paper, yellow: LP.yellow, green: LP.green, pink: LP.pink };
export const stripLook = (font, fill, i) => ({
  ...HP.stripItem,
  fontFamily: FONTS[font],
  background: STRIP_FILLS[fill],
  transform: `rotate(${[-2, 1.5, -1, 2, -1.5, 1][i % 6]}deg)`,
  ...(font === "hand" ? { fontSize: 28, fontWeight: 600 } : {}),
});

// ── ScrapDesk ────────────────────────────────────────────────────────────────
// Type size follows the desk's width; phones get a fixed, smaller size (the
// --size-phone var, picked up by .lp-scrap-raw in baseCSS).
const scrap = (font, px, background, color, borderRadius) => ({
  "--size": `clamp(${px - 3}px,${(px / 12.4).toFixed(2)}vw,${px + 3}px)`,
  "--size-phone": `${px - 3}px`,
  fontFamily: FONTS[font], background, color, borderRadius,
});
// The radii are the paper's own shape (a chat bubble, a torn receipt), not UI corners
export const scrapLooks = {
  yellowNote: scrap("hand", 33, LP.yellow, LP.ink, 2),
  pinkNote: scrap("hand", 29, LP.pink, LP.ink, 2),
  greenNote: scrap("hand", 33, LP.green, LP.ink, 2),
  textMessage: scrap("sans", 25, "#2E7CF6", LP.paper, "22px 22px 4px 22px"),
  highlight: scrap("serif", 19, LP.paper, LP.ink, 6),
  bookPage: scrap("serif", 19, LP.paper, LP.ink, 4),
  darkNote: scrap("sans", 26, LP.ink, LP.paper, 10),
  receipt: scrap("mono", 18, LP.paper, LP.ink, 0),
  orangeNote: scrap("mono", 25, LP.orange, LP.ink, 4),
};
export const deskStyles = {
  raw: { position: "absolute", inset: 0, padding: 18, overflow: "hidden", lineHeight: 1.25, boxShadow: "0 5px 14px rgba(20,40,70,.2)" },
  clean: { position: "absolute", inset: 0, padding: "16px 18px", borderRadius: 4, background: LP.paper, boxShadow: "0 3px 8px rgba(20,40,70,.14)", display: "flex", flexDirection: "column", justifyContent: "space-between" },
  meta: { display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "4px 8px", fontSize: 14, lineHeight: 1.25, fontWeight: 500 },
  controls: { display: "flex", justifyContent: "flex-end", gap: 20, marginTop: 10 },
  control: { ...textButton, fontSize: 16 },
};

// Category tag: pale tint, ink text, colored dot
export const tagStyles = {
  tag: { display: "inline-flex", alignItems: "center", gap: 6, padding: "3px 8px", borderRadius: 4, fontSize: 13, fontWeight: 500, color: LP.ink },
};

// ── LandingLibrary ───────────────────────────────────────────────────────────
export const libraryStyles = {
  frame: { marginTop: 26, border: `2px solid ${LP.ink}`, borderRadius: 6, overflow: "hidden", background: LP.paper },
  bar: { background: LP.sky, padding: "14px 22px", display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "2px 12px" },
  barTitle: { fontSize: 24, lineHeight: 1.2, letterSpacing: "-0.02em", fontWeight: 700 },
  barCount: { fontSize: 15 },
  body: { display: "flex", flexWrap: "wrap" },
  side: { flex: "1 1 220px", background: LP.cream, borderStyle: "solid", borderColor: LP.line, padding: 18 },
  sideTitle: { marginBottom: 8, fontSize: 15, fontWeight: 700 },
  sideList: { display: "flex", flexWrap: "wrap", gap: 6 },
  collection: { flex: "1 1 150px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, minHeight: 44, padding: "0 12px", border: "none", borderRadius: 4, color: LP.ink, fontFamily: "inherit", fontSize: 16, fontWeight: 500, textAlign: "left", cursor: "pointer" },
  main: { flex: "4 1 560px", minWidth: 0, background: LP.paper },
  pills: { display: "flex", alignItems: "center", gap: 8, padding: "16px 20px", overflowX: "auto", scrollbarWidth: "none", borderBottom: `1px solid ${LP.line}` },
  pill: { flex: "none", minHeight: 44, padding: "0 16px", border: "none", borderRadius: 50, color: LP.ink, fontFamily: "inherit", fontSize: 16, fontWeight: 500, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 7 },
  row: { display: "grid", gap: "4px 16px", alignItems: "center", minHeight: 64, padding: "8px 20px", borderBottom: `1px solid ${LP.line}` },
  rowQuote: { gridArea: "q", fontSize: 17, lineHeight: 1.25, fontWeight: 500 },
  rowSource: { gridArea: "s", fontSize: 15, lineHeight: 1.25 },
  rowTag: { gridArea: "t", justifySelf: "start", fontSize: 14, padding: "4px 9px" },
};

// ── PasteBox ─────────────────────────────────────────────────────────────────
const field = { minHeight: 46, border: "1px solid #8A94A3", borderRadius: 4, padding: "0 12px", fontFamily: "inherit", fontSize: 16, color: LP.ink, background: LP.paper };
export const pasteStyles = {
  card: { position: "relative", width: "100%", maxWidth: 540, background: LP.paper, borderRadius: 6 },
  tabs: { display: "flex" },
  tab: { flex: 1, minHeight: 50, border: "none", background: "#E9EEF4", color: LP.ink, fontFamily: "inherit", fontSize: 16, fontWeight: 700, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, cursor: "pointer" },
  tabFirst: { borderTopLeftRadius: 6 },
  tabLast: { borderTopRightRadius: 6 },
  tabOn: { background: LP.paper },
  textWrap: { position: "relative" },
  textarea: { display: "block", width: "100%", border: "none", resize: "none", padding: "16px 18px", fontFamily: "inherit", fontSize: 18, lineHeight: 1.45, color: LP.ink, background: LP.paper },
  textareaDrop: { background: "#FFF3C4", boxShadow: `inset 0 0 0 2px ${LP.ink}` },
  restoring: { position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 9, fontSize: 16, fontWeight: 500, pointerEvents: "none" },
  restoreFailed: { margin: "0 18px 10px", fontSize: 15, lineHeight: 1.4, color: LP.inkSoft },
  fixes: { margin: "0 18px 12px", padding: "12px 14px", background: "#EEF3F8", borderRadius: 4, fontSize: 15, lineHeight: 1.35 },
  fixesTitle: { marginBottom: 6, fontWeight: 700 },
  fix: { marginBottom: 5, overflowWrap: "anywhere" },
  fixBefore: { display: "block", color: LP.inkSoft, textDecoration: "line-through" },
  fixAfter: { display: "block", fontWeight: 500 },
  bigPaste: { margin: "0 18px 10px", padding: "10px 14px", background: "#FFF3C4", borderRadius: 4, fontSize: 15, lineHeight: 1.35, fontWeight: 500 },
  importPane: { padding: "16px 18px 12px" },
  drop: { width: "100%", minHeight: 96, border: `2px dashed ${LP.ink}`, borderRadius: 4, background: LP.paper, color: LP.ink, padding: 14, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 5, fontFamily: "inherit", lineHeight: 1.35, cursor: "pointer" },
  dropOver: { background: "#FFF3C4", borderStyle: "solid" },
  dropLoaded: { background: "#DDF3E2", borderStyle: "solid" },
  dropTitle: { display: "inline-flex", alignItems: "center", gap: 8, fontSize: 17, fontWeight: 700, overflowWrap: "anywhere" },
  dropSub: { fontSize: 14, color: LP.inkSoft },
  urlLabel: { display: "block", margin: "14px 0 6px", fontSize: 15, fontWeight: 700 },
  urlRow: { display: "flex", gap: 8 },
  urlInput: { ...field, flex: 1, minWidth: 0 },
  urlInputError: { borderColor: "#A32313" },
  urlButton: { ...button, minHeight: 46, padding: "0 18px", fontSize: 16, background: LP.ink, color: LP.paper },
  urlError: { marginTop: 10, display: "flex", gap: 8, fontSize: 15, lineHeight: 1.35, fontWeight: 500, color: "#A32313" },
  foot: { padding: "4px 18px 16px" },
  footRow: { display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "0 16px" },
  count: { display: "inline-flex", alignItems: "center", minHeight: 44, fontSize: 15, fontWeight: 700 },
  toggle: { minHeight: 44, gap: 9, fontSize: 15, fontWeight: 500, color: LP.ink },
  submit: { ...button, width: "100%", marginTop: 6, background: LP.blue, color: LP.paper },
};
