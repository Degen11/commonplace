export function parseCSVLine(line) {
  const fields = [];
  let cur = "", inQuote = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuote && line[i + 1] === '"') { cur += '"'; i++; }
      else { inQuote = !inQuote; }
    } else if (ch === "," && !inQuote) { fields.push(cur.trim()); cur = ""; }
    else { cur += ch; }
  }
  fields.push(cur.trim());
  return fields;
}

/**
 * Split a CSV file into rows of fields. A quoted field can hold line breaks,
 * so the file can't just be split on them. Blank rows are left out.
 */
export function parseCSVRows(content) {
  const rows = [];
  let row = [], cur = "", inQuote = false;
  const endField = () => { row.push(cur.trim()); cur = ""; };
  const endRow = () => { endField(); if (row.some(Boolean)) rows.push(row); row = []; };
  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    if (inQuote) {
      if (ch !== '"') cur += ch;
      else if (content[i + 1] === '"') { cur += '"'; i++; }
      else inQuote = false;
    }
    // Only a quote mark that starts a field wraps it; one inside is just text
    else if (ch === '"' && !cur.trim()) { inQuote = true; cur = ""; }
    else if (ch === ",") endField();
    else if (ch === "\n") endRow();
    else if (ch !== "\r") cur += ch;
  }
  // A quote that never closes would swallow the rest of the file
  if (inQuote) return content.split(/\r?\n/).filter(l => l.trim()).map(parseCSVLine);
  endRow();
  return rows;
}

export function parseKindleClippings(content) {
  const clips = content.split("==========").filter(c => c.trim());
  const results = [];

  for (const clip of clips) {
    const lines = clip.trim().split("\n").map(l => l.trim());
    if (lines.length < 3) continue;

    const titleLine = lines[0];
    const metaLine = lines[1] || "";
    // Skip notes — only keep highlights
    if (metaLine.toLowerCase().includes("your note")) continue;

    const textLines = lines.slice(2).filter(Boolean);
    const text = textLines.join(" ").trim();
    if (!text || text.length < 3) continue;

    const match = titleLine.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
    let hint;
    if (match) {
      const title = match[1].trim();
      const rawAuthor = match[2].trim();
      // Kindle stores author as "Last, First" — flip it
      const parts = rawAuthor.split(",").map(p => p.trim());
      const author = parts.length === 2 ? `${parts[1]} ${parts[0]}` : rawAuthor;
      hint = `${title} - ${author}`;
    } else {
      hint = titleLine.trim();
    }

    results.push({ text, hint });
  }

  return results;
}

const str = (v) => (typeof v === "string" ? v.trim() : "");
const CONFIDENCES = new Set(["high", "medium", "low"]);

/**
 * Read a backup made by exportJSON, or return null if the file is something
 * else. Its quotes are already identified, so they go straight back into the
 * library instead of through the AI again.
 */
export function parseBackup(content) {
  let data;
  try { data = JSON.parse(content); } catch { return null; }
  const isOurs = Array.isArray(data?.quotes) && data.quotes.length > 0 && data.quotes.every(q =>
    str(q?.id) && typeof q.text === "string" && typeof q.source === "string" && typeof q.category === "string" && "favorite" in q);
  if (!isOurs) return null;
  return {
    quotes: data.quotes.filter(q => q.text.trim()).map(q => ({
      id: q.id,
      text: q.text,
      source: q.source,
      category: q.category,
      confidence: CONFIDENCES.has(q.confidence) ? q.confidence : "low",
      favorite: q.favorite === true,
    })),
    collections: (Array.isArray(data.collections) ? data.collections : [])
      .filter(c => str(c?.id) && str(c.name) && Array.isArray(c.quoteIds))
      .map(c => ({ id: c.id, name: c.name, quoteIds: c.quoteIds.filter(id => typeof id === "string"), ...(str(c.icon) ? { icon: c.icon } : {}) })),
  };
}

export function parseJSONQuotes(content) {
  try {
    const data = JSON.parse(content);
    const arr = Array.isArray(data)
      ? data
      : (data.quotes || data.highlights || data.entries || data.items || data.data || []);
    if (!Array.isArray(arr) || arr.length === 0) return { entries: [], collections: [] };

    const entries = arr.map(item => {
      if (typeof item === "string") return { text: item.trim(), hint: null };
      if (!item || typeof item !== "object") return null;
      const text = str(item.text) || str(item.quote) || str(item.content) || str(item.highlight) || str(item.passage);
      if (!text) return null;
      const source = str(item.source);
      const author = str(item.author) || str(item.by);
      const title = str(item.title) || str(item.book) || str(item.work);
      const hint = source || (title && author ? `${title} - ${author}` : title || author) || null;
      return { text, hint, id: item.id || null };
    }).filter(Boolean);

    // Extract collections if present (Commonplace export format)
    let collections = [];
    if (!Array.isArray(data) && Array.isArray(data.collections)) {
      collections = data.collections.filter(c =>
        c && typeof c.id === "string" && typeof c.name === "string" && Array.isArray(c.quoteIds)
      );
    }

    return { entries, collections };
  } catch {
    return { entries: [], collections: [] };
  }
}

