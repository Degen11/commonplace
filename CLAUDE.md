# CLAUDE.md

## Git commit identity

All commits in this repo — including ones made by Claude Code — must be authored as **degen11 `<hill.degen@gmail.com>`**. Run this once per clone/session before committing:

```bash
git config user.name "degen11"
git config user.email "hill.degen@gmail.com"
```

This is repo-local `git config` (not tracked by git, by design — a tracked file can't be allowed to silently override a contributor's identity), so it must be (re)applied in every fresh checkout or session container. Set it before making the first commit.

## Project overview

Commonplace is a quote collection organizer. Users paste messy text (or import files), and the app identifies sources and categories using a local database of 3,700+ quotes and Claude Haiku AI (`claude-haiku-5-5`) as a fallback. The result is a searchable, filterable, exportable collection. Live at [commonplace.pro](https://commonplace.pro).

## Tech stack

- **React 19** (no TypeScript — plain JSX/JS throughout)
- **React Compiler** (`babel-plugin-react-compiler` pinned at 1.0.0) — automatic memoization, wired up in `vite.config.js` via `@rolldown/plugin-babel` with `reactCompilerPreset` from `@vitejs/plugin-react`
- **Vite 8** (rolldown-based) — dev server and build
- **Zustand 5** — primary state management (`src/stores/quotesStore.js`)
- **TanStack React Query 5** — server state / sync mutations
- **TanStack React Virtual 3** — virtualized list rendering
- **motion 15** (Framer Motion successor) — animations via `motion/react`
- **@base-ui/react 1** — headless Dialog (`ModalShell`), Menu (`QuoteActions`, `ExportDropdown`, `BulkBar`, `ToolbarSection`, `HeaderControls`), Popover (`QuickAddBar`, `CollectionsSidebar`, `BulkBar`, `ToolbarSection`) — provides focus traps, dismiss behavior, and ARIA semantics
- **@dnd-kit** — drag-and-drop reordering (`@dnd-kit/core` 6 + `@dnd-kit/sortable` 10)
- **@use-gesture/react 10** — touch gesture bindings for `useSwipe` (`useLongPress` uses raw touch events; combine the two with `mergeHandlers()`, since spreading both onto one element drops the shared touch handlers)
- **react-modal-sheet 5** — mobile bottom sheet (`MobileSheet.jsx`)
- **Fuse.js 7** — fuzzy search
- **compromise 14** — NLP (proper noun detection in text formatting); lazy-loaded (~354KB) via `initNlp()` in `smartRestore.js` and split into its own `nlp` chunk
- **clsx 2** — conditional className composition
- **Zod 4** — API request validation (server-side, `api/_schemas.js`)
- **satori + @resvg/resvg-js** — share image generation (server-side SVG → PNG); resvg also powers `scripts/generate-icons.mjs`
- **sonner 2** — toast notifications
- **lucide-react** — icons
- **@supabase/supabase-js 2** — database client (server-side only)
- **@vercel/analytics + @vercel/speed-insights** — rendered in `App.jsx`
- **vite-plugin-pwa** — service worker / PWA manifest (precaches the app shell + icons, serves the shell only for `/` and `/c/:id` navigations but `globIgnores` the lazy `localQuotes`/`nlp`/`ResultsPhase` chunks, which are instead CacheFirst runtime-cached on first use; fonts are self-hosted under `public/fonts/` so they're precached like any other static asset, not runtime-cached from a third-party origin)
- **Vercel** — hosting + serverless functions
- **Vitest 5** — test runner (configured in `vite.config.js`)
- **ESLint 10** — flat config (`eslint.config.js`), React Compiler compatibility checks

## Architecture

### Directory layout

```
public/                       Static assets
  favicon.svg                 Source artwork for all app icons
  favicon.ico, *.png          Generated icons — regenerate via `npm run icons`, don't hand-edit
  fonts/                      Self-hosted Satoshi + Playfair Display + Caveat (subset) .woff2 files (see @font-face in styles.js)
  og-image.svg, og-image.png  Default share-card image — .png regenerated via `npm run og-image`, don't hand-edit
  privacy.html, terms.html    Static legal pages (served at /privacy, /terms via `cleanUrls` in vercel.json)
  404.html                    Real 404 page (Vercel serves it for unmatched paths; there's no catch-all rewrite)
  boot.js                     Render-blocking pre-paint script: saved theme class, hides the prerendered landing markup for returning visitors / share links, starts the landing entrance for everyone else
  robots.txt                  Crawler rules: public pages open to all, /api/ closed except what share pages need, AI-training crawlers kept off /c/ (sitemap.xml and llms.txt are generated at build time — see vite.config.js)

scripts/
  generate-icons.mjs          Renders favicon.svg → PNG/ICO app icons (uses @resvg/resvg-js)
  generate-og-image.mjs       Renders og-image.svg → og-image.png in the brand fonts from api/_fonts/ (uses @resvg/resvg-js)
  prerender.mjs               Post-build step of `npm run build`: renders the landing page into dist/index.html
  check-seo.mjs               Crawls dist/ without JavaScript (`npm run check:seo`, after a build; CI runs it): titles, canonicals, JSON-LD, links, word counts, sitemap, llms.txt
  check-migrations.sh         Applies supabase/migrations/*.sql twice to $DATABASE_URL and checks the end state (RLS on, no policies); run by the CI `migrations` job
  generate-wordmark.mjs       Traces "Commonplace" from Playfair Display Bold → wordmarkPath.js (uses opentype.js)

api/                          Vercel serverless functions (Node.js)
  _shared.js                  Supabase client, CORS, rate limiting, origin validation, withApiHandler middleware
  _schemas.js                 Zod schemas for all API endpoints
  identify.js                 POST — Claude Haiku (claude-haiku-5-5) quote identification; builds the prompt from structured `items`, returns its own `{ results }` (never the Anthropic envelope), and writes model answers to the quote cache only as medium-confidence leads
  sync.js                     GET/POST — device-based cloud sync via Supabase
  _shareData.js               Shared-collection lookup + featured-quote helpers (used by share, share-page, og)
  _fonts/                     TTF copies of the brand fonts (with fixed family names) for satori/resvg
  share.js                    GET/POST — public collection sharing (30-day expiry)
  share-page.js               GET /c/:id (via vercel.json rewrite) — app shell with per-collection title/description/OG tags and the quotes as plain HTML (in place of the landing markup, for agents without JS), noindex
  auto-group.js               POST — AI-powered thematic quote grouping
  lookup.js                   POST — external lookup (Wikiquote, Open Library, cache)
  fetch-url.js                POST — extract content from URLs
  og.js                       GET ?id=<shareId> — 1200×630 share card for a public collection (no free-text params)

src/
  main.jsx                    Entry point — QueryClient, createRoot, CSS injection in dev (prod inlines it)
  Root.jsx                    Provider tree + <App />, shared by main.jsx and prerender.jsx
  prerender.jsx               Build-time render of the landing page (see scripts/prerender.mjs)
  config.js                   All tunable constants (timeouts, limits, thresholds, localStorage keys)

  stores/
    quotesStore.js             Zustand store — quotes, collections, column order, deletion tombstones

  contexts/
    QuotesContext.jsx           Side-effects-only provider — share link decoding, cloud pull/push scheduling, storage toast
    ToastContext.jsx            Toast notification queue
    ResultsContext.jsx          Results-phase context — shared value provided by ResultsPhase to its subtree (TableView, CardItem, BulkBar) via useResultsContext

  components/
    App.jsx                    Root orchestrator — phase management, hook init (useProcessing, useQuoteActions, useTheme)
    ResultsPhase.jsx           Results phase — owns view prefs, edit state, keyboard shortcuts, sidebar, all results UI
    ResultsModals.jsx          All modal dialogs for results phase (shortcuts, share image, confirm clear/delete, dupe modal)
    NotificationBars.jsx       Status/notification bars (shared view, API errors, processing stats); also exports AttentionNotice, the quiet one-line attention/review notice rendered under the header title
    QuickAddBar.jsx            Inline quote add form with dupe detection
    InputPhase.jsx             Landing page — nav, hero, and the sections below it. Light only, in either theme
    PasteBox.jsx               The landing page's paste / import card (samples, file drop, formatting preview, Organize button)
    ScrapDesk.jsx              The hero's messy notes that sort themselves into tidy cards, with Tidy up / Pause
    LandingLibrary.jsx         Clickable sample library on the landing page
    CategoryTag.jsx            Landing page category tag: pale tint, ink text, colored dot
    CatDot.jsx                 The colored dot that marks a category everywhere (tags, pills, menus, chips)
    inputPhaseStyles.js        Landing page styles (`LP` palette, `HP`, and one object per landing component). Keyframes, hover and the phone layout are the `lp-*` classes in `baseCSS`
    *Styles.js                 One per component with its own styles: processingPhaseStyles, notificationBarsStyles, headerBarStyles, bulkBarStyles, tableViewStyles, toolbarSectionStyles, headerControlsStyles, collectionsSidebarStyles, dupeModalStyles, editFormStyles, shareImageModalStyles, collectionDupeModalStyles, deviceLinkModalStyles, emptyStateStyles, quoteActionsStyles, reviewModalStyles
    UrlImportPanel.jsx         URL import on the landing page's Import tab — fetch, then the preview modal (where the extraction mode is picked)
    ProcessingPhase.jsx        AI identification progress display (ring, per-phase subtitle, elapsed time + ETA on long jobs)
    TableView.jsx              Main table view with inline editing and drag-to-reorder. Column headers sort on click (again for default order) and reorder on drag; rows show Copy and favorite beside ··· on hover (`.row-quick`)
    CardItem.jsx               Card view — quote first, then source (split into two lines via `splitSource`), then category + actions; on phones category and work share the line under the author, with the actions beside both, and checkboxes stay hidden until selection mode (long-press)
    HeaderBar.jsx              Results header — logo, toolbar (sync pill, view toggle, export, solid "Add quotes" primary, overflow menu incl. theme), collection title + counts. On mobile: icon-only export/overflow, the title doubles as the collection switcher, and "Add quotes" is a floating button rendered by ResultsPhase
    HeaderControls.jsx         Shared header building blocks (theme/view toggles, overflow-menu items) composed by HeaderBar and MiniHeader
    TooltipLayer.jsx           Renders every .ui-tip/data-tip tooltip in one fixed-position portal (mounted in App)
    ThemeToggleButton.jsx      Icon-button theme toggle — its own file, so nothing importing it has to load Base UI
    MiniHeader.jsx             Sticky header on scroll. On phones: the collection title (still the switcher), search, export and ···; the sync pill only shows on an error
    BulkBar.jsx                Bulk actions — one row of ghost buttons: Category/Collection menus and a Source popover (apply via applyBulk overrides), Favorite/Copy/Re-identify, Delete. Favorite sets every selected quote (or unfavorites when all are), never flips a mix. Phones get ✕ + count, then Category, Collection, Favorite, Delete on one row
    EditForm.jsx               Full quote editor: takes the whole table row while editing (`inline`), or sits in the card
    FormatToggle.jsx           "Clean up formatting" switch, shared by the landing page and AddMorePanel (no Base UI, so the landing page stays light)
    InlineEditors.jsx          Click-to-edit source/category with autocomplete; also exports CategoryOption + catMenuRows, the two-column category menu shared with BulkBar
    CollectionsSidebar.jsx     Collection management sidebar — Collections list (+ / collapse in its header), then a Tools group (Smart group, Find duplicates); quote/source counts live in the results header, not here. Rows show export/rename/delete on hover; the mobile sheet and touch tablets get a ··· menu instead
    OnboardingModal.jsx        First-run 3-step walkthrough (the last step's tips differ on phones), shown on first arrival at results (not the landing page, nor a shared collection)
    QuoteActions.jsx           Shared action components (FavBtn, CopyBtn, and OverflowMenu, the one ··· menu for table rows and cards, with a tick list of collections)
    collectionIcons.js         Collection icon set + `getIcon`, shared by the sidebar and the ··· menu
    ConfidenceTag.jsx          Quiet dot + word beside a source for medium ("unverified") / low ("needs review") matches (high shows nothing)
    HighlightText.jsx          Search term highlighting in table/card views
    AddMorePanel.jsx           Panel for adding more quotes from results; opens in a MobileSheet on phones, inline or under the sticky header elsewhere
    AnimatedNumber.jsx         Animated number transitions
    ConfirmModal.jsx           Reusable confirmation dialog
    ModalShell.jsx             Shared modal wrapper — Base UI Dialog root/portal/backdrop boilerplate. On phones every dialog docks to the bottom edge (`.modal-wrap`/`.modal-popup` in `baseCSS`)
    EntryReviewModal.jsx       Pre-processing review of split entries before identification — only shown when there's something to review (15+ entries or a 400+ char line), or always if the user hasn't opted out (see `LS_SKIP_REVIEW`)
    CollectionDupeModal.jsx    Collection-level duplicate resolution; suggests the version that is a favorite, in collections, or has the fuller source
    ReviewModal.jsx            Steps through quotes that need a source or category, one at a time (opened from AttentionNotice and Stats). Its list of IDs is fixed on open
    DupeModal.jsx              Quote duplicate detection modal — tints the words that differ from the saved quote
    EmptyState.jsx             Empty state placeholder UI; an empty collection offers four of your own quotes to add
    ErrorBoundary.jsx          Top-level React error boundary
    SectionErrorBoundary.jsx   Section-scoped error boundary (`fallback`, `onError`; a code chunk that didn't download gets a Reload button)
    ResultsSkeleton.jsx        Placeholder for the results screen while its code or quotes load; also exports PlainTopBar
    SharedLinkScreen.jsx       What a shared link shows while it opens, and why it didn't (expired, not found, cut off, offline, unreachable)
    LoadingOverlay.jsx         Spinner over the page while a dialog's code loads
    ExportDropdown.jsx         Export format menu; inside a collection a switch picks that collection (default) or all quotes
    Footer.jsx                 App footer, and `LandingFooter`
    Logo.jsx                   Folded speech-bubble icon mark
    logoPaths.js               Logo mark geometry, shared by Logo.jsx and api/og.js (favicon.svg / og-image.svg carry copies)
    Wordmark.jsx               "Commonplace" wordmark — traced SVG path, not styled text (see wordmarkPath.js)
    MobileSheet.jsx            Mobile bottom sheet overlay
    ShareImageModal.jsx        Share image dialog — style picker with a preview that is the actual rendered PNG (each style rendered once), then share/download
    ShortcutsModal.jsx         Keyboard shortcuts reference
    StatsPanel.jsx             Collection statistics panel
    StatsOverlay.jsx           Stats panel in a ModalShell
    ScrollTopButton.jsx        Floating "back to top" button (fades in past ~600px scroll, bottom-left)
    SyncPill.jsx               Cloud sync status indicator — opens DeviceLinkModal on click
    DeviceLinkModal.jsx        Cloud-sync panel — backup status with Sync now, view/copy this device's code and link another device to the same synced data (opened from SyncPill)
    ToolbarSection.jsx         Reusable toolbar section wrapper (category pills, search, Base UI sort menu)
    UrlPreviewModal.jsx        URL content preview before import
    styles.js                  Design tokens (colors, fonts), baseCSS (global CSS string), shared bases (btnSm, btnXs, dupeChoice, SELECT_RESET, syncPillStyles, cardStyles) and the `styles` object for styles used by more than one component

  hooks/
    useProcessing.js           Core pipeline — local lookup → external lookup → AI batch identification
    useSync.js                 Cloud sync via TanStack Query mutations, exponential backoff
    useQuoteActions.js         Quote CRUD — delete, copy, re-identify, favorite
    useEditState.js            Edit mode, selected IDs, inline editing state
    useViewPreferences.js      Filtering, sorting, search, layout mode (persisted to localStorage)
    useKeyboardShortcuts.js    Global keyboard shortcuts (Esc cascade, Ctrl+A, etc.)
    useDndQuotes.js            Drag-and-drop state, sensors, and handlers for quote reordering/collection drops
    useInfiniteScroll.js       Pagination — 100 items per page via intersection observer
    useTheme.js                Dark/light/auto theme (CSS custom properties; follows system in auto mode, animates the toggle via the View Transitions API)
    useKeyboardInset.js        Publishes how much of the screen the on-screen keyboard covers as `--kb` (used by ModalShell so docked dialogs sit above it)
    useSwipe.js                Touch swipe gestures
    useLongPress.js            Mobile long-press for selection
    useToasts.js               Toast notification management (variants: info/success/error/loading; accepts an `extra` opts arg, e.g. `{ id }` to update a toast in place)
    useAnimatedNumber.js       Smooth number transition animations
    useLatestRef.js            Ref kept in sync with latest value (compiler-safe stale-closure helper)
    useWindowVirtualRows.js    TanStack window virtualizer → rows + spacer heights; the only "use no memo" in the codebase (see Known issues)

  data/
    constants.js               Categories, colors, confidence levels, example quotes, sanitization
    localQuotes.js             3,700+ curated quotes — lazy-loaded via dynamic import. Gives each entry a normalized key `k` (via `normalize()`; `t` stays as written, for display) and builds LOCAL_MAP, ENTRY_WORDSETS (Map<entry,Set<word>>) and WORD_INDEX (inverted word→entries map) from `k` at module init. Compare against `k`, never `t`
    faq.js                     Shared FAQ content — renders as a visible section on the landing page AND generates index.html's FAQPage JSON-LD at build time (see vite.config.js), so the two can't drift
    llmsTxt.js                 Builds /llms.txt (site summary for AI agents) from faq.js at build time
    landing.js                 Landing page sample data — the hero's notes (which the library preview reuses), sample collections, import strip

  utils/
    normalize.js               normalize() — the single text normalizer, imported by textFormatting.js, localQuotes.js and api/_shared.js
    identifyBatches.js         identifyInBatches — the one /api/identify batch loop (up to `API_BATCH_CONCURRENCY` = 3 batches in flight, results delivered in order, retry once, report failures), used by useProcessing and batch re-identify
    textFormatting.js          smartSplit, normalize (re-export), similarity + makeSimilarityKey/similarityFromKeys (keyed dupe detection), basicFormat, proper nouns
    parsers.js                 File parsing — Kindle highlights, Readwise, CSV, JSON, Markdown. `parseCSVRows` handles line breaks inside quoted fields (don't split a CSV on newlines); `parseBackup` recognizes our own JSON export
    quotes.js                  makeQuote factory, findDuplicateGroups, snapshotQuotes/restoreQuotes/snapshotMemberships/revertIdentity (every Undo), splitSource (display-only author/work split), isUnknownSource, needsReview, sourceCounts (distinct sources by name; used by the results header and stats)
    export.js                  Export generators — CSV, JSON, Markdown, plain text, Anki flashcards
    shareImage.js              Generate quote share images via Canvas (2x resolution). `attributionLines` puts the author above the work for books and songs, on the image only
    api.js                     apiRequest (use for all /api calls: headers, timeout, error message), fetchWithTimeout, shared API headers
    apiErrors.js               Human-readable API error descriptions
    storage.js                 loadFromStorage / saveToStorage — safe localStorage JSON read/write with validation
    helpers.js                 Shared utilities: pluralize, MOD_KEY (⌘ or Ctrl for shortcut hints), formatRelativeTime, groupBy, countBy, Set helpers (addToSet, removeFromSet, etc.)
    sync.js                    mergeByTimestamp, mergeTombstones, withoutDeleted, collectionStamp, touch — cloud/local/other-tab merge rules
    richTextKeys.js            Key constants for rich text handling
    uuid.js                    UUID v4 generation
    smartRestore.js            Smart session restore logic
    lazyLoad.js                importWithRetry (use for every `lazy()`: React remembers a rejected import for good), withDeadline, isChunkLoadError
    urlImport.js               fetchUrlPreview, normalizeUrl: the one way to pull text from a web page
    shareLinks.js              Public share URL helpers — getPublicShareId (/c/<id> or legacy #p=<id>), publicShareUrl; canNativeShare/nativeShare (Web Share API on touch devices); copyWithToast (every clipboard copy, success or error toast)

  **/__tests__/                Tests colocated with their modules (72 files, 803 tests; api/__tests__ and src/__tests__/boot.test.js included)
    components/                App, AddMorePanel, AttentionNotice, BulkBar, CardItem, CollectionDupeModal, CollectionsSidebar, DeviceLinkModal, DupeModal, EditForm, EmptyState, ExportDropdown, HeaderBar, HeaderControls, InputPhase,
                               MobileSheet, NotificationBars, ProcessingPhase, QuoteActions, ResultsPhase, ReviewModal, ShareImageModal, SyncPill, TableView, TooltipLayer, styles
    contexts/                  QuotesContext
    hooks/                     identifyBatch, lookupConfidence, processingDupes, processingErrors, processingRecovery, undoAndRaces, useDndQuotes, useEditState, useKeyboardInset, useKeyboardShortcuts,
                               useLongPress, useProcessing, useQuoteActions, useSync, useViewPreferences
    stores/                    quotesStore, quotesStoreCollections, quotesStoreReliability
    data/                      localQuotes
    utils/                     api, apiErrors, export, helpers, identifyBatches, parsers, quotes, shareImage, shareLinks, smartRestore, storage, sync, textFormatting, uuid
```

### App phases

The app has three phases managed by `App.jsx` via `setPhase()`:

1. **input** — `InputPhase.jsx` — paste text, import files, fetch URLs
2. **processing** — `ProcessingPhase.jsx` — progress bar while AI identifies quotes
3. **results** — `TableView.jsx` / `CardItem.jsx` — browse, edit, filter, export

Users can return to input to add more quotes (append mode).

### Data flow: quote identification

```
User input → smartSplit() → deduplicate against existing
  → localLookup() against 3,700+ local DB (lazy-loaded)
    → matched: added immediately
    → unmatched: POST /api/lookup (Wikiquote, Open Library, server cache)
      (20 entries per request, one LOOKUP_TIMEOUT_MS for all of them)
      → still unmatched: POST /api/identify in batches of up to 10 (API_BATCH_SIZE) and 8,000 characters (API_BATCH_CHARS)
        → /api/identify caches its own results in Supabase as "medium" leads only (never overwrites a high-confidence row)
  → duplicate detection (similarity > 0.55 threshold) → DupeModal
  → quotes added to store → localStorage persist (300ms debounce) → Supabase sync (2s debounce)
```

## State management

**Zustand store** (`src/stores/quotesStore.js`) is the single source of truth for:
- `quotes[]`, `customCats[]`, `collections[]`, `columnOrder[]`
- `activeCollectionId`, `isSharedView`
- Sync state: `syncStatus`, `lastSynced`, `initialLoading`
- Deletion tombstones: `_deletedIds[]` (expire after 7 days)

**QuotesContext** (`src/contexts/QuotesContext.jsx`) is a side-effects-only provider — no context value is provided. It handles mount-time effects: shared link decoding, initial cloud pull, debounced push scheduling, and storage limit toasts (which require `ToastContext`). All components read state directly from `useQuotesStore()`.

**Local hook state** — each feature hook manages its own state:
- `useProcessing` — useReducer state machine (idle → dupes → processing → done). Initialized in App.jsx (spans phases)
- `useEditState` — edit mode, selected quote IDs, inline editing. Initialized in ResultsPhase
- `useViewPreferences` — sort column/direction, category filter, search term, layout mode. Filter counts and `unknownCount` cover `scopeQuotes` (the open collection, or everything); Stats counts the whole library separately. Initialized in ResultsPhase
- `useQuoteActions` — delete/copy/re-identify animations. Initialized in App.jsx (handleFileImport used by InputPhase)
- `useKeyboardShortcuts` — results-only keyboard handler. Initialized in ResultsPhase

**Pattern: refs for async safety** — `useRef` holds latest state values for use in long-running async callbacks (retries, debounced saves). Ref assignments are done in `useEffect` (not during render) to stay compatible with the React Compiler. `hooks/useLatestRef.js` encapsulates this; the pattern appears in hooks like `useProcessing`, `useQuoteActions`, and `useKeyboardShortcuts`.

## Data persistence

- **localStorage** is the primary store — offline-first. Keys are defined in `config.js` (`LS_QUOTES`, `LS_CATS`, etc.)
- **Supabase** (PostgreSQL) is the cloud backup — sync is explicit, not real-time. Schema is in `supabase/migrations/` (timestamped, replayable files; CI applies them twice to a fresh Postgres via `scripts/check-migrations.sh`). See `supabase/README.md` for the rules and how to apply them to production. Never edit an applied migration; add a new file
- **Sync model**: device-based UUID (no user accounts). Each browser gets a UUID stored in `commonplace_device_id`. `useSync` manages pull (on mount, skipped when the ID was only just created) and push (2s debounce after changes) via TanStack Query mutations with exponential backoff retry. Routine pushes are deltas: only quotes whose object reference changed since the last successful push are sent (the server merges by ID); manual sync and coming back online send everything
- **Deletion tombstones**: deleted quote IDs are tracked for 7 days (`TOMBSTONE_TTL_MS`) to prevent re-sync of deleted items
- **Undo restamps**: whatever an Undo puts back gets a new `updatedAt` (use the helpers in `utils/quotes.js`, or `touch()`). With its old time, the cloud and other tabs keep the deletion or edit being undone. A tombstone only beats an item that hasn't changed since (`withoutDeleted`)
- **Collections sync like quotes**: every change stamps `updatedAt`, deleting one leaves a tombstone, and copies merge by ID, newest first. `collectionSchema` strips unlisted fields, so a new field on a collection has to be added there or the backup loses it. Older backups hold collections with only an ID and a name; `cleanCollections` fills in `quoteIds`
- **Server merge**: `api/sync.js` reads the row, merges, and writes only if `updated_at` hasn't moved, else merges again. A failed read is a 500, never treated as "no backup yet"
- **JSON export is a backup**: importing one goes through `restoreBackup()` in the store (IDs, favorites, categories, collections), not the AI
- **Cross-tab sync**: the Zustand store listens to `window.storage` events to pick up changes from other tabs. `useTheme` also listens to sync dark/light mode across tabs
- **Persistence**: Zustand store subscribes to its own state changes and debounces writes to localStorage (300ms), and writes at once when the page is hidden or closed

## Key components

- **`App.jsx`** — Phase orchestrator (~260 lines). Initializes cross-phase hooks (`useProcessing`, `useQuoteActions`, `useTheme`), manages phase state, renders `InputPhase`/`ProcessingPhase`/`ResultsPhase` inside `MotionConfig reducedMotion="user"` → `LayoutGroup` → `AnimatePresence`.
- **`ResultsPhase.jsx`** — The results phase. Reads state directly from `useQuotesStore`. Initializes `useViewPreferences`, `useEditState`, `useKeyboardShortcuts`, `useDndQuotes` internally. Delegates modals to `ResultsModals`, notification bars to `NotificationBars`.
- **`quotesStore.js`** — Zustand store with all collection CRUD, cloud merge logic, cross-tab sync, and debounced persistence.
- **`QuotesContext.jsx`** — Side-effects-only provider. Decodes share links (hash `#s=` for base64; `/c/<id>` or legacy `#p=<id>` for public), kicks off initial cloud pull, schedules debounced push to Supabase. Provides no context value — it just renders `children`.
- **`useProcessing.js`** — The identification pipeline. Uses a useReducer state machine. Three extracted sub-functions (`handleLocalLookup`, `handleExternalLookup`, `handleApiBatch`) orchestrated by `runProcessing()`. Handles local lookup → external lookup → AI batching → duplicate detection → auto-transition to results.
- **`useSync.js`** — TanStack Query-based sync. `pull()` fetches cloud data on mount; `schedulePush()` debounces and pushes via mutation with exponential backoff.
- **`styles.js`** — Design tokens, `baseCSS` (global CSS string injected in main.jsx), the shared button/select bases, and the `styles` object for styles more than one component uses. Theme uses CSS custom properties (`--cp-bg`, `--cp-text`, etc.). A component's own styles live next to it in `<component>Styles.js` (e.g. `headerBarStyles.js`, `inputPhaseStyles.js`).
- **`_schemas.js`** — Zod schemas for all API endpoints. Server-side validation with filter-style arrays (silently drops invalid items).
- **`_shared.js`** — Supabase client, rate limiting, CORS, origin validation, and `withApiHandler()` middleware that wraps all API endpoints with shared CORS/auth/rate-limit/content-type handling.

## Common commands

```bash
npm run dev       # Vite dev server (localhost:5173)
npm run build     # Production build to dist/, then prerender the landing page into dist/index.html
npm run preview   # Preview production build
npm run test      # vitest run (72 test files, 803 tests across components, hooks, stores, utils, api)
npm run check:seo # Crawl dist/ the way a search engine or AI agent would (run after build)
npm run icons     # Regenerate public/ app icons (PNG/ICO) from favicon.svg
npm run og-image  # Regenerate public/og-image.png from public/og-image.svg
npm run wordmark  # Regenerate the traced "Commonplace" wordmark SVG path
npm run lint      # eslint src/ api/ — React Compiler compatibility + serverless correctness rules
vercel dev        # Test serverless functions locally
```

## Code conventions

- **No TypeScript** — entire codebase is plain JavaScript with JSX
- **CSS-in-JS** — all styles are inline style objects (shared ones in `styles.js`, a component's own in its `<component>Styles.js`), no CSS files. Theme via CSS custom properties on `:root`. Global CSS is a string (`baseCSS`), inlined into `index.html` by the build-time prerender (and injected by `main.jsx` in dev)
- **`color-scheme`** — declared in `baseCSS` (`:root` light, `html.dark` + media-query fallback dark) and as a `<meta>` in `index.html`. This is what makes native UI (select popups, scrollbars, autofill, carets) follow the theme — keep it when touching theme CSS
- **Reduced motion** — two layers: `MotionConfig reducedMotion="user"` in `App.jsx` disables motion/react transforms, and a `@media(prefers-reduced-motion:reduce)` block at the end of `baseCSS` collapses CSS animations/transitions to .01ms (not 0, so `animationend`/`transitionend` listeners still fire). New animations are covered automatically — don't add per-component reduced-motion checks
- **Tooltips** — use the `.ui-tip` class with `data-tip="..."` (variants: `ui-tip-below`, `ui-tip-left`, `ui-tip-right`), not the native `title` attribute. `TooltipLayer.jsx` (mounted once in `App.jsx`) renders the bubble in a `position:fixed` portal on `<body>`, positioned from the trigger and kept on screen, so overflow/clip containers and stacking contexts can't cut it off: don't add per-container overflow or z-index escape hatches. It shows on mouse hover only (not touch), hides on press and while the trigger's menu/popover is open (`[data-popup-open]` / `[aria-haspopup][aria-expanded="true"]`), and follows `data-tip` changes. Icon-only controls also need `aria-label` (the tooltip is `aria-hidden`, not an accessible name)
- **Native `<select>` styling** — selects spread `SELECT_RESET` (exported from `styles.js`): `appearance:none` plus a data-URI chevron as `backgroundImage`. Use `backgroundColor` (never the `background` shorthand, which wipes the chevron) and reserve ≥24px right padding
- **Scrollbars** — themed globally via the standard `scrollbar-width`/`scrollbar-color` properties only. Don't add `::-webkit-scrollbar` rules — they disable macOS overlay scrollbars
- **theme-color sync** — `useTheme.js` writes `THEME_COLOR_LIGHT`/`THEME_COLOR_DARK` (from `config.js`) into both `theme-color` metas on every theme change so mobile browser chrome follows the in-app toggle. The landing page always gets the light one
- **Fonts** — self-hosted under `public/fonts/` and declared via `@font-face` in `baseCSS` (no third-party font origin). `FONT_SANS` is Satoshi (four weights: 300/400/500/700) and is used for all UI text and headings. Playfair Display (700 normal + 400 italic) is used only by the canvas-based share image generator (`utils/shareImage.js`, `ShareImageModal.jsx`) — the "Commonplace" wordmark itself is a traced SVG path (`Wordmark.jsx` / `wordmarkPath.js`, regenerate via `npm run wordmark`), not styled text, so it needs no font loaded at all. Caveat (handwriting) is only for the landing page's paper notes and the same notes on `og-image.svg`, and the file is a subset holding just the characters those notes use: re-cut it if `data/landing.js` gains a new one, along with its TTF copy in `api/_fonts/` (family name "Caveat SemiBold"). Don't introduce new fonts or expand Playfair usage beyond share images (the canvas generator and the OG cards)
- **Border-radius system** — two tiers: `6px` for containers (cards, modals, panels, dropdowns, bars) and `4px` for small elements (buttons, inputs, tags, badges, checkboxes, menu items). The one exception is category filter pills (`styles.catPill` and the matching chips in `EmptyState`), which are fully rounded. `2px` for progress tracks. `50`/`50%` for circles. Don't introduce arbitrary radius values outside this system
- **No sparkle icons** — never `Sparkles`, `WandSparkles` or similar, on AI features or anywhere else (ESLint blocks the imports). Use an icon that shows what the thing does; AI matches use `Bot`
- **Ellipsis** — use the `…` character (or `\u2026`), never three periods, in UI text and placeholders
- **Letter-spacing** — negative (`-0.02em` to `-0.03em`) on large headings, `0.04em` on uppercase labels, `0.02em` on small tags/pills, `0.01em` on secondary body text. Use `em` units, not `px`
- **Semantic colors follow the theme** — use `var(--cp-info*)` (ink, sky in dark mode) and `var(--cp-danger*)` (red) for text, borders and tints, not `CLR_BLUE`/`CLR_RED` or hex literals, which keep their light-mode value in dark mode. Lucide icons take the token via `style={{ color }}`, since SVG `stroke` attributes don't resolve `var()`
- **Buttons** — header/toolbar buttons spread `btnSm` and notification-bar buttons spread `btnXs` (both exported from `styles.js`); a variant only overrides colors, so buttons in a row share padding, radius (4px), size and weight
- **Wording** — text is an "entry" while it's raw input being split, reviewed or processed (input page, processing, EntryReviewModal, DupeModal), and a "quote" once it's in the collection (results screen, toasts, exports, stats)
- **What each color means** — the app is the landing page's palette turned down, and each color has one job. Sky (`--cp-bar*`, the `.top-bar` class) is the bar across the top of processing and results. Deep blue (`--cp-primary*`, `CP_ACCENT` + `CP_ACCENT_ON`; sky with ink text in dark mode) is the main button. Yellow is whatever is selected: `--cp-select*` for pills, sidebar rows and the view toggle, `pickOn` for a picked option in a dialog, `--cp-bg-selected` for rows. Orange (`--cp-star`) is only for stars. Everything else is ink on cream. Never put white text on `CP_ACCENT` directly, use `CP_ACCENT_ON`
- **Theme tokens** — `LIGHT_TOKENS` and `DARK_TOKENS` in `styles.js` are each written once and used by every selector that needs them. The static pages (`404`, `privacy`, `terms`) carry copies
- **Category colors** — a category shows as a `CatDot` beside ink text, on a pale tint when it's a tag. Don't color the text itself. The colors are desaturated by design; don't restore full Tailwind saturation
- **File naming**: components are PascalCase `.jsx`, hooks are `use*` camelCase `.js`, utils are camelCase `.js`, API routes are kebab-case `.js`, API private modules prefixed with `_`
- **Hooks own their domain** — each major feature gets a custom hook (`useProcessing`, `useSync`, `useEditState`, etc.) that encapsulates state + logic. App.jsx initializes them and passes props down
- **Functional updaters** — `setQuotes(prev => [...prev, ...new])` pattern used everywhere (Zustand setters accept both direct values and updater functions)
- **useReducer for complex state** — `useProcessing` uses a reducer/dispatch pattern for its state machine
- **React Compiler handles memoization** — don't add manual `useMemo`, `useCallback`, or `React.memo` unless the compiler's ESLint rules specifically require it (e.g., unstable function references in `useEffect` deps). The compiler automatically optimizes re-renders. One intentional `useMemo` remains: the Fuse.js index in `useViewPreferences.js` uses a fingerprint-keyed `useMemo` to skip expensive rebuilds on metadata-only changes — this is annotated with an `eslint-disable` comment. The other deliberate exceptions, each with a comment at the call site explaining why: `React.memo` on `TableRow` (`TableView.jsx`) and `CardItem` (`CardItem.jsx`): the list is virtualized and re-renders on every scroll step, and the compiler can't memoize items inside a `.map()`, so without `memo` every visible row re-renders while scrolling; and `useCallback` on `pull`, `schedulePush`, `markReady` and `manualPush` in `useSync.js`, which are `useEffect` dependencies in `QuotesContext.jsx`. Drag-and-drop holds no per-frame state above the rows: each card reads its own drop-target state from `useSortable()` (`isOver`), so a drag doesn't re-render `ResultsPhase`. Keep it that way rather than lifting "which item is the pointer over" into state. Don't strip these as stragglers
- **Constants centralized** — all magic numbers live in `src/config.js`. Category definitions and Z-index scale in `src/data/constants.js`. UI thresholds (swipe, long-press, breakpoints), localStorage keys, and share hash prefixes all in `config.js`
- **Animation timing tiers** — three standardized durations in `config.js`: `ANIM_FAST_MS` (150ms, micro-interactions), `ANIM_STANDARD_MS` (250ms, default transitions), `ANIM_SLOW_MS` (400ms, deliberate feedback like save pulse). CSS animations in `baseCSS` mirror these tiers. Don't introduce new arbitrary durations
- **Spring physics** — motion/react spring configs are used for key interactions: phase transitions (`App.jsx`, stiffness: 380, damping: 30), modals (`ModalShell.jsx` uses spring-like cubic-bezier keyframes) and bulk bar entrance. Standard spring config: `{ type: "spring", stiffness: 400, damping: 28, mass: 0.8 }`. CSS keyframes use `cubic-bezier(0.16, 1, 0.3, 1)` for spring-like overshoot
- **Shared element transitions** — `LayoutGroup` wraps `AnimatePresence` in `App.jsx`. Elements with matching `layoutId` props morph across phase transitions: `"app-logo"` on the logo (InputPhase nav → ProcessingPhase nav → HeaderBar title), `"phase-action"` on the process button → progress ring. Use `layoutId` sparingly — only for elements that create meaningful visual continuity between phases
- **Staggered list entrances** — CSS class `stagger-in` triggers cascading entrance animation on table rows (`.qrow`) and cards (`.qcard`) with 35ms offsets. Applied on mount in `TableView` and `MobileCardList`. The `list-shuffle` class triggers on sort/filter/collection changes via fingerprint detection. Both use the `cubic-bezier(0.16, 1, 0.3, 1)` easing
- **Drag-and-drop visuals** — dragged items get scale(1.04), rotate(-2deg), elevated drop-shadow, and accent border. Source rows dim to 0.35 opacity with grayscale(0.3) and scale(0.98). Drop targets use `dropGlow` animation with box-shadow pulse. Collection drop targets scale 1.03 on hover
- **API middleware** — all serverless functions use `withApiHandler()` from `_shared.js` for CORS, auth, rate limiting, and content-type validation. Anthropic model/URL/version are centralized in `ANTHROPIC` constant. Rate limits in `RATE_LIMITS` object, each `{ name, limit }` — the name keys a separate per-IP bucket per endpoint. `/api/identify` and `/api/auto-group` also share daily caps (`checkAiDailyCap(supabase, ip)`): a per-IP daily bucket (default 200/day, `AI_DAILY_LIMIT_PER_IP`) checked first, then a global one (default 2000/day, `AI_DAILY_LIMIT`). The per-IP share is what stops one client from draining the global cap and locking every user out of AI for the day. Both are checked after body validation, so the InputPhase pre-warm ping doesn't count. Handlers get the client IP as `ip` in their context from `withApiHandler`
- **API validation** — all serverless functions use Zod schemas from `_schemas.js`. Filter-style validation: invalid items are silently dropped, not rejected
- **CSRF protection** — all API calls include `X-Requested-With: CommonplaceApp` header, validated server-side via `withApiHandler`
- **No mount guards needed** — React 18+ removed the "setState on unmounted component" warning. Don't add mount-guard refs or safe-dispatch wrappers
- **React Compiler rules** — the compiler requires code that follows the Rules of React. Key constraints: (1) don't read or write `ref.current` during render — assign refs in `useEffect` or event handlers; (2) don't call `setState` directly inside `useEffect` for derived state — use initializers, direct computation, or the `setState`-during-render pattern (see `useInfiniteScroll.js` for an example); (3) don't create components dynamically during render (e.g., `const Icon = getIcon(name)`) — use `createElement` or pass the component as a prop. Run `npm run lint` to check for compiler bailouts
- **Immutable Set updates** — use `addToSet`, `removeFromSet`, `toggleInSet`, `addAllToSet`, `removeAllFromSet` from `utils/helpers.js` instead of inline `new Set(prev)` + mutate patterns
- **Text normalization** — there is one `normalize()`, in `src/utils/normalize.js`. The client (`textFormatting.js`, `localQuotes.js`) and the server (`api/_shared.js`, exported there as `normalizeForCache`) import it, so cache keys and local lookups can't drift. Keep the file dependency-free, since the serverless functions import it. Don't write another copy
- **localStorage access** — use `loadFromStorage()` for reads and `saveToStorage()` for writes (both in `utils/storage.js`) instead of raw `localStorage.getItem`/`setItem` with try/catch
- **Pluralization** — use `pluralize(count, "quote")` from `utils/helpers.js` instead of inline ternaries like `` `${n} ${n === 1 ? "quote" : "quotes"}` ``. When the count is rendered separately (styled number), use `pluralWord(count, "quote needs", "quotes need")` for just the word
- **Hover vs. touch** — don't change hover styles with `onMouseEnter`/`onMouseLeave` (a tap leaves them stuck on touchscreens); use the `.hov-*` helper classes in `baseCSS` or a new `@media(hover:hover)` rule. Every `:hover` rule in `baseCSS` sits inside `@media(hover:hover)` so taps don't leave rows/cards stuck highlighted or lifted. Wrap new hover rules the same way. Hover-revealed UI (overflow button, edit hints) is shown via `@media(hover:none)`, and 44px touch targets live in `@media(pointer:coarse)` (small visual controls get an invisible `::before` hit area instead of growing)
- **Phone forms and dialogs** — on phones, editors and pickers open in a `MobileSheet` (never a menu hung off a card, which runs offscreen), and form content inside one is wrapped in `.sheet-form` for 44px controls. A small control that can't grow gets `.tap-area` for an invisible 44px hit area. Don't put `overflow: hidden` on a ModalShell popup, or short screens can't scroll to its buttons. `.kb-hint` hides keyboard hints on touch
- **Long words** — quote and source text wraps anywhere (`.qcard`, `.qrow`), so a pasted URL can't widen the page
- **Safe areas** — `viewport-fit=cover` is set, so anything fixed to a screen edge (FAB, scroll-to-top, bulk bar, toasts, `MobileSheet`) adds `env(safe-area-inset-*)` to its offset. Use `dvh`, not `vh`, for full-height layouts
- **Mobile keyboards** — source/author inputs spread `sourceInputProps` from `InlineEditors.jsx` (capitalize words, no autocorrect); give inputs an `enterKeyHint` matching what Enter does
- **Native share** — link and image sharing call `canNativeShare()`/`nativeShare()` from `utils/shareLinks.js` first on touch devices, falling back to clipboard/download when the sheet is unavailable or refuses (Safari rejects `navigator.share` once the tap is too old)
- **Responsive breakpoint** — `MOBILE_BREAKPOINT_PX` (640px) from `config.js`. Below this: card view, long-press selection, mobile layouts

## Z-index scale

Defined as `Z` constants in `src/data/constants.js`. Import them instead of typing the number (in `baseCSS`, interpolate `${Z.X}`); small local values like `1` for stacking inside one component are fine:

```
Z.CATEGORY_PILLS  50    Category pills
Z.OVERLAY         59    Overlays
Z.MINI_HEADER     60    Mini-header (sticky)
Z.DROPDOWN        100   Dropdowns
Z.TOOLTIP         200   SyncPill popover
Z.BULK_BAR        500   Bulk action bar
Z.MODAL           1000  Modals and bottom sheets
Z.SHEET_POPUP     1001  Menus and popovers opened from a bottom sheet
Z.TOOLTIP_LAYER   1500  .ui-tip bubbles (TooltipLayer portal): above modals, below toasts
Z.TOAST           2000  Toasts
Z.INTRO           3000  Landing page entrance cover
```

## Known issues and rough edges

- `ResultsPhase.jsx` has been broken up: DnD logic extracted to `useDndQuotes`, modals to `ResultsModals`, notification bars to `NotificationBars`. Still the largest component but more manageable
- No TODO/FIXME comments exist in the codebase currently
- **React Compiler vs TanStack Virtual**: the virtualizer is a stable mutable instance, so compiler-memoized `getVirtualItems()` results went stale when it re-rendered without a compiler-visible dep change (symptom: cards→table view switch left the table empty until a window resize). All virtualizer reads live in `hooks/useWindowVirtualRows.js`, which alone carries `"use no memo"`, so `TableView` and `MobileCardList` stay compiled. Don't read the virtualizer directly in a component. ESLint currently reports **zero errors and zero warnings** (`npm run lint`, covering `src/` and `api/`). The React Compiler rules come from `eslint-plugin-react-hooks`, a regular devDependency, so `npm install` is all the check needs
- **API batch retry** — every batched `/api/identify` call goes through `identifyInBatches()` (`utils/identifyBatches.js`), which retries each failed batch exactly once (a 4xx refusal such as the daily AI cap isn't retried, but a 429 with `Retry-After`, the per-minute limit, is waited out) and keeps going to the next batch on a second failure (no early exit): a single-batch failure should never prevent other batches from completing. In `useProcessing` the failed batch's items are added to `failedEntries` with a count-specific error message; bulk re-identify reports how many failed instead of a success toast
- **Pre-warm `/api/identify`** — `InputPhase.jsx` fires a minimal POST to `/api/identify` on first non-empty keystroke via `requestIdleCallback` (falls back to `setTimeout(cb, 200)`). This warms the serverless cold-start before the user clicks "Organize". The request is expected to fail validation (empty `items` array) — that's fine, the goal is only to initialize the function runtime. The `prewarmedRef` ref ensures this fires at most once per mount
- Share links come in two formats: hash links (`#s=<base64>`) decode client-side, public links (`/c/<id>`, formerly `#p=<id>`, which still works) fetch from server. Both are handled in `QuotesContext.jsx` mount effect. `/c/<id>` is rewritten to `api/share-page.js`, which serves the built index.html with that collection's title, description and `og:image=/api/og?id=<id>` (plus `noindex`), so each shared link unfurls as its own card
- Rate limiting falls back to per-instance in-memory tracking when Supabase is unavailable. In serverless environments each invocation can get a fresh map, making this weaker than persistent rate limiting. The in-memory fallback is better than no enforcement but not bulletproof

## Loading, empty and error states

- **Nothing waits forever.** Every request and lazy import the user is waiting on has a deadline (`config.js`), and the pipeline in `useProcessing` always ends with the entries saved. If a step fails it is skipped, not fatal
- **Retry fixes quotes in place.** Failed entries are saved as "Unknown source" and `failedEntries` keeps their quote IDs. `retryFailed()` updates those quotes, skipping any deleted or edited since. Don't send them back through `processEntries`, which would treat them as duplicates
- **Shared views never touch the visitor's library.** Enter one with `showShared()`, which sets the quotes and the flag in one update. Setting quotes first saves them over the visitor's own. "Make it yours" is `adoptShared()`, which adds to what's saved
- **Sync status is honest.** "Saved" only appears after the server confirms, "Saving…" only after `SYNC_INDICATOR_DELAY_MS`, and `offline` is its own state. After a failed first pull, the next push pulls again first. `restoreFailed` drives the "couldn't check for quotes you saved before" line on the paste box
- **Error copy** says what happened and what to do next, uses `role="alert"`, and sits next to the thing that failed. Keep what's on screen while something reloads (dim it, don't replace it)

## What to avoid

- **Don't change localStorage keys** — they're defined in `config.js` and used by both the store and the sync system. Changing them breaks existing users' data
- **Don't modify `_shared.js` ALLOWED_ORIGINS** without also updating the CSP header in `vercel.json` — they must stay in sync
- **Fonts are self-hosted, not CDN-linked** — Satoshi and Playfair Display `.woff2` files live in `public/fonts/` and are declared via `@font-face` in `baseCSS` (`styles.js`). There's no `fonts.googleapis.com`/`fonts.gstatic.com`/`fontshare.com` in the CSP or `index.html` anymore — don't reintroduce a font `<link>` tag or those origins in the CSP `style-src`/`font-src`. To update a font file (new weight, font swap), fetch the new `.woff2`, drop it into `public/fonts/`, and update the matching `@font-face` rule — no CSP, `vite.config.js`, or Workbox changes needed since same-origin `.woff2` files are already covered by `globPatterns` and the `/fonts/:path*` cache-control rule in `vercel.json`
- **The "Commonplace" wordmark is a traced SVG path, not styled text** — `Wordmark.jsx` renders `wordmarkPath.js`, generated from Playfair Display Bold by `scripts/generate-wordmark.mjs` (`npm run wordmark`). This is what lets the page avoid loading Playfair Display at all for the four places the wordmark appears (`InputPhase.jsx` nav, `ProcessingPhase.jsx`, `HeaderBar.jsx`, `MiniHeader.jsx` — all share `layoutId="app-logo"` except `MiniHeader.jsx`). Don't hand-edit `wordmarkPath.js`; re-run the script if the wordmark text or source font ever changes
- **App icons are generated** — `public/favicon.ico`, `apple-touch-icon.png`, and `icon-*.png` come from `npm run icons` (renders `favicon.svg`). Don't hand-edit the PNGs; if the SVG artwork changes, re-run the script (it depends on favicon.svg's structure — 32×32 viewBox, background `<rect>` first)
- **OG images** — `public/og-image.png` (from `npm run og-image`, rendering `public/og-image.svg`) is the default `og:image`/`twitter:image` for the homepage and legal pages. `/api/og?id=<shareId>` renders per-collection cards for `/c/:id` pages; it only accepts a share ID (no `text`/`source` params), so it can't be used to mint branded cards with made-up quotes — keep it that way. Both use the TTFs in `api/_fonts/` (satori and resvg can't read `.woff2`; the shipped Satoshi `.woff2` files also report their family as "false", which the copies fix) and the traced wordmark path, never styled text. `vercel.json` `functions.includeFiles` bundles the fonts with `og.js`. In `og.js`, the `h()` helper must give childless nodes `children: undefined`, not `[]`, or satori throws requiring an explicit `display` style on every such node
- **Theme color triple** — `THEME_COLOR_LIGHT`/`THEME_COLOR_DARK` in `config.js`, the `theme-color` metas in `index.html`, and `theme_color` in the `vite.config.js` PWA manifest must all stay in sync (currently `#A5CEF2` / `#1E3A55`, matching `--cp-bar`). The manifest's `background_color` matches the light `--cp-bg`
- **API calls go through `apiRequest()`** (`utils/api.js`), not raw `fetch()`: it adds the shared headers, applies `API_TIMEOUT_MS` (a timeout throws an error named `TimeoutError`; a caller-cancelled `signal` still throws `AbortError`), and throws the server's `error` message with `.status` attached. The InputPhase pre-warm ping (fire-and-forget) and the shared-link fetch in `QuotesContext` (it needs the status code) are the exceptions. `describeApiError` (`utils/apiErrors.js`) shows a server-supplied 429 message as-is, so the daily AI cap reads as "try again tomorrow", not a generic rate limit
- **Clipboard copies go through `copyWithToast()`** (`utils/shareLinks.js`) so every copy shows the same success toast or an error toast, never failing silently. Inline "Copied" feedback on a button lasts `COPY_PULSE_MS`
- **Don't remove the `X-Requested-With` header** from client-side API calls — all serverless functions validate it as CSRF protection. It's not authentication, though: scripts can send any header, which is why the paid AI endpoints also have a global daily cap
- **Sync device ID goes in the `X-Device-Id` header**, not the URL — it's the only credential for a device's data and URLs end up in request logs. `api/sync.js` still accepts `?device_id=` for clients on an old cached build
- **Lazy-load `localQuotes.js`** — it's ~477KB and is dynamically imported in `useProcessing`. Don't convert to a static import. It's pre-warmed via `requestIdleCallback` in `main.jsx` so the module is cached before first use. The module builds `ENTRY_WORDSETS` and `WORD_INDEX` at init time (once); the word-overlap path in `localLookup` uses these to avoid scanning all 3,700 entries — don't remove them
- **Lazy-load `compromise` (NLP)** — it's ~354KB (~40% of initial JS if static) and is dynamically imported via `initNlp()` in `smartRestore.js`, called at the start of the processing pipeline and pre-warmed alongside localQuotes in `main.jsx`. Until it resolves, `nlpFormat`/`disambiguateContractions` fall back to regex-only. Don't convert to a static import (it's split into the `nlp` chunk and `globIgnore`d from the precache) — doing so puts it back on the critical path
- **`serialize-javascript` npm override** — `package.json` has an `overrides` entry pinning `serialize-javascript` to `^7.0.5` to resolve a high-severity vulnerability in the `vite-plugin-pwa → workbox-build → @rollup/plugin-terser` chain. Don't remove it; doing so re-introduces the vulnerability
- **Node version has one source** — `engines.node` in `package.json` (which overrides the Vercel dashboard setting) and `.nvmrc` (which CI reads via `node-version-file`) both say 26. Change them together; don't hard-code a version in `ci.yml`. There's no `.npmrc`/`legacy-peer-deps`: peer conflicts should fail the install, not be masked
- **Where styles live** — don't add CSS files or inline style literals in components. Tokens, `baseCSS` and anything used by more than one component go in `styles.js`. A style only one component uses goes in that component's `<component>Styles.js` beside it (create one when a component gains its first few private styles; a lone one-off may stay in `styles.js`). When a private style becomes shared, move it into `styles.js`. The `baseCSS` string is inlined once by the prerender (or injected by `main.jsx` in dev)
- **API batch size** (`API_BATCH_SIZE = 10` in config.js) — tuned so a batch's answer, plus the model's thinking, fits `max_tokens` and the 30s timeout. Increasing it may cause truncated responses
- **Tombstone TTL** (7 days) — if a device doesn't sync within 7 days, deleted quotes can reappear from the cloud. This is by design
- **`vercel.json` security headers** — CSP, HSTS, frame-ancestors are set here. Changes affect production immediately on deploy
- **AI replies use structured outputs** — `identify.js` and `auto-group.js` send a JSON schema through `jsonOutput()` and read the reply with `readJsonOutput()` (both in `_shared.js`), which checks `stop_reason` and skips thinking blocks. Haiku 5.5 rejects an assistant prefill, `temperature`, `top_p` and `top_k` with a 400, so don't add them back. It thinks before answering, which counts toward `max_tokens` and the timeout, so both run at `low` effort. A refusal is a 422 (`AI_DECLINED`), which the client doesn't retry. With formatting on, `identify.js` makes two calls side by side, one for sources and one for `cleanText`: asked for both at once, the model got more sources wrong. A failed cleanup just leaves the original text, and the pair counts once toward the daily caps
- **SSRF protection in `fetch-url.js`** — `checkHost()` resolves the hostname via DNS and blocks any private/internal address (RFC1918, loopback, link-local, CGNAT, IPv4-mapped IPv6, ULA) using a `net.BlockList`. Checking the hostname string alone was bypassable. Manual redirect following re-checks each hop. `checkHost()` alone can't stop DNS rebinding (the name is resolved again to connect), so requests go through `node:http(s)` with `pinnedLookup` as the socket's `lookup`: the connection's own resolution is validated, and the socket connects to exactly the address that was checked. `agent: false` keeps pooled keep-alive sockets (which skip `lookup`) out of it. Don't bypass these checks, switch back to `fetch()` or `redirect: 'follow'`, or drop `agent: false`
- **Build chunk splitting** — `vite.config.js` uses rolldown `codeSplitting.groups` to split `react`, `motion`, `@dnd-kit` (`dndkit`), `@base-ui` (`baseui`), and `compromise` (`nlp`) into separate chunks. The `motion` group matches the packages that hold the real code (`framer-motion`, `motion-dom`, `motion-utils`) and is limited to `$initial` modules, since motion 15 fetches its layout and drag code on demand: without the tag those go back into the landing page's JS. The `react` group has a higher `priority` on purpose: groups capture their dependencies, and under the old `manualChunks` setup `baseui` swallowed React, which put all of Base UI on the landing page's critical path. After changing chunking or landing-page imports, check the `modulepreload` links in `dist/index.html`: `baseui` shouldn't be there
- **Landing page prerender** — `npm run build` runs `scripts/prerender.mjs`, which renders `<Root>` (as a first-time visitor sees it) into `dist/index.html`'s `#root` and inlines `baseCSS` as `<style id="cp-base-css">`. `main.jsx` uses `createRoot`, which replaces that markup; don't switch to `hydrateRoot` (returning visitors, drafts and share links all render something else first). `public/boot.js` adds `.cp-app` to hide the markup for those visitors — keep its storage keys and share prefixes in sync with `config.js` (`boot.test.js` checks). The handoff is pixel-identical only because nothing above the fold has an entrance animation other than the one below: don't add CSS or motion `initial` fade-ins to the hero or input card (they'd delay LCP and replay at handoff), and keep `AnimatePresence initial={false}` in `App.jsx`
- **Landing page entrance** — `#cp-intro` (the speech bubble) is static markup in `index.html`, outside `#root`, so React replacing the prerendered page can't restart it. `boot.js` adds `html.cp-intro` once per browser session, never with reduced motion, and clears it away afterwards. Every entrance style must hang off `html.cp-intro` and subtract `--lp-t` from its delay (how far in the entrance is when React mounts, read in `InputPhase.jsx`), or it replays at the handoff
- **Landing page on phones** — "Organize my quotes" has to be on screen without scrolling on any upright phone, down to 320×568. The short-phone rules at the end of the `lp-*` block in `baseCSS` do that, so re-check that size after changing the hero
- **Landing page is light only** — `.lp` repeats the light tokens in `baseCSS`, so components inside it stay light when the theme is dark. The hero's notes move by `transform` only, since `left`/`top` would count as layout shift
- **No catch-all rewrite** — `vercel.json` only rewrites `/api/*` and `/c/:id` (valid IDs only, so other `/c/` paths don't run a function); unknown paths get `public/404.html` with a real 404. The service worker's `navigateFallbackAllowlist` likewise only serves the app shell for `/` and `/c/:id`. Don't bring back the `/((?!api/).*)` → `/` rewrite; it turned every mistyped URL into a soft-404 copy of the homepage
- **Sitemap is generated** — the `generateSitemap` plugin in `vite.config.js` writes `dist/sitemap.xml`, with each page's `<lastmod>` from the last git commit touching its files (omitted when git can't tell, e.g. shallow clones). Add new public pages to `SITEMAP_PAGES` and to `src/data/llmsTxt.js` (`check:seo` fails if they disagree)
- **Share responses are CDN-cached** — `/c/:id`, `/api/share` and `/api/og` GETs set `Cache-Control` through `shareCacheControl()` / `GONE_CACHE_CONTROL` in `api/_shareData.js`, which never outlast the share's expiry. Vercel only stores 200, 301, 302, 307, 308, 404 and 410, so a bad ID is a 404, not a 400. Failed lookups are `no-store`. `view_count` only counts CDN misses
- **Shared pages carry their quotes in the HTML** — `api/share-page.js` swaps whatever is between the `<!--landing-->` comments (written by `prerender.mjs`) for the collection. Escape everything with `esc()`, keep it `noindex`, and don't block `/c/` for `User-agent: *` in robots.txt, or crawlers can't see the noindex
- **Supabase query builders have no `.catch()`** — only `then()`. A fire-and-forget query is `.then(() => {}, () => {})`; `.catch()` throws a TypeError
- **Onboarding localStorage key** — `LS_ONBOARDED` (`commonplace_onboarded`) tracks whether the user has seen the first-run modal. Don't reset this without user intent
- **Don't remove `babel-plugin-react-compiler`** from `vite.config.js` — the entire codebase relies on compiler-managed memoization. Removing it would cause performance regressions since manual `memo`/`useCallback`/`useMemo` have been stripped everywhere except the few exceptions listed under "React Compiler handles memoization" above
- **Don't remove `LayoutGroup`** from `App.jsx` — it wraps `AnimatePresence` and enables shared element transitions (`layoutId`) across phases. Removing it breaks the logo morph and button→ring transitions between input/processing/results. If adding new `layoutId` props, ensure they're unique and only used on elements that should visually connect across phase transitions
