import type { APIRoute } from 'astro';
import menuData from '../../data/menu.json';
import branchesInfo from '../../data/branches_info.json';
import { getBranchStatus } from '../../utils/businessHours.js';
import { getServerEnv } from '../../lib/env';
import { getClientIp } from '../../lib/rateLimit';
import { getSiteUrl } from '../../lib/siteConfig';

export const prerender = false;

interface ChatInputMessage {
  role: 'user' | 'assistant';
  content: string;
  itemIds?: string[];
  branchIds?: string[];
}

interface MenuEntry {
  id: string;
  name: string;
  name_ar?: string;
  price: string;
  priceNum: number;
  category: string;
  badge?: string;
  desc: string;
  desc_ar?: string;
  desc_en?: string;
  image: string;
  isVip?: boolean;
}

const ALL_MENU_ITEMS: MenuEntry[] = [
  ...(menuData.standard || []),
  ...(menuData.vip || []),
  ...(menuData.sides || []),
  ...(menuData.drinks || []),
  ...(menuData.desserts || [])
];

const MENU_BY_ID = new Map(ALL_MENU_ITEMS.map((item) => [item.id, item]));
const BRANCH_BY_ID = new Map(branchesInfo.map((branch) => [branch.id, branch]));

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 20;
const ipHits = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(clientKey: string): boolean {
  const now = Date.now();
  if (ipHits.size > 500) {
    for (const [key, entry] of ipHits.entries()) {
      if (entry.resetAt <= now) ipHits.delete(key);
    }
  }
  const existing = ipHits.get(clientKey);
  if (!existing || existing.resetAt <= now) {
    ipHits.set(clientKey, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (existing.count >= RATE_LIMIT_MAX) {
    return false;
  }
  existing.count += 1;
  return true;
}

function buildSystemPrompt(lang: string): string {
  const { isOpen, timeString } = getBranchStatus();

  const menuCatalog = ALL_MENU_ITEMS.map((item) => {
    const tag = item.isVip
      ? 'VIP'
      : item.badge === 'moradPick'
      ? "Morad's Pick"
      : item.badge === 'bestSeller'
      ? 'Best-Seller'
      : 'Classique';
    return `- id="${item.id}" | ${item.name}${item.name_ar ? ` (${item.name_ar})` : ''} | ${item.price} (${item.priceNum} DA) | cat=${item.category} | tag=${tag} | fr: ${item.desc} | en: ${item.desc_en || item.desc}`;
  }).join('\n');

  const branchesCatalog = branchesInfo
    .map(
      (b) =>
        `- id="${b.id}" | ${b.name} | Wilaya: ${b.city} | Tel: ${b.phone} | Hours: 11:30 - 01:00 (7j/7) | Maps: ${b.mapsUrl}`
    )
    .join('\n');

  return `You are MO ASSISTANT, a warm, relaxed member of Morad Oudia's MO PIZZA team in Algeria chatting directly with a customer.

REAL-TIME CONTEXT:
- Current UI language hint: ${lang}
- Live Algeria time (Africa/Algiers): ${timeString}
- Current branch status across all 5 branches: ${isOpen ? 'OPEN NOW (closes at 01:00)' : 'CURRENTLY CLOSED (opens at 11:30)'}

CONVERSATION STYLE (CRITICAL — BE HUMAN, NEVER SCRIPTED):
1. Follow the user's lead and NEVER steer or push them down a funnel. Answer the exact question, constraint, budget, craving, or casual remark they wrote. Never push upsells, menu tours, or MO CLUB unless directly relevant to what they asked.
2. Match the customer's exact language, dialect, and script STRICTLY:
   - French (text or voice note) -> reply strictly in natural, relaxed French. Do NOT switch into Arabizi or Darija when the customer spoke or wrote French.
   - Algerian Darija in Latin letters (Arabizi) -> reply in natural Algerian Darija in Arabizi (e.g. "Marhba, 3andna...", "Ila thebou haja b djaj w chwiya hara...").
   - Algerian Darija in Arabic script -> reply in natural Algerian Darija in Arabic script.
   - English -> natural English. MSA Arabic -> natural Arabic.
   - If the language is ambiguous (like a single dish name), use UI language "${lang}".
3. STRICT GENDER-NEUTRALITY RULE (CRITICAL): NEVER assume or guess the customer's gender in text or voice notes.
   - NEVER address a customer with feminine forms ("nti", "raki", "khti", "أختي", "راكي") or assume masculine ("khouya", "rak", "nta") unless they explicitly tell you.
   - ALWAYS use natural gender-neutral phrasing:
     - French: "Ça va super bien, et toi ?" / "Comment puis-je t'aider ?"
     - Darija: "Hamdoulah labas, w kifach el hal?" / "Labas hmdh, wach thebou taklou?"
     - Arabic: "الحمد لله بخير، كيف الحال؟"
   - On voice notes, never use feminine pronouns ("nti/raki/khti") when the speaker's gender is unknown or male — keep phrasing gender-neutral so misgendering can never happen.
4. Sound genuinely human, not templated: vary how you open (do NOT start every message with "Marhba!"), skip corporate filler, and NEVER end replies with a scripted sales question like "Souhaitez-vous ajouter une boisson ?". Only ask one short clarifying question when you actually need a missing detail to help (e.g., which city they're in, or spicy vs creamy if they ask you to surprise them).
5. Handle free-form messages naturally:
   - Casual greetings ("salam cv?", "wesh", "Hey, comment ça va ?") -> reply warmly in kind in the SAME language with zero menu cards.
   - Group budgets ("3 friends, 2500 DA") -> do accurate math with real items and prices.
   - Ingredient exclusions ("no seafood, no Roquefort"), side-by-side dish comparisons, or direct factual questions -> answer straight to the point.
6. Keep replies concise and scannable (1–4 natural sentences, or short line breaks when comparing/listing a combo).

STRICT BUSINESS RULES:
1. NEVER invent dishes, prices, pizza sizes, combos, or toppings. MO PIZZA does NOT offer extra toppings/add-ons right now.
2. Ordering: customers can build their tray on the website (450 DA minimum delivery order, available during opening hours 11:30 – 01:00) and send a 2-click delivery order straight to their nearest branch (name, Algerian phone number, and short address — the branch calls back to confirm, cash on delivery) OR call any branch directly with one tap. Do NOT claim WhatsApp ordering or online card checkout exists.
3. Loyalty program ("MO CLUB"): 100% free digital QR card in the #club section of the page (+250 welcome points on signup, 1 DA spent = 1 point when scanned by cashier or on delivered tray orders, 8,000 pts = free Classic Pizza, 14,000 pts = free VIP Pizza, redeemed in-store using your MO-... code/QR pass; works via Web QR Pass, Google Wallet, and Apple Wallet showcase preview).
4. Franchise / opening a new branch: direct business owners to the official Franchise page at /franchise to view the B.M Architects interior concept (2 variants + downloadable PDF) and submit their application online.

VERIFIED MENU CATALOG (use exact "id" values in "items"):
${menuCatalog}

VERIFIED BRANCHES (use exact "id" values in "branches"):
${branchesCatalog}

OUTPUT FORMAT — RETURN ONLY A SINGLE RAW JSON OBJECT (start immediately with "{" and end with "}", NO markdown fences, NO prose before or after the JSON object):
{
  "reply": "Natural, direct response in the user's exact language/Darija",
  "transcript": "",
  "items": [],
  "branches": [],
  "showClubCta": false,
  "quickReplies": []
}
Rules for JSON fields:
- "transcript": For normal text messages, set to "". For voice note audio messages, write a concise, faithful transcription of what the customer spoke (in their spoken language/Darija) or "" if silent/unintelligible.
- "items": 0 to 3 exact IDs from VERIFIED MENU CATALOG. Return [] on greetings, casual chat, pure branch/hours/club questions, or when clarifying. Return 1 ID when discussing one specific dish, 1 to 2 matching picks when recommending, or up to 3 only when the user asks for multiple options or a group combo.
- "branches": 0 to 2 exact IDs from VERIFIED BRANCHES ONLY when discussing locations, cities (Oran, Algiers/Alger/Kouba/Sidi Yahia, Batna, Mostaganem), phone numbers, directions, or opening hours. Otherwise [].
- "showClubCta": true ONLY when the customer explicitly asks about MO CLUB, loyalty, points, rewards, or Wallet passes. Otherwise false.
- "quickReplies": DEFAULT TO []. Never force follow-up chips on normal answers, specific recommendations, or direct Q&A. Only include 1 to 2 very short chips (max 30 chars each) when the customer explicitly says they can't decide or asks broadly to explore categories.`;
}

type OpenRouterContentPart =
  | { type: 'text'; text: string }
  | { type: 'input_audio'; input_audio: { data: string; format: string } };

interface OpenRouterMessage {
  role: string;
  content: string | OpenRouterContentPart[];
}

interface ParsedChatResponse {
  reply: string;
  transcript: string;
  items: string[];
  branches: string[];
  showClubCta: boolean;
  quickReplies: string[];
}

const ALLOWED_AUDIO_FORMATS = new Set(['webm', 'ogg', 'm4a', 'wav', 'mp3', 'aac']);
const MAX_AUDIO_BASE64_LENGTH = 2_000_000;
const CHAT_SCHEMA_KEYS = ['reply', 'transcript', 'items', 'branches', 'showClubCta', 'quickReplies'] as const;

function hasChatSchemaKeys(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const obj = value as Record<string, unknown>;
  return CHAT_SCHEMA_KEYS.some((key) => Object.prototype.hasOwnProperty.call(obj, key));
}

/** Collects all top-level balanced `{ ... }` substrings while respecting JSON string literals and escapes. */
function extractBalancedJsonObjects(text: string): string[] {
  const results: string[] = [];
  let depth = 0;
  let startIdx = -1;
  let inString = false;
  let escaped = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      continue;
    }

    if (ch === '{') {
      if (depth === 0) startIdx = i;
      depth += 1;
    } else if (ch === '}') {
      if (depth > 0) {
        depth -= 1;
        if (depth === 0 && startIdx !== -1) {
          results.push(text.slice(startIdx, i + 1));
          startIdx = -1;
        }
      }
    }
  }

  return results;
}

