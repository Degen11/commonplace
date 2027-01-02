import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { ArrowRight, Plus } from "lucide-react";
import { API_HEADERS } from "../utils/api";
import { FAQ_ITEMS } from "../data/faq";
import { IMPORT_SCRAPS } from "../data/landing";
import Logo from "./Logo";
import Wordmark from "./Wordmark";
import PasteBox from "./PasteBox";
import ScrapDesk from "./ScrapDesk";
import LandingLibrary from "./LandingLibrary";
import { LandingFooter } from "./Footer";
import { HP, LP, stripLook } from "./inputPhaseStyles";

const HEADLINE = ["You", "saved", "it", "somewhere."];

const STOPS = [
  { title: "3,700+ known quotes", text: "Built in, so a match is instant.", result: "Not this one" },
  { title: "Wikiquote and Open Library", text: "A quick look through the public shelves.", result: "Still nothing" },
  { title: "An educated guess", text: "AI reads whatever is left and works out who said it.", result: "Simone Weil" },
];

// The three share-image styles, last one on top
const PICTURES = [
  { quote: "“Winter is coming.”", source: "Game of Thrones", className: "lp-fan-left", paper: { background: "#FDFAF3", color: "#14181F" }, rule: "#1B4F8A" },
  { quote: "“War never changes.”", source: "Fallout", className: "lp-fan-right", paper: { background: "#FFFFFF", color: "#14181F" }, rule: "#14181F" },
  { quote: "“We tell ourselves stories in order to live.”", source: "Joan Didion", paper: { background: "#14181F", color: "#F1EEE6" }, rule: "#A5CEF2" },
];

const FORMATS = ["CSV", "Markdown", "Anki", "JSON", "Notion", "Text"];

// How far the entrance has got when this page mounts. The prerendered page
// starts it before React loads, so the words and scraps React puts in its
// place pick up from there instead of starting over. Once the cover is gone
// only a few words are still settling, and a huge value skips to the end.
function introElapsed() {
  if (!document.documentElement.classList.contains("cp-intro")) return "0s";
  const cover = document.getElementById("cp-intro");
  if (!cover) return "99s";
  return `${Math.round(cover.getAnimations?.()[0]?.currentTime ?? 0)}ms`;
}

