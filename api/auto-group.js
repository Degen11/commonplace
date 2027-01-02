import { withApiHandler, callAnthropic, jsonOutput, readJsonOutput, checkAiDailyCap, ANTHROPIC, RATE_LIMITS } from './_shared.js';
import { autoGroupSchema, parseBody } from './_schemas.js';

const SYSTEM_PROMPT = `You filter quotes by theme. Given a theme and numbered quotes, return the matching indices as JSON. Example: {"indices":[0,3,7]}
Rules:
- Include quotes that clearly match the theme (direct or strong thematic connection)
- Return an empty list if nothing matches`;

const INDICES_SCHEMA = {
  type: 'object',
  properties: { indices: { type: 'array', items: { type: 'integer' } } },
  required: ['indices'],
  additionalProperties: false,
};

export default withApiHandler(async (req, res, { supabase, ip }) => {
  const { ok, data: body, error: validationError } = parseBody(autoGroupSchema, req.body);
  if (!ok) return res.status(400).json({ error: validationError });

  const { theme, quotes } = body;

  // Build compact quote list — index + truncated text to minimize tokens
  const quotesBlock = quotes
    .map((q, i) => `[${i}] ${q.length > 100 ? q.slice(0, 100) + '…' : q}`)
    .join('\n');

  const userContent = `Theme: "${theme}"\n\nQuotes:\n${quotesBlock}`;

  // Guard total input size
  if (userContent.length > 60000) {
    return res.status(400).json({ error: 'Input too large. Try with fewer quotes.' });
  }

  const safeBody = {
    model: ANTHROPIC.MODEL,
    max_tokens: 8192, // indices only, but 500 of them take about 2,600 tokens, plus thinking
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: userContent }],
    output_config: jsonOutput(INDICES_SCHEMA),
  };

  const capError = await checkAiDailyCap(supabase, ip);
  if (capError) return res.status(429).json({ error: capError });

  const result = await callAnthropic(safeBody);
  if (!result.ok) return res.status(result.status).json({ error: result.error });

  const output = readJsonOutput(result.data);
  if (!output.ok) return res.status(output.status).json({ error: output.error });
  const { indices } = output.value;

  if (!Array.isArray(indices) || !indices.every(i => Number.isInteger(i) && i >= 0 && i < quotes.length)) {
    return res.status(502).json({ error: 'AI returned invalid indices. Please try again.' });
  }

  // The model sometimes lists a match twice
  return res.status(200).json({ indices: [...new Set(indices)] });
}, {
  rateLimit: RATE_LIMITS.AUTO_GROUP,
  requireAnthropicKey: true,
});