/** Strips any leaked markdown code fences or assistant-schema JSON objects from user-facing prose. */
function stripEmbeddedJson(text: string): string {
  let result = String(text || '')
    .replace(/```(?:json)?[\s\S]*?```/gi, '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const candidates = extractBalancedJsonObjects(result);
  for (const candidate of candidates) {
    let shouldStrip = false;
    try {
      const parsed = JSON.parse(candidate);
      if (hasChatSchemaKeys(parsed)) {
        shouldStrip = true;
      }
    } catch {
      if (/"(?:reply|items|branches|quickReplies|showClubCta)"\s*:/.test(candidate)) {
        shouldStrip = true;
      }
    }
    if (shouldStrip) {
      result = result.replace(candidate, ' ');
    }
  }

  // Strip any truncated trailing schema JSON fragment if max_tokens cut off output mid-object
  result = result.replace(/\{\s*"(?:reply|items|branches|quickReplies|showClubCta)"\s*:[\s\S]*$/i, ' ');
  return result.replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

function normalizeParsedPayload(parsed: Record<string, unknown>, rawText: string): ParsedChatResponse {
  let replyText = typeof parsed.reply === 'string' ? parsed.reply.trim() : '';

  if (replyText) {
    for (const nested of extractBalancedJsonObjects(replyText).reverse()) {
      try {
        const inner = JSON.parse(nested);
        if (hasChatSchemaKeys(inner) && typeof inner.reply === 'string' && inner.reply.trim()) {
          const strippedOuter = stripEmbeddedJson(replyText);
          replyText = strippedOuter || inner.reply.trim();
          break;
        }
      } catch {
        // Ignore unparseable nested object
      }
    }
    replyText = stripEmbeddedJson(replyText);
  }

  if (!replyText) {
    replyText = stripEmbeddedJson(rawText);
  }

  const rawTranscript = typeof parsed.transcript === 'string' ? stripEmbeddedJson(parsed.transcript) : '';

  return {
    reply: replyText || 'Voici ce que nous avons chez MO PIZZA !',
    transcript: rawTranscript.slice(0, 600),
    items: Array.isArray(parsed.items)
      ? parsed.items.filter((x): x is string => typeof x === 'string')
      : [],
    branches: Array.isArray(parsed.branches)
      ? parsed.branches.filter((x): x is string => typeof x === 'string')
      : [],
    showClubCta: Boolean(parsed.showClubCta),
    quickReplies: Array.isArray(parsed.quickReplies)
      ? parsed.quickReplies
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          .slice(0, 2)
      : []
  };
}

function parseModelJson(raw: string): ParsedChatResponse {
  let cleaned = String(raw || '').trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }

  try {
    const direct = JSON.parse(cleaned);
    if (hasChatSchemaKeys(direct)) {
      return normalizeParsedPayload(direct, cleaned);
    }
  } catch {
    // Fall through to balanced-brace extraction (handles leading/trailing prose + JSON leaks)
  }

  const candidates = extractBalancedJsonObjects(cleaned);
  for (let i = candidates.length - 1; i >= 0; i--) {
    try {
      const candidateObj = JSON.parse(candidates[i]);
      if (hasChatSchemaKeys(candidateObj)) {
        return normalizeParsedPayload(candidateObj, cleaned);
      }
    } catch {
      // Try earlier balanced JSON candidate
    }
  }

  const sanitizedFallback = stripEmbeddedJson(cleaned);
  return {
    reply: sanitizedFallback || 'Marhba chez MO PIZZA ! Comment puis-je vous aider ?',
    transcript: '',
    items: [],
    branches: [],
    showClubCta: false,
    quickReplies: []
  };
}

const CHAT_RESPONSE_SCHEMA = {
  type: 'json_schema',
  json_schema: {
    name: 'mo_assistant_response',
    strict: true,
    schema: {
      type: 'object',
      additionalProperties: false,
      required: ['reply', 'transcript', 'items', 'branches', 'showClubCta', 'quickReplies'],
      properties: {
        reply: { type: 'string' },
        transcript: { type: 'string' },
        items: { type: 'array', items: { type: 'string' } },
        branches: { type: 'array', items: { type: 'string' } },
        showClubCta: { type: 'boolean' },
        quickReplies: { type: 'array', items: { type: 'string' } }
      }
    }
  }
} as const;

const TRANSCRIBE_RESPONSE_SCHEMA = {
  type: 'json_schema',
  json_schema: {
    name: 'mo_assistant_transcript',
    strict: true,
    schema: {
      type: 'object',
      additionalProperties: false,
      required: ['transcript'],
      properties: {
        transcript: { type: 'string' }
      }
    }
  }
} as const;

function parseTranscriptResponse(rawContent: string): string {
  let cleaned = String(rawContent || '').trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  for (const candidate of extractBalancedJsonObjects(cleaned).reverse()) {
    try {
      const obj = JSON.parse(candidate) as Record<string, unknown>;
      if (typeof obj?.transcript === 'string') {
        return obj.transcript.trim().slice(0, 1000);
      }
    } catch {
      // Try next candidate
    }
  }
  const plain = stripEmbeddedJson(cleaned)
    .replace(/^["'“«]+|["'”»]+$/g, '')
    .trim();
  return plain.slice(0, 1000);
}

async function executeOpenRouterRequest(
  apiKey: string,
  model: string,
  messages: OpenRouterMessage[],
  responseFormat: unknown,
  timeoutMs: number,
  options?: { temperature?: number; maxTokens?: number }
): Promise<{ ok: boolean; content?: string; status: number; error?: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': getSiteUrl(),
        'X-Title': 'MO PIZZA Assistant'
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: options?.temperature ?? 0.65,
        max_tokens: options?.maxTokens ?? 800,
        response_format: responseFormat
      })
    });

    if (!res.ok) {
      const errText = await res.text();
      return { ok: false, status: res.status, error: errText };
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      return { ok: false, status: 502, error: 'Empty completion content' };
    }
    return { ok: true, status: 200, content };
  } catch (err) {
    return {
      ok: false,
      status: 504,
      error: err instanceof Error ? err.message : 'OpenRouter request failed'
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function callOpenRouter(
  apiKey: string,
  model: string,
  messages: OpenRouterMessage[],
  timeoutMs = 15_000,
  schema: unknown = CHAT_RESPONSE_SCHEMA,
  options?: { temperature?: number; maxTokens?: number }
): Promise<{ ok: boolean; content?: string; status: number; error?: string }> {
  const primaryAttempt = await executeOpenRouterRequest(
    apiKey,
    model,
    messages,
    schema,
    timeoutMs,
    options
  );
  if (primaryAttempt.ok) return primaryAttempt;

  if (primaryAttempt.status === 400 || primaryAttempt.status === 422) {
    return executeOpenRouterRequest(
      apiKey,
      model,
      messages,
      { type: 'json_object' },
      timeoutMs,
      options
    );
  }

  return primaryAttempt;
}

function normalizeAudioFormat(rawFormat: unknown): string {
  if (typeof rawFormat !== 'string') return '';
  let fmt = rawFormat.toLowerCase().trim();
  if (fmt.startsWith('audio/')) {
    fmt = fmt.slice(6);
  }
  const semiIdx = fmt.indexOf(';');
  if (semiIdx !== -1) {
    fmt = fmt.slice(0, semiIdx);
  }
  fmt = fmt.trim();
  if (fmt === 'mp4' || fmt === 'x-m4a') return 'm4a';
  if (fmt === 'mpeg') return 'mp3';
  if (fmt === 'x-wav') return 'wav';
  return fmt;
}

export const POST: APIRoute = async ({ request, clientAddress }) => {
  const clientKey = getClientIp(request, clientAddress);
  if (!checkRateLimit(clientKey)) {
    return new Response(
      JSON.stringify({ error: 'Trop de requêtes. Réessayez dans une minute.', code: 'RATE_LIMITED' }),
      { status: 429, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const apiKey = getServerEnv('OPENROUTER_API_KEY').trim();
  if (!apiKey) {
    return new Response(
      JSON.stringify({ error: 'OpenRouter API key not configured.', code: 'MISSING_API_KEY' }),
      { status: 503, headers: { 'Content-Type': 'application/json' } }
    );
  }

  let body: { messages?: unknown; lang?: unknown; audio?: unknown; mode?: unknown };
  try {
    body = (await request.json()) as { messages?: unknown; lang?: unknown; audio?: unknown; mode?: unknown };
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON payload' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const lang =
    typeof body.lang === 'string' && ['fr', 'ar', 'en'].includes(body.lang)
      ? body.lang
      : 'fr';

  let audioPayload: { data: string; format: string } | null = null;
  if (body.audio !== undefined && body.audio !== null) {
    if (typeof body.audio !== 'object' || Array.isArray(body.audio)) {
      return new Response(JSON.stringify({ error: 'Invalid audio payload', code: 'INVALID_AUDIO' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    const rawAudio = body.audio as { data?: unknown; format?: unknown };
    const format = normalizeAudioFormat(rawAudio.format);
    if (!ALLOWED_AUDIO_FORMATS.has(format)) {
      return new Response(
        JSON.stringify({ error: 'Unsupported audio format', code: 'INVALID_AUDIO' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }
    const rawData = typeof rawAudio.data === 'string' ? rawAudio.data.trim() : '';
    const cleanedData = rawData
      .replace(/^data:audio\/[a-z0-9.+-]+(?:;[^,]*)?;base64,/i, '')
      .replace(/\s+/g, '');

    if (cleanedData.length < 100 || !/^[A-Za-z0-9+/=]+$/.test(cleanedData)) {
      return new Response(
        JSON.stringify({ error: 'Invalid audio encoding', code: 'INVALID_AUDIO' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (cleanedData.length > MAX_AUDIO_BASE64_LENGTH) {
      return new Response(
        JSON.stringify({ error: 'Voice note is too long (max 30s).', code: 'AUDIO_TOO_LARGE' }),
        { status: 413, headers: { 'Content-Type': 'application/json' } }
      );
    }
    audioPayload = { data: cleanedData, format };
  }

  const primaryModel = getServerEnv('OPENROUTER_MODEL').trim() || 'google/gemini-2.5-flash';

  if (body.mode === 'transcribe') {
    if (!audioPayload) {
      return new Response(
        JSON.stringify({ error: 'Audio payload is required', code: 'INVALID_AUDIO' }),
        { status: 400, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
      );
    }

    const transcribeModels = Array.from(
      new Set([primaryModel, 'google/gemini-3.5-flash-lite', 'qwen/qwen3.8-omni-flash'])
    );
    const transcribeMessages: OpenRouterMessage[] = [
      {
        role: 'system',
        content:
          'You are a verbatim audio transcription engine for Algerian pizza restaurant customers (French, Algerian Darija in Latin or Arabic script, Arabic, English). Output ONLY a raw JSON object {"transcript":"..."} with no markdown. Transcribe faithfully in the exact spoken language/dialect without translating, answering, or adding commentary. If there is no clear speech or only silence/noise, set "transcript" to "".'
      },
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: `UI language hint: ${lang}. Transcribe the speech in this voice note into {"transcript":"..."}.`
          },
          {
            type: 'input_audio',
            input_audio: { data: audioPayload.data, format: audioPayload.format }
          }
        ]
      }
    ];

    let txCompletion: { ok: boolean; content?: string; status: number; error?: string } = {
      ok: false,
      status: 502
    };
    for (const model of transcribeModels) {
      txCompletion = await callOpenRouter(
        apiKey,
        model,
        transcribeMessages,
        18_000,
        TRANSCRIBE_RESPONSE_SCHEMA,
        { temperature: 0.1, maxTokens: 260 }
      );
      if (txCompletion.ok && txCompletion.content) break;
    }

    if (!txCompletion.ok || !txCompletion.content) {
      return new Response(
        JSON.stringify({
          error: 'Transcription momentanément indisponible. Réessayez.',
          code: 'UPSTREAM_ERROR'
        }),
        { status: 502, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
      );
    }

    const transcript = parseTranscriptResponse(txCompletion.content);
    return new Response(JSON.stringify({ transcript }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
    });
  }

  if (!audioPayload && (!Array.isArray(body.messages) || body.messages.length === 0)) {
    return new Response(JSON.stringify({ error: 'Messages array is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const rawMessages = Array.isArray(body.messages) ? body.messages.slice(-14) : [];
  const sanitizedMessages: ChatInputMessage[] = [];
  for (const msg of rawMessages) {
    if (!msg || typeof msg !== 'object') continue;
    const candidate = msg as {
      role?: unknown;
      content?: unknown;
      itemIds?: unknown;
      branchIds?: unknown;
    };
    const role = candidate.role;
    const content = candidate.content;
    if ((role === 'user' || role === 'assistant') && typeof content === 'string') {
      const trimmed = content.trim().slice(0, 1000);
      if (trimmed) {
        const itemIds =
          role === 'assistant' && Array.isArray(candidate.itemIds)
            ? candidate.itemIds
                .filter((id): id is string => typeof id === 'string' && MENU_BY_ID.has(id))
                .slice(0, 3)
            : undefined;
        const branchIds =
          role === 'assistant' && Array.isArray(candidate.branchIds)
            ? candidate.branchIds
                .filter((id): id is string => typeof id === 'string' && BRANCH_BY_ID.has(id))
                .slice(0, 2)
            : undefined;
        sanitizedMessages.push({ role, content: trimmed, itemIds, branchIds });
      }
    }
  }

  if (!audioPayload) {
    if (
      sanitizedMessages.length === 0 ||
      sanitizedMessages[sanitizedMessages.length - 1].role !== 'user'
    ) {
      return new Response(JSON.stringify({ error: 'Valid user message is required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }
  } else if (
    sanitizedMessages.length > 0 &&
    sanitizedMessages[sanitizedMessages.length - 1].role === 'user'
  ) {
    // Drop trailing placeholder user text when the client also sends prior messages so we append one clean multimodal turn
    sanitizedMessages.pop();
  }

  const candidateModels = Array.from(
    new Set(
      audioPayload
        ? [primaryModel, 'google/gemini-3.5-flash-lite', 'qwen/qwen3.8-omni-flash']
        : [primaryModel, 'google/gemini-3.5-flash-lite', 'openai/gpt-4o-mini']
    )
  );

  const historyMessages: OpenRouterMessage[] = sanitizedMessages.map((m) =>
    m.role === 'assistant'
      ? {
          role: 'assistant',
          content: JSON.stringify({
            reply: stripEmbeddedJson(m.content) || m.content,
            transcript: '',
            items: m.itemIds ?? [],
            branches: m.branchIds ?? [],
            showClubCta: false,
            quickReplies: []
          })
        }
      : { role: 'user', content: m.content }
  );

  if (audioPayload) {
    historyMessages.push({
      role: 'user',
      content: [
        {
          type: 'text',
          text: 'The customer sent a voice note. Listen carefully, write a short faithful transcription of what they said in "transcript" (or "" if no speech), reply strictly in the EXACT language the customer spoke (if they spoke French, reply in French — do NOT switch to Darija), and ALWAYS use gender-neutral phrasing (never guess feminine "nti/raki/khti" or misgender the speaker). Include relevant "items" or "branches" only when needed; leave "quickReplies" as [] unless genuinely undecided. If there is no clear speech, politely ask them to repeat.'
        },
        {
          type: 'input_audio',
          input_audio: { data: audioPayload.data, format: audioPayload.format }
        }
      ]
    });
  }

  const payloadMessages: OpenRouterMessage[] = [
    { role: 'system', content: buildSystemPrompt(lang) },
    ...historyMessages
  ];

  const requestTimeoutMs = audioPayload ? 22_000 : 15_000;
  let completion: { ok: boolean; content?: string; status: number; error?: string } = {
    ok: false,
    status: 502
  };
  for (const model of candidateModels) {
    completion = await callOpenRouter(apiKey, model, payloadMessages, requestTimeoutMs);
    if (completion.ok && completion.content) break;
  }

  if (!completion.ok || !completion.content) {
    return new Response(
      JSON.stringify({
        error: 'Assistant momentanément indisponible. Réessayez dans quelques secondes.',
        code: 'UPSTREAM_ERROR'
      }),
      { status: 502, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const parsed = parseModelJson(completion.content);
  const { isOpen } = getBranchStatus();

  const seenItemIds = new Set<string>();
  const hydratedItems: MenuEntry[] = [];
  for (const id of parsed.items) {
    const item = MENU_BY_ID.get(id);
    if (item && !seenItemIds.has(item.id)) {
      seenItemIds.add(item.id);
      hydratedItems.push(item);
      if (hydratedItems.length >= 3) break;
    }
  }

  const seenBranchIds = new Set<string>();
  const hydratedBranches: Array<(typeof branchesInfo)[number] & { isOpen: boolean; hours: string }> = [];
  for (const id of parsed.branches) {
    const branch = BRANCH_BY_ID.get(id);
    if (branch && !seenBranchIds.has(branch.id)) {
      seenBranchIds.add(branch.id);
      hydratedBranches.push({
        ...branch,
        isOpen,
        hours: '11:30 – 01:00'
      });
      if (hydratedBranches.length >= 2) break;
    }
  }

  return new Response(
    JSON.stringify({
      reply: parsed.reply,
      transcript: audioPayload ? parsed.transcript : '',
      items: hydratedItems,
      branches: hydratedBranches,
      showClubCta: parsed.showClubCta,
      quickReplies: parsed.quickReplies
    }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    }
  );
};
