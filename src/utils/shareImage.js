import { splitSource } from "./quotes";
import { withDeadline } from "./lazyLoad";
import { SHARE_IMAGE_ASSET_TIMEOUT_MS } from "../config";
import { LOGO_BUBBLE_PATH, LOGO_FLAP_PATH, LOGO_FLAP_OPACITY } from "../components/logoPaths";

// Attribution: the author (or a film's title) in the text color, the rest under it in `attr`
const TOP_FONT = "500 40px 'Satoshi', -apple-system, sans-serif";
const UNDER_FONT = "400 32px 'Satoshi', -apple-system, sans-serif";
const TOP_LINE_H = 50;
const UNDER_LINE_H = 42;

export const IMAGE_STYLES = {
  classic: {
    label: "Classic",
    bg: "#FDFAF3",
    accent: "#1B4F8A",
    text: "#14181F",
    attr: "#4B5360",
    border: "#E8E3D8",
    quoteMark: "rgba(27,79,138,0.08)",
    brandColor: "#1B4F8A",
  },
  dark: {
    label: "Dark",
    bg: "#14181F",
    accent: "#A5CEF2",
    text: "#F1EEE6",
    attr: "#A9ADB4",
    border: "#303742",
    quoteMark: "rgba(165,206,242,0.1)",
    brandColor: "#A5CEF2",
  },
  minimal: {
    label: "Minimal",
    bg: "#FFFFFF",
    accent: "#14181F",
    text: "#14181F",
    attr: "#4B5360",
    border: "#E5E5E5",
    quoteMark: "rgba(0,0,0,0.03)",
    brandColor: "#14181F",
  },
};

// Authors the built-in quotes only ever name together with a work
const MORE_AUTHORS = ["Alexander Griboyedov", "Alexander Pushkin", "Maxim Gorky", "Mikhail Bulgakov", "Vladimir Mayakovsky"];

/** Lowercased names of every author the built-in quotes credit on their own. */
export function authorNames(localDb) {
  const names = localDb.filter(({ s, c }) => (c === "Book" || c === "Person") && !splitSource(s).secondary).map(({ s }) => s);
  return new Set([...names, ...MORE_AUTHORS].map(name => name.toLowerCase()));
}

/**
 * The two attribution lines, author first. Books and songs are mostly stored as
 * "Work - Author", so those are swapped unless the first part is a known author.
 * Films, TV and games stay as they are: their second name is usually a character.
 */
export function attributionLines({ source, category }, knownAuthors) {
  const { primary, secondary } = splitSource(source);
  const dashed = /^\s+[-—–]\s/.test((source || "").trim().slice(primary.length));
  const known = name => knownAuthors.has(name.toLowerCase());
  const workFirst = dashed && (category === "Book" || category === "Music") && (!known(primary) || known(secondary));
  return workFirst ? { top: secondary, under: primary } : { top: primary, under: secondary };
}

// Same lazy chunk the lookup uses. Without it (offline, never loaded) only the
// check for an author-first source is lost.
const loadAuthorNames = () => withDeadline(import("../data/localQuotes"), SHARE_IMAGE_ASSET_TIMEOUT_MS).then(m => authorNames(m.default)).catch(() => new Set());

