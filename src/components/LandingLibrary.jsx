import { useState } from "react";
import CategoryTag from "./CategoryTag";
import { LP, libraryStyles as S, tagStyles } from "./inputPhaseStyles";
import { getCatColor } from "../data/constants";
import { SCRAPS, SAMPLE_COLLECTIONS } from "../data/landing";
import { pluralize } from "../utils/helpers";

const ALL_QUOTES = "All quotes";
const MAX_ROWS = 6;
const everyIndex = SCRAPS.map((_, i) => i);
const collections = [[ALL_QUOTES, everyIndex], ...Object.entries(SAMPLE_COLLECTIONS)];

const picked = (on) => ({ background: on ? LP.yellow : "transparent" });

// A small working copy of the library: pick a collection or a category
export default function LandingLibrary() {
  const [collection, setCollection] = useState(ALL_QUOTES);
  const [category, setCategory] = useState("All");
  // Rows only slide in once someone has clicked, not on page load
  const [touched, setTouched] = useState(false);

  const inCollection = collections.find(([name]) => name === collection)[1];
  const categories = ["All", ...new Set(inCollection.map(i => SCRAPS[i].category))];
  const rows = inCollection.filter(i => category === "All" || SCRAPS[i].category === category).slice(0, MAX_ROWS);

  const show = (nextCollection, nextCategory) => {
    setCollection(nextCollection);
    setCategory(nextCategory);
    setTouched(true);
  };

  return (
    <div style={S.frame}>
      <div style={S.bar} aria-live="polite">
        <span style={S.barTitle}>{collection}</span>
        <span style={S.barCount}>{pluralize(inCollection.length, "quote")}</span>
      </div>
      <div style={S.body}>
        <div className="lp-side" style={S.side}>
          <p style={S.sideTitle}>Collections</p>
          <div style={S.sideList}>
            {collections.map(([name, items]) => (
              <button key={name} type="button" aria-pressed={name === collection} style={{ ...S.collection, ...picked(name === collection) }} onClick={() => show(name, "All")}>
                <span>{name}</span><b>{items.length}</b>
              </button>
            ))}
          </div>
        </div>
        <div style={S.main}>
          <div className="lp-pills" style={S.pills}>
            {categories.map(name => (
              <button key={name} type="button" aria-pressed={name === category} style={{ ...S.pill, ...picked(name === category) }} onClick={() => show(collection, name)}>
                {name !== "All" && <span aria-hidden="true" style={{ ...tagStyles.dot, background: getCatColor(name, []).text }} />}
                {name}
              </button>
            ))}
          </div>
          <div className="lp-list">
            {rows.map((i, n) => (
              <div key={`${collection}-${category}-${i}`} className={touched ? "lp-row lp-row-in" : "lp-row"} style={{ ...S.row, "--d": `${n * 0.04}s` }}>
                <span style={S.rowQuote}>{SCRAPS[i].quote}</span>
                <span style={S.rowSource}>{SCRAPS[i].source}</span>
                <CategoryTag category={SCRAPS[i].category} style={S.rowTag} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
