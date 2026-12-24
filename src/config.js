// ── Centralized configuration ──
// All tunable limits, thresholds, and durations in one place.

// Sync
export const SYNC_DEBOUNCE_MS       = 2000;
export const SYNC_MAX_RETRIES       = 4;
export const SYNC_INITIAL_DELAY_MS  = 2000;  // first retry after 2s, then 4s, 8s, 16s
export const SYNC_INDICATOR_DELAY_MS = 800;  // a routine backup only shows "Saving…" once it takes this long
export const SYNC_PULL_TIMEOUT_MS   = 15_000;
export const SYNC_ERROR_THROTTLE_MS = 5 * 60 * 1000; // 5 minutes between user-facing error toasts

// API
export const API_TIMEOUT_MS         = 30_000;
export const AUTO_GROUP_TIMEOUT_MS  = 45_000;
export const AUTO_GROUP_BATCH_SIZE  = 500;    // most quotes /api/auto-group reads in one request
export const LOOKUP_TIMEOUT_MS      = 15_000; // optional step: past this, go straight to AI
export const LOCAL_DB_TIMEOUT_MS    = 20_000; // waiting for the known-quotes chunk to download
export const NLP_TIMEOUT_MS         = 6_000;  // formatting falls back to regex without it
export const SHARE_IMAGE_ASSET_TIMEOUT_MS = 5_000; // fonts and author names, both optional
export const API_BATCH_SIZE         = 10;
export const API_BATCH_CHARS        = 8_000;  // text per batch; /api/identify refuses prompts over 10,000
export const IDENTIFY_TEXT_CHARS    = 4_000;  // of a very long entry, how much the AI reads to recognize it
export const IDENTIFY_HINT_CHARS    = 300;
export const RATE_LIMIT_MAX_WAITS   = 3;      // times one batch waits out the per-minute limit before giving up
export const RATE_LIMIT_MAX_WAIT_S  = 60;
export const LOOKUP_BATCH_SIZE      = 20;     // most entries /api/lookup takes in one request
export const LOOKUP_CONCURRENCY     = 3;
export const API_BATCH_CONCURRENCY  = 3;      // /api/identify batches in flight at once

// UI animations — three standard tiers for consistency
export const ANIM_FAST_MS           = 150;   // micro-interactions: delete, phase exit, dismiss
export const ANIM_STANDARD_MS       = 250;   // default: fade-in, slide-down, button feedback
export const ANIM_SLOW_MS           = 400;   // deliberate: save pulse, progress complete

export const DELETE_ANIM_MS         = ANIM_FAST_MS;
export const COPY_PULSE_MS          = 1200;
export const SAVED_PULSE_MS         = ANIM_SLOW_MS;
export const PROCESSING_DONE_MS     = 1500;
export const PROCESSING_SLOW_MS     = 12_000; // no progress for this long: say so
export const TOAST_MS               = 2500;
export const TOAST_ERROR_MS         = 6000;   // long enough to read what went wrong
export const TOAST_ACTION_MS        = 7000;   // long enough to reach for Undo or Retry
export const TOAST_LINK_MS          = 30_000; // holds a link the person still has to copy
export const SEARCH_DEBOUNCE_MS     = 300;
export const DRAFT_SAVE_DEBOUNCE_MS = 500;
export const PERSIST_DEBOUNCE_MS    = 300;

// Storage
export const TOMBSTONE_TTL_MS       = 7 * 24 * 60 * 60 * 1000; // 7 days
export const STORAGE_WARN_BYTES     = 4 * 1024 * 1024;          // 4 MB

// Validation limits
export const MAX_QUOTE_TEXT_LENGTH  = 5000;
export const MAX_SOURCE_LENGTH      = 500;
export const MAX_CATEGORY_LENGTH    = 100;
export const MAX_NAME_LENGTH        = 50;
export const MAX_SHARE_ITEMS        = 10_000;

// Import
export const MAX_IMPORT_FILE_BYTES  = 5 * 1024 * 1024; // 5 MB

// Share link
export const SHARE_URL_WARN_LENGTH  = 2000;
export const SHARE_URL_MAX_LENGTH   = 8000;

// Duplicate detection
export const DUPE_SIMILARITY_THRESHOLD = 0.55;

// Entry review modal — only worth showing when there's actually something to
// review (a lot of lines, or a suspiciously long one that might be a
// paragraph rather than a quote). Below these thresholds we skip straight
// to processing.
export const REVIEW_MIN_ENTRIES     = 15;
export const REVIEW_LONG_LINE_CHARS = 400;

// Text truncation
export const QUOTE_TRUNCATE_CHARS  = 180;  // truncate quotes beyond this in table view

// UI thresholds
export const SWIPE_THRESHOLD_PX    = 60;   // px to trigger swipe action (lowered for mobile)
export const SWIPE_CANCEL_Y_PX    = 30;   // vertical movement cancels swipe
export const LONG_PRESS_MS        = 350;  // ms to trigger long-press (lowered for faster feedback)
export const LONG_PRESS_MOVE_PX   = 10;   // px movement cancels long-press
export const INFINITE_SCROLL_PAGE = 100;  // items per page in virtualized list
export const MOBILE_BREAKPOINT_PX = 640;  // below this: card view, mobile layout
export const SIDEBAR_OPEN_MIN_PX = 800;  // Narrower than this, the sidebar starts collapsed so the table fits
export const TOP_CATEGORY_PILLS   = 6;    // categories pinned inline before the "More" overflow

// Theme — browser chrome colors. Must match the theme-color metas in index.html,
// the PWA manifest theme_color in vite.config.js, and --cp-bar in styles.js.
export const THEME_COLOR_LIGHT = "#A5CEF2";
export const THEME_COLOR_DARK  = "#1E3A55";

// Share link hash prefixes
export const SHARE_HASH_PREFIX  = "s=";  // base64-encoded share data
export const PUBLIC_HASH_PREFIX = "p=";  // public collection link (legacy form)
// Public collection links live at /c/<id> so each one can carry its own
// Open Graph tags (api/share-page.js). #p=<id> links still resolve.
export const PUBLIC_SHARE_PATH  = "/c/";

// localStorage keys (single source of truth)
export const LS_QUOTES      = "commonplace_quotes";
export const LS_CATS        = "commonplace_cats";
export const LS_FILTERS     = "commonplace_filters";
export const LS_DRAFT       = "commonplace_draft";
export const LS_COL_ORDER   = "commonplace_col_order";
export const LS_DELETED_IDS = "commonplace_deleted_ids";
export const LS_COLLECTIONS = "commonplace_collections";
export const LS_THEME       = "commonplace_theme";
export const LS_VIEW        = "commonplace_view";
export const LS_SORT        = "commonplace_sort";
export const LS_SIDEBAR     = "commonplace_sidebar_collapsed";
export const LS_KB_HINT     = "commonplace_kb_hint_dismissed";
export const LS_SHOW_CONF   = "commonplace_show_confidence";
export const LS_ONBOARDED   = "commonplace_onboarded";
export const LS_DEVICE_ID   = "commonplace_device_id";
export const LS_SKIP_REVIEW = "commonplace_skip_entry_review";
// Set once the user has actively engaged with cloud sync (opened the device
// link panel, or completed a successful sync at least once). Until then the
// SyncPill treats a failed background backup as a non-event rather than
// showing a red "Sync error" state for a feature the user hasn't opted into.
export const LS_SYNC_ENGAGED = "commonplace_sync_engaged";