function wrapText(ctx, text, maxW) {
  const words = (text || "").split(" ");
  const lines = [];
  let cur = "";
  for (const word of words) {
    const test = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = word;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export async function generateShareImage(q, styleName = "classic") {
  const theme = IMAGE_STYLES[styleName] || IMAGE_STYLES.classic;
  const W = 1080, PAD = 72;
  const MIN_H = 1080;

  // Canvas text doesn't wait for a font to load, and nothing else on the page uses
  // Playfair, so ask for the exact faces or the first image comes out in Georgia.
  // A font that doesn't arrive in time is drawn in the fallback instead.
  await withDeadline(Promise.all([
    "italic 48px 'Playfair Display'", "bold 48px 'Playfair Display'", "500 40px 'Satoshi'", "400 32px 'Satoshi'",
  ].map(f => document.fonts.load(f).catch(() => {}))).then(() => document.fonts.ready), SHARE_IMAGE_ASSET_TIMEOUT_MS).catch(() => {});

  // Use an offscreen canvas to measure text before deciding final height
  const measure = document.createElement("canvas");
  measure.width = W;
  measure.height = 1;
  const mCtx = measure.getContext("2d");

  const accentBarW = 5;
  const textX = PAD + accentBarW + 28;
  const textMaxW = W - PAD - 8 - textX;

  // Adaptive font size — short quotes get larger text
  const textLen = (q.text || "").length;
  const fontSize = textLen < 50 ? 64 : textLen < 100 ? 54 : textLen < 200 ? 48 : 42;
  const lineH = Math.round(fontSize * 1.48);

  // Measure quote lines
  mCtx.font = `italic ${fontSize}px 'Playfair Display', Georgia, serif`;
  const lines = wrapText(mCtx, q.text, textMaxW);
  const blockH = lines.length * lineH;

  // Measure attribution lines
  const { top, under } = attributionLines(q, await loadAuthorNames());
  mCtx.font = TOP_FONT;
  const topLines = wrapText(mCtx, top, textMaxW);
  mCtx.font = UNDER_FONT;
  const underLines = wrapText(mCtx, under, textMaxW);
  const attrBlockH = topLines.length * TOP_LINE_H + underLines.length * UNDER_LINE_H;

  // Calculate required height: top padding + quote mark area + quote + gap + attribution + gap + branding + bottom padding
  const quoteMarkSpace = 180;
  const gapAfterQuote = Math.max(40, Math.round((MIN_H - blockH) * 0.06));
  const brandingH = 50;
  const bottomPad = PAD + 12;
  const contentH = quoteMarkSpace + blockH + gapAfterQuote + attrBlockH + brandingH + bottomPad;
  const H = Math.max(MIN_H, PAD + contentH + PAD);

  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);

  // Background
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, W, H);

  // Rounded border
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1.5;
  const bi = 32;
  const br = 14;
  ctx.beginPath();
  ctx.roundRect(bi, bi, W - bi * 2, H - bi * 2, br);
  ctx.stroke();

  // Opening quote mark
  ctx.fillStyle = theme.quoteMark;
  ctx.font = `bold 280px 'Playfair Display', Georgia, serif`;
  ctx.textAlign = "left";
  ctx.fillText("\u201C", PAD - 10, PAD + 220);

  // Vertically center content within available space, with a minimum top offset
  const totalContentH = blockH + gapAfterQuote + attrBlockH;
  const availableH = H - PAD - quoteMarkSpace - brandingH - bottomPad - PAD;
  const verticalOffset = Math.max(0, (availableH - totalContentH) / 2);
  const textStartY = Math.round(PAD + quoteMarkSpace + verticalOffset + lineH);

  // Draw quote text
  ctx.fillStyle = theme.text;
  ctx.font = `italic ${fontSize}px 'Playfair Display', Georgia, serif`;
  ctx.textAlign = "left";
  lines.forEach((line, i) => {
    ctx.fillText(line, textX, textStartY + i * lineH);
  });

  // Draw attribution (wrapped)
  const attrStartY = textStartY + blockH + gapAfterQuote;
  ctx.fillStyle = theme.text;
  ctx.font = TOP_FONT;
  topLines.forEach((line, i) => {
    ctx.fillText(line, textX, attrStartY + i * TOP_LINE_H);
  });
  ctx.fillStyle = theme.attr;
  ctx.font = UNDER_FONT;
  const underStartY = attrStartY + topLines.length * TOP_LINE_H - 4;
  underLines.forEach((line, i) => {
    ctx.fillText(line, textX, underStartY + i * UNDER_LINE_H);
  });

  // Left accent bar alongside quote text
  const barTop = textStartY - lineH + 10;
  const barBottom = textStartY + blockH - lineH + 12;
  ctx.fillStyle = theme.accent;
  ctx.beginPath();
  ctx.roundRect(PAD + 4, barTop, accentBarW, barBottom - barTop, accentBarW / 2);
  ctx.fill();

  drawBranding(ctx, W, H, PAD, theme.brandColor);

  return new Promise((resolve, reject) => {
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error("Canvas export failed"))), "image/png");
  });
}

function drawLogo(ctx, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 32, size / 32);
  ctx.fillStyle = color;
  ctx.fill(new Path2D(LOGO_BUBBLE_PATH), "evenodd");
  ctx.globalAlpha = LOGO_FLAP_OPACITY;
  ctx.fill(new Path2D(LOGO_FLAP_PATH));
  ctx.restore();
}

function drawBranding(ctx, W, H, PAD, color) {
  const brandY = H - PAD - 12;
  const fontSize = 22;
  const iconSize = 26;

  ctx.fillStyle = color;
  ctx.font = `700 ${fontSize}px 'Playfair Display', Georgia, serif`;
  ctx.textAlign = "right";
  const textW = ctx.measureText("Commonplace").width;
  const textX = W - PAD - 8;
  ctx.fillText("Commonplace", textX, brandY);

  const iconX = textX - textW - iconSize - 8;
  const iconY = brandY - iconSize + 4;
  drawLogo(ctx, iconX, iconY, iconSize, color);
}
