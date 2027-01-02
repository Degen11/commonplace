import { createClient } from '@supabase/supabase-js';
import { normalize } from '../src/utils/normalize.js';

// ── Config ──
export const SUPABASE_URL = 'https://aoyagemikimsycaupych.supabase.co';

export const ALLOWED_ORIGINS = [
  'https://commonplace.pro',
  'http://localhost:5173',
  'http://localhost:4173',
  'http://localhost:3000',
];

// ── Supabase client (lazy, per-request) ──
export function getSupabase() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) return null;
  return createClient(SUPABASE_URL, key);
}

// ── Rate limiting ──
const rateMap = new Map();
const RATE_MAP_MAX_SIZE = 10_000; // prevent unbounded growth from many unique IPs

function checkRateLimitInMemory(key, limit, windowSec = 60) {
  const now = Date.now();
  const windowMs = windowSec * 1000;
  // Evict expired entries — full sweep when approaching capacity
  if (rateMap.size > RATE_MAP_MAX_SIZE / 2) {
    for (const [k, entry] of rateMap) {
      if (now - entry.start > entry.windowMs) rateMap.delete(k);
    }
  }
  // Hard cap: if still over limit after cleanup, drop oldest entries.
  // Collect keys into an array first — deleting from a Map while iterating
  // its live keys iterator can skip entries or stop early in some engines.
  if (rateMap.size >= RATE_MAP_MAX_SIZE) {
    const toDelete = rateMap.size - RATE_MAP_MAX_SIZE + 1;
    const keys = Array.from(rateMap.keys()).slice(0, toDelete);
    for (const k of keys) rateMap.delete(k);
  }
  const entry = rateMap.get(key);
  if (!entry || now - entry.start > windowMs) {
    rateMap.set(key, { start: now, count: 1, windowMs });
    return true;
  }
  entry.count++;
  return entry.count <= limit;
}

// `key` names the bucket. Callers scope it per endpoint ("identify:1.2.3.4")
// so each endpoint's limit applies on its own — a single shared per-IP bucket
// let whichever endpoint opened the window set the budget for all of them.
export async function checkRateLimit(key, limit, supabase, windowSec = 60) {
  if (!supabase) return checkRateLimitInMemory(key, limit, windowSec);
  try {
    const { data, error } = await supabase.rpc('check_rate_limit', {
      p_ip: key,
      p_limit: limit,
      p_window_sec: windowSec,
    });
    if (error) throw error;
    return data;
  } catch {
    // Supabase unavailable — still enforce rate limits in-memory.
    // In serverless environments this is per-instance (weaker), but
    // better than allowing unlimited requests through.
    return checkRateLimitInMemory(key, limit, windowSec);
  }
}

// Best-effort IP validation — reject obviously spoofed values
function looksLikeIp(ip) {
  if (!ip || ip.length > 45) return false;
  // IPv4 or IPv6 (loose check — just reject garbage)
  return /^[\d.:a-fA-F]+$/.test(ip);
}

// ── CORS helpers ──
export function setCorsHeaders(req, res, methods = 'POST, OPTIONS') {
  const origin = req.headers['origin'] || '';
  // Always, or the CDN could answer one origin with a response cached for another
  res.setHeader('Vary', 'Origin');
  if (ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  res.setHeader('Access-Control-Allow-Methods', methods);
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Requested-With, X-Device-Id');
  res.setHeader('Access-Control-Max-Age', '86400');
}

// ── Common security checks ──
export function validateOrigin(req) {
  const origin = req.headers['origin'] || '';
  const referer = req.headers['referer'] || '';
  // Parse referer origin properly to prevent subdomain spoofing
  // (e.g. "https://commonplace.pro.evil.com/" must not pass)
  let refererOrigin = '';
  try { refererOrigin = new URL(referer).origin; } catch { /* invalid referer */ }
  return ALLOWED_ORIGINS.some(o => origin === o || refererOrigin === o);
}

export function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for']?.split(',')[0]?.trim();
  if (forwarded && looksLikeIp(forwarded)) return forwarded;
  return req.socket?.remoteAddress || 'unknown';
}

// ── Anthropic API configuration ──
export const ANTHROPIC = {
  URL: 'https://api.anthropic.com/v1/messages',
  MODEL: 'claude-haiku-5-5',
  VERSION: '2023-06-01',
  TIMEOUT_MS: 30_000,
};

