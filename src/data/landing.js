// Sample quotes for the landing page: the nine scraps that tidy themselves in
// the hero (ScrapDesk) and the clickable library preview (LandingLibrary).
//
// `raw` is the messy version, `look` picks its paper (see scrapLooks in
// inputPhaseStyles.js). `desk` is where the scrap lies on the messy desk on
// wide screens: x in % of the desk's width, y in px, rotation in degrees.
// `phone` is the same for phones, which only show the scraps that have one.
export const SCRAPS = [
  { raw: "not all those who wander are lost!!", quote: "“Not all those who wander are lost.”", source: "J.R.R. Tolkien", category: "Book", look: "yellowNote", desk: [2, 24, -7], phone: [0, 6] },
  { raw: "to infinity and beyond", quote: "“To infinity and beyond!”", source: "Toy Story", category: "Film", look: "textMessage", desk: [37, 0, 5], phone: [49, 0] },
  { raw: "HIGHLIGHT (YELLOW) LOC 412: We tell ourselves stories in order to live.", quote: "“We tell ourselves stories in order to live.”", source: "Joan Didion", category: "Book", look: "highlight", desk: [66, 30, -3], phone: [5, 172] },
  { raw: "the only thing we have to fear is fear itself -FDR??", quote: "“The only thing we have to fear is fear itself.”", source: "Franklin D. Roosevelt", category: "Speech", look: "pinkNote", desk: [11, 195, 8], phone: [50, 158] },
  { raw: "winter is coming..........", quote: "“Winter is coming.”", source: "Game of Thrones", category: "TV", look: "darkNote", desk: [44, 183, -9] },
  { raw: "ITEM 003 GET BUSY LIVING OR GET BUSY DYING **NO SOURCE**", quote: "“Get busy living, or get busy dying.”", source: "The Shawshank Redemption", category: "Film", look: "receipt", desk: [69, 218, 6], phone: [0, 336] },
  { raw: "unexamined life = not worth living?", quote: "“The unexamined life is not worth living.”", source: "Socrates", category: "Philosophical", look: "greenNote", desk: [0, 389, 4], phone: [47, 330] },
  { raw: "war never changes", quote: "“War never changes.”", source: "Fallout", category: "Game", look: "orangeNote", desk: [33, 378, -5] },
  { raw: "tell me, what is it you plan to do with your one wild and precious life", quote: "“Tell me, what is it you plan to do with your one wild and precious life?”", source: "Mary Oliver", category: "Poetic", look: "bookPage", desk: [64, 401, 7] },
];

// Sample collections in the library preview, as indexes into SCRAPS
export const SAMPLE_COLLECTIONS = {
  "Wedding toast": [0, 1, 8],
  "Hard days": [3, 5, 6, 0],
  "Film night": [1, 5],
};

// The strip of things you can bring in: [label, look]
export const IMPORT_SCRAPS = [
  ["Kindle highlights", "serif", "white"],
  ["Readwise export", "sans", "yellow"],
  ["Notion page", "sans", "white"],
  ["that one text to yourself", "sans", "green"],
  ["quotes.csv", "mono", "white"],
  ["a web page", "sans", "pink"],
  ["sticky note", "hand", "yellow"],
  ["notes.md", "mono", "white"],
  ["book_notes_FINAL.txt", "mono", "pink"],
];