const ATTRIBUTION = /^[—\-~–]\s*/;
const MAX_ATTRIBUTION_CHARS = 120;
// "— *Source* ⭐ — *Collections*", as exportMD writes it, or a plain "— Source"
const readAttribution = (line) => {
  const rest = line.replace(ATTRIBUTION, "").trim();
  return rest.match(/^\*(.+?)\*/)?.[1] || rest;
};

export function parseMarkdownQuotes(content) {
  const results = [];
  let quoteLines = [];
  // Our own export also lists sayings as "- text — source". In anyone else's
  // file a list could be anything, so there only blockquotes count.
  const isOurExport = /^\uFEFF?\s*# Commonplace Export/.test(content);

  const endQuote = (nextLine = "") => {
    if (quoteLines.length === 0) return false;
    const last = quoteLines.at(-1);
    let hint = null, usedNextLine = false;
    if (quoteLines.length > 1 && ATTRIBUTION.test(last) && last.length <= MAX_ATTRIBUTION_CHARS) {
      hint = readAttribution(quoteLines.pop());
    } else if (ATTRIBUTION.test(nextLine)) {
      hint = readAttribution(nextLine);
      usedNextLine = true;
    }
    const text = quoteLines.join(" ").trim();
    if (text) results.push({ text, hint });
    quoteLines = [];
    return usedNextLine;
  };

  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (trimmed.startsWith("> ") || trimmed === ">") {
      const text = trimmed.slice(1).trim();
      if (text) quoteLines.push(text);
      continue;
    }
    if (endQuote(trimmed)) continue;
    if (isOurExport && trimmed.startsWith("- ")) {
      results.push({ text: trimmed.slice(2).replace(/ \u2B50(?: \u2014 \*.+\*)?$| \u2014 \*[^*]+\*$/, ""), hint: null });
    }
  }
  endQuote();

  return results;
}

export function parseNotionCSV(content) {
  const [headerRow, ...rows] = parseCSVRows(content);
  if (rows.length === 0) return [];

  const headers = headerRow.map(h => h.toLowerCase());

  // Notion databases often export with "Name" as the primary column
  // Look for quote-like columns first, then fall back to "name"
  const textCols = ["quote", "text", "content", "highlight", "passage", "name"];
  const textIdx = textCols.reduce((found, key) => found >= 0 ? found : headers.indexOf(key), -1);
  if (textIdx < 0) return [];

  const sourceCols = ["source", "author", "by", "attribution"];
  const sourceIdx = sourceCols.reduce((found, key) => found >= 0 ? found : headers.indexOf(key), -1);

  const titleCols = ["title", "book", "work", "film", "movie"];
  const titleIdx = titleCols.reduce((found, key) => found >= 0 ? found : headers.indexOf(key), -1);

  const results = [];
  for (const fields of rows) {
    const text = fields[textIdx]?.trim();
    if (!text) continue;

    const source = sourceIdx >= 0 ? fields[sourceIdx]?.trim() : null;
    const title = titleIdx >= 0 ? fields[titleIdx]?.trim() : null;

    let hint = null;
    if (source && title) hint = `${title} - ${source}`;
    else if (title) hint = title;
    else if (source) hint = source;

    results.push({ text, hint });
  }

  return results;
}

export function parseReadwiseCSV(content) {
  const [headerRow, ...rows] = parseCSVRows(content);
  if (rows.length === 0) return [];

  const headers = headerRow.map(h => h.toLowerCase());

  const highlightIdx = headers.indexOf("highlight");
  // Prefer "book title" over generic "title", same for author
  const titleCols = ["book title", "title"];
  const titleIdx = titleCols.reduce((found, key) => found >= 0 ? found : headers.indexOf(key), -1);
  const authorCols = ["book author", "author"];
  const authorIdx = authorCols.reduce((found, key) => found >= 0 ? found : headers.indexOf(key), -1);

  if (highlightIdx < 0) return [];

  const results = [];
  for (const fields of rows) {
    const text = fields[highlightIdx]?.trim();
    if (!text) continue;

    const title = titleIdx >= 0 ? fields[titleIdx]?.trim() : null;
    const author = authorIdx >= 0 ? fields[authorIdx]?.trim() : null;

    let hint = null;
    if (title && author) hint = `${title} - ${author}`;
    else if (title) hint = title;
    else if (author) hint = author;

    results.push({ text, hint });
  }

  return results;
}