export default function InputPhase({ rawInput, setInputTab, ...pasteProps }) {
  const [paused, setPaused] = useState(false);
  const [elapsed] = useState(introElapsed);
  const textareaRef = useRef(null);
  const topRef = useRef(null);

  // Pre-warm the /api/identify serverless function on first keystroke.
  // The rejected request still causes the function to initialize (cold-start eliminated).
  const prewarmedRef = useRef(false);
  useEffect(() => {
    if (!rawInput.trim() || prewarmedRef.current) return;
    prewarmedRef.current = true;
    const schedule = window.requestIdleCallback ?? ((cb) => setTimeout(cb, 200));
    schedule(() => {
      fetch("/api/identify", {
        method: "POST",
        headers: API_HEADERS,
        body: JSON.stringify({ items: [] }),
      }).catch(() => {});
    });
  }, [rawInput]);

  const focusPaste = () => {
    setInputTab("paste");
    // After the paste tab has rendered, if Import was open
    requestAnimationFrame(() => textareaRef.current?.focus({ preventScroll: true }));
  };
  const backToTop = () => {
    topRef.current?.scrollIntoView();
    focusPaste();
  };

  return (
    <div className="lp" data-paused={paused} style={{ ...HP.page, "--lp-t": elapsed, "--cp-accent": LP.ink }}>
      {/* No entrance styles here beyond the .cp-intro ones: this is part of the
          prerendered first paint, and React swaps it for an identical copy. */}
      <section ref={topRef} style={HP.hero}>
        <nav aria-label="On this page" style={HP.nav}>
          <motion.div layoutId="app-logo" style={HP.navBrand} transition={{ type: "spring", stiffness: 350, damping: 30, mass: 0.8 }}>
            <Logo size={32} color={LP.ink} />
            <Wordmark height={20} color={LP.ink} />
          </motion.div>
          <div className="lp-nav-links" style={{ display: "flex", gap: 28 }}>
            <a className="lp-link" href="#sources" style={HP.navLink}>How it finds them</a>
            <a className="lp-link" href="#library" style={HP.navLink}>Your library</a>
            <a className="lp-link" href="#faq" style={HP.navLink}>Questions</a>
          </div>
        </nav>

        <div style={HP.heroSplit}>
          <div style={HP.heroCopy}>
            <h1 className="lp-headline" style={HP.headline}>
              {HEADLINE.map((word, i) => (
                <span key={word}>
                  <span style={HP.headlineWord}>
                    <span className="lp-word" style={{ ...HP.headlineInner, "--d": `${i * 0.06}s` }}>{word}</span>
                  </span>{" "}
                </span>
              ))}
            </h1>
            <p className="lp-hero-text" style={HP.heroSub}>
              Commonplace is a free quote organizer. Paste in everything you&rsquo;ve scribbled, highlighted and texted
              yourself. It works out who said it and files it where you&rsquo;ll find it.
            </p>
            <PasteBox
              {...pasteProps}
              rawInput={rawInput}
              setInputTab={setInputTab}
              textareaRef={textareaRef}
              onEmptySubmit={focusPaste}
            />
            <p className="lp-hero-text" style={HP.heroFinePrint}>
              Free, no account. Your library lives in your browser, with an anonymous cloud backup. Quotes we can&rsquo;t
              match go to AI to find the source.
            </p>
          </div>
          <div style={HP.heroDesk}>
            <ScrapDesk paused={paused} onPausedChange={setPaused} />
          </div>
        </div>
      </section>

      <section aria-label="Places you can import from" className="lp-loop" style={HP.strip}>
        <div className="lp-feed" style={HP.stripTrack}>
          {[false, true].map(copy => (
            <span key={String(copy)} aria-hidden={copy || undefined} style={{ display: "inline-flex" }}>
              {IMPORT_SCRAPS.map(([label, font, fill], i) => <span key={label} style={stripLook(font, fill, i)}>{label}</span>)}
            </span>
          ))}
        </div>
      </section>

      <section id="sources" className="lp-loop" style={HP.sources}>
        <div style={HP.sectionHead}>
          <h2 style={{ ...HP.h2, flex: "1 1 560px", maxWidth: 860 }}>Three places to look before it gives up.</h2>
          <p style={HP.sectionIntro}>Most well-known lines match straight away. The rest keep going down the line. If it&rsquo;s only a guess, it&rsquo;s marked as one.</p>
        </div>
        <div aria-hidden="true" className="lp-ride">
          <div className="lp-slip" style={HP.slip}>&ldquo;attention is the rarest and purest form of generosity&rdquo;</div>
        </div>
        <div className="lp-stops">
          {STOPS.map((stop, i) => (
            <div key={stop.title} className={`lp-stop-${i + 1}`} style={HP.stop}>
              <h3 style={HP.stopTitle}>{stop.title}</h3>
              <p style={HP.stopText}>{stop.text}</p>
              <p style={HP.stopResult}>{stop.result}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="library" style={HP.library}>
        <div style={HP.sectionHead}>
          <h2 style={{ ...HP.h2, flex: "1 1 520px" }}>A library you&rsquo;ll open again.</h2>
          <p style={HP.sectionIntro}>Search it, sort it and favorite the good ones. Group quotes by hand, or let Smart group sort them by theme.</p>
        </div>
        <LandingLibrary />
      </section>

      <section aria-label="What you can do with your quotes" className="lp-loop" style={HP.features}>
        <div style={{ ...HP.feature, ...HP.featurePicture }}>
          <div aria-hidden="true" style={HP.pictures}>
            {PICTURES.map(p => (
              <div key={p.source} className={p.className} style={{ ...HP.picture, ...p.paper }}>
                <span style={{ ...HP.pictureQuote, borderLeftColor: p.rule }}>{p.quote}</span>
                <span style={HP.pictureSource}>{p.source}</span>
              </div>
            ))}
          </div>
          <div>
            <h3 style={HP.featureTitle}>Make it a picture</h3>
            <p style={HP.featureText}>Three styles, ready to post or send. Or share a whole collection as a page that stays up for 30 days.</p>
          </div>
        </div>
        <div style={HP.featureStack}>
          <div style={{ ...HP.feature, ...HP.featureRow, background: LP.pink }}>
            <div style={HP.featureCopy}>
              <h3 style={HP.featureTitle}>Lose the duplicates</h3>
              <p style={HP.featureText}>Saved it twice? Commonplace finds the pair and suggests which one to keep.</p>
            </div>
            <div aria-hidden="true" style={HP.dupes}>
              <div style={{ ...HP.dupe, top: 8, background: LP.paper }}><b>to infinity and beyond</b><br />Toy Story</div>
              <div className="lp-over" style={{ ...HP.dupe, top: 48, background: LP.yellow }}><b>&ldquo;To infinity and beyond!&rdquo;</b><br />Toy Story<span style={HP.dupeKeep}>Keep</span></div>
            </div>
          </div>
          <div style={{ ...HP.feature, ...HP.featureRow, background: LP.green }}>
            <div style={HP.featureCopy}>
              <h3 style={HP.featureTitle}>Take it anywhere</h3>
              <p style={HP.featureText}>Export a collection or the lot. Markdown opens in Obsidian, and a formatted copy pastes into Notion.</p>
            </div>
            <div aria-hidden="true" style={HP.formats}>
              {FORMATS.map((f, i) => <div key={f} className="lp-hop" style={{ ...HP.format, "--d": `${i * 0.18}s` }}>{f}</div>)}
            </div>
          </div>
        </div>
      </section>

      {/* Same content as the FAQPage JSON-LD in index.html (src/data/faq.js) */}
      <section id="faq" className="lp-on-dark" style={HP.faq}>
        <div style={HP.faqHead}><h2 style={HP.h2}>Good questions.</h2></div>
        <div style={HP.faqList}>
          {FAQ_ITEMS.map((item, i) => (
            <details key={item.q} open={i === 0} style={HP.faqItem}>
              <summary style={HP.faqQuestion}>
                {item.q}
                <Plus size={22} strokeWidth={2.5} aria-hidden="true" />
              </summary>
              <p style={HP.faqAnswer}>{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section aria-label="Get started" style={HP.closing}>
        <h2 style={HP.closingTitle}>Go find that note.</h2>
        <button type="button" className="lp-press" style={HP.closingButton} onClick={backToTop}>
          Organize my quotes <ArrowRight size={20} strokeWidth={2.5} aria-hidden="true" />
        </button>
      </section>

      <LandingFooter />
    </div>
  );
}
