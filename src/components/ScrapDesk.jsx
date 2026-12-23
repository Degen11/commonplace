import { useEffect, useState } from "react";
import CategoryTag from "./CategoryTag";
import { deskStyles, scrapLooks } from "./inputPhaseStyles";
import { SCRAPS } from "../data/landing";

const MESSY_MS = 3400;
const TIDY_MS = 6000;

// translateX percentages are relative to the scrap itself, so positions given
// in % of the desk are divided by the scrap's share of it (see .lp-scrap).
const WIDE = { width: 32, column: 34, row: 206, perRow: 3 };
const PHONE = { width: 48.5, column: 51.5, row: 170, perRow: 2 };
const across = (percent, layout) => `${((percent / layout.width) * 100).toFixed(2)}%`;
const cell = (i, layout) => [
  across((i % layout.perRow) * layout.column, layout),
  `${Math.floor(i / layout.perRow) * layout.row}px`,
];

const placed = SCRAPS.map((scrap, i) => {
  const [x, y, turn] = scrap.desk;
  const [gx, gy] = cell(i, WIDE);
  const vars = { "--d": `${i * 0.05}s`, "--r": `${turn}deg`, "--x": across(x, WIDE), "--y": `${y}px`, "--gx": gx, "--gy": gy };
  if (scrap.phone) {
    const phoneIndex = SCRAPS.slice(0, i).filter(s => s.phone).length;
    const [pgx, pgy] = cell(phoneIndex, PHONE);
    Object.assign(vars, { "--px": across(scrap.phone[0], PHONE), "--py": `${scrap.phone[1]}px`, "--pgx": pgx, "--pgy": pgy });
  }
  return { ...scrap, vars };
});

// The hero's messy notes, which sort themselves into tidy cards and back
export default function ScrapDesk({ paused, onPausedChange }) {
  const [tidy, setTidy] = useState(false);

  useEffect(() => {
    if (paused || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    const t = setTimeout(() => setTidy(!tidy), tidy ? TIDY_MS : MESSY_MS);
    return () => clearTimeout(t);
  }, [tidy, paused]);

  return (
    <div>
      <div className="lp-desk" data-tidy={tidy} role="img" aria-label="Messy scraps of quotes sorting themselves into tidy cards, each with its source">
        {placed.map(s => (
          <div key={s.raw} className={s.phone ? "lp-scrap" : "lp-scrap lp-scrap-wide"} style={s.vars}>
            <div className="lp-scrap-raw" style={{ ...deskStyles.raw, ...scrapLooks[s.look] }}>{s.raw}</div>
            <div className="lp-scrap-clean" style={deskStyles.clean}>
              <span className="lp-scrap-quote">{s.quote}</span>
              <span style={deskStyles.meta}>
                <span>{s.source}</span>
                <CategoryTag category={s.category} />
              </span>
            </div>
          </div>
        ))}
      </div>
      <div style={deskStyles.controls}>
        <button type="button" style={deskStyles.control} onClick={() => setTidy(t => !t)}>{tidy ? "Mess it up again" : "Tidy up"}</button>
        <button type="button" style={deskStyles.control} onClick={() => onPausedChange(!paused)}>{paused ? "Play" : "Pause"}</button>
      </div>
    </div>
  );
}