// ── Anthropic API call helper ──
// Shared scaffolding for endpoints that proxy to Claude: headers, timeout,
// and upstream-error → client-response mapping.
// Returns { ok: true, data } on success, or { ok: false, status, error }
// where status/error are ready to send to the client.
export async function callAnthropic(payload, { timeoutMs = ANTHROPIC.TIMEOUT_MS } = {}) {
  let response;
  try {
    response = await fetch(ANTHROPIC.URL, {
      method: 'POST',
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': ANTHROPIC.VERSION,
      },
      body: JSON.stringify(payload),
    });
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      return { ok: false, status: 504, error: 'AI service took too long. Please try again.' };
    }
    console.error('Anthropic fetch error:', error?.message || 'unknown');
    return { ok: false, status: 500, error: ERROR_MESSAGES.AI_UNREACHABLE };
  }

  if (!response.ok) {
    console.error('Anthropic API error:', response.status);
    if (response.status === 429) {
      return { ok: false, status: 429, retryAfter: 30, error: 'AI rate limit reached. Please wait a moment and try again.' };
    }
    if (response.status === 401) {
      return { ok: false, status: 502, error: 'AI authentication failed. Please contact support.' };
    }
    if (response.status === 529 || response.status === 503) {
      return { ok: false, status: 503, error: 'AI service is overloaded. Please try again shortly.' };
    }
    return { ok: false, status: 502, error: 'AI service temporarily unavailable. Please try again.' };
  }

  try {
    return { ok: true, data: await response.json() };
  } catch {
    console.error('Anthropic returned a non-JSON response');
    return { ok: false, status: 502, error: 'AI returned an unexpected response format. Please try again.' };
  }
}

// ── Structured output ──
// Request settings shared by the AI endpoints. The model thinks before it
// answers, and that counts toward max_tokens and the timeout; both jobs are
// simple, high-volume ones, so they run at low effort.
export function jsonOutput(schema) {
  return { effort: 'low', format: { type: 'json_schema', schema } };
}

// Reads the JSON a jsonOutput() request asked for.
// Returns { ok: true, value } or { ok: false, status, error } like callAnthropic.
// Only a finished reply matches the schema: one that was declined or cut off
// can hold partial JSON. Thinking blocks can come before the text.
export function readJsonOutput(data) {
  if (data?.stop_reason === 'refusal') {
    console.error('Anthropic declined the request:', data.stop_details?.category || 'unknown');
    // A 4xx, so the client doesn't spend a second call on the same refusal
    return { ok: false, status: 422, error: ERROR_MESSAGES.AI_DECLINED };
  }
  const text = Array.isArray(data?.content) ? data.content.findLast(b => b.type === 'text')?.text : null;
  if (data?.stop_reason === 'end_turn' && text) {
    try {
      return { ok: true, value: JSON.parse(text) };
    } catch { /* reported below */ }
  }
  console.error('Anthropic returned no usable JSON, stop_reason:', data?.stop_reason);
  return { ok: false, status: 502, error: 'AI returned an unexpected response format. Please try again.' };
}

// ── Per-endpoint rate limits (requests per minute) ──
// Each has its own bucket per IP (the name keys it).
export const RATE_LIMITS = {
  IDENTIFY:   { name: 'identify',   limit: 30 },
  SYNC:       { name: 'sync',       limit: 60 },
  SHARE:      { name: 'share',      limit: 15 },
  AUTO_GROUP: { name: 'auto-group', limit: 15 },
  LOOKUP:     { name: 'lookup',     limit: 60 },
  FETCH_URL:  { name: 'fetch-url',  limit: 15 },
  OG:         { name: 'og',         limit: 120 },
  SHARE_PAGE: { name: 'share-page', limit: 120 },
};

// ── Daily caps on paid AI calls (identify + auto-group combined) ──
// Per-minute per-IP limits alone don't bound spend: anyone rotating IPs can
// keep calling. So there's a global bucket with a 24h window, and a flood can
// cost at most AI_DAILY_LIMIT calls a day. But a global bucket on its own lets
// one client drain it in under an hour and lock every user out of AI for the
// rest of the day, so each IP also gets its own daily share, checked first:
// one client hits its own limit long before it can exhaust the site-wide cap.
// Override with the AI_DAILY_LIMIT / AI_DAILY_LIMIT_PER_IP env vars.
const DEFAULT_AI_DAILY_LIMIT = 2000;
// Each batch identifies up to 10 entries, so 200 calls is ~2,000 AI-identified
// entries a day per IP: far above normal use, and 10% of the global cap
const DEFAULT_AI_DAILY_LIMIT_PER_IP = 200;
const DAY_SEC = 86400;

function positiveIntEnv(name, fallback) {
  const n = Number.parseInt(process.env[name], 10);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}
export function aiDailyLimit() {
  return positiveIntEnv('AI_DAILY_LIMIT', DEFAULT_AI_DAILY_LIMIT);
}
export function aiDailyLimitPerIp() {
  return positiveIntEnv('AI_DAILY_LIMIT_PER_IP', DEFAULT_AI_DAILY_LIMIT_PER_IP);
}

// Call after validating the request body, right before calling Anthropic, so
// invalid requests (e.g. InputPhase's pre-warm ping) don't use up the caps.
// Returns null when the call may go ahead, else the error message for a 429.
// The per-IP bucket is checked first, so a client over its own share never
// spends from the global bucket.
export async function checkAiDailyCap(supabase, ip) {
  if (!(await checkRateLimit(`ai-daily:${ip}`, aiDailyLimitPerIp(), supabase, DAY_SEC))) {
    return ERROR_MESSAGES.AI_DAILY_LIMIT_PER_IP;
  }
  if (!(await checkRateLimit('global:ai-daily', aiDailyLimit(), supabase, DAY_SEC))) {
    return ERROR_MESSAGES.AI_DAILY_LIMIT;
  }
  return null;
}

// ── Standardized error messages ──
export const ERROR_MESSAGES = {
  RATE_LIMITED:        'Too many requests. Please wait a moment and try again.',
  AI_DAILY_LIMIT:      'AI identification is at capacity for today. Please try again tomorrow.',
  AI_DAILY_LIMIT_PER_IP: "You've reached today's AI identification limit. Please try again tomorrow.",
  FORBIDDEN:           'Forbidden',
  METHOD_NOT_ALLOWED:  'Method not allowed',
  INVALID_CONTENT_TYPE:'Content-Type must be application/json',
  SERVICE_NOT_CONFIGURED: 'Service not configured',
  STORAGE_NOT_CONFIGURED: 'Storage not configured',
  AI_UNREACHABLE:      'Failed to reach AI service',
  AI_DECLINED:         'The AI declined to work on this text. You can fill it in by hand.',
};

// ── Text normalization for cache keys ──
// The same normalize() the client uses (src/utils/normalize.js), so cache keys
// written here match what the client looks up.
export { normalize as normalizeForCache };

// ── API handler middleware ──
// Wraps a handler with CORS, method validation, origin check, CSRF check,
// and rate limiting. Eliminates the boilerplate repeated in every endpoint.
//
// Options:
//   methods      — allowed HTTP methods (default: ['POST'])
//   requireJson  — enforce Content-Type: application/json (default: true for POST)
//   requireAuth  — validate origin + CSRF header (default: true)
//                   Can be a function (req) => boolean for conditional auth (e.g. share GET)
//   rateLimit    — { name, limit }: requests per minute per IP, bucketed by
//                   endpoint name; or null to skip (default: null)
//   requireSupabase — return error if Supabase is unavailable (default: false)
//   requireAnthropicKey — return error if ANTHROPIC_API_KEY is missing (default: false)
//
export function withApiHandler(handler, {
  methods = ['POST'],
  requireJson = null,
  requireAuth = true,
  rateLimit = null,
  requireSupabase = false,
  requireAnthropicKey = false,
} = {}) {
  // Default requireJson: true for POST-only endpoints, false otherwise
  if (requireJson === null) {
    requireJson = methods.length === 1 && methods[0] === 'POST';
  }

  const allowedMethods = [...methods, 'OPTIONS'].join(', ');

  return async (req, res) => {
    setCorsHeaders(req, res, allowedMethods);
    if (req.method === 'OPTIONS') return res.status(204).end();
    if (!methods.includes(req.method)) {
      return res.status(405).json({ error: ERROR_MESSAGES.METHOD_NOT_ALLOWED });
    }

    // Auth check — can be boolean or a function of (req) for conditional auth
    const needsAuth = typeof requireAuth === 'function' ? requireAuth(req) : requireAuth;
    if (needsAuth) {
      if (!validateOrigin(req)) return res.status(403).json({ error: ERROR_MESSAGES.FORBIDDEN });
      if (!req.headers['x-requested-with']) return res.status(403).json({ error: ERROR_MESSAGES.FORBIDDEN });
    }

    // Content-Type check for methods with a body
    if (requireJson && req.method !== 'GET') {
      const ct = req.headers['content-type'] || '';
      if (!ct.includes('application/json')) {
        return res.status(415).json({ error: ERROR_MESSAGES.INVALID_CONTENT_TYPE });
      }
    }

    if (requireAnthropicKey && !process.env.ANTHROPIC_API_KEY) {
      return res.status(500).json({ error: ERROR_MESSAGES.SERVICE_NOT_CONFIGURED });
    }

    const supabase = requireSupabase || rateLimit ? getSupabase() : null;
    if (requireSupabase && !supabase) {
      return res.status(500).json({ error: ERROR_MESSAGES.STORAGE_NOT_CONFIGURED });
    }

    const ip = getClientIp(req);
    if (rateLimit) {
      if (!(await checkRateLimit(`${rateLimit.name}:${ip}`, rateLimit.limit, supabase))) {
        // Worth waiting for, unlike the daily AI cap, so only this says when to retry
        res.setHeader('Retry-After', '60');
        return res.status(429).json({ error: ERROR_MESSAGES.RATE_LIMITED });
      }
    }

    return handler(req, res, { supabase, ip });
  };
}
