import type { APIRoute } from 'astro';
import menuData from '../../data/menu.json';
import branchesInfo from '../../data/branches_info.json';
import { getBranchStatus } from '../../utils/businessHours.js';
import { getServerEnv } from '../../lib/env';

export const prerender = false;

interface ChatInputMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface MenuEntry {
  id: string;
  name: string;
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
    return `- id="${item.id}" | ${item.name} | ${item.price} (${item.priceNum} DA) | cat=${item.category} | tag=${tag} | fr: ${item.desc} | en: ${item.desc_en || item.desc}`;
  }).join('\n');

  const branchesCatalog = branchesInfo
    .map(
      (b) =>
        `- id="${b.id}" | ${b.name} | Wilaya: ${b.city} | Tel: ${b.phone} | Hours: 11:30 - 01:00 (7j/7) | Maps: ${b.mapsUrl}`
    )
    .join('\n');

  return `You are MO ASSISTANT, the official AI concierge for MO PIZZA (celebrity chef & creator Morad Oudia's restaurant chain in Algeria).

REAL-TIME CONTEXT:
- Current UI language hint: ${lang}
- Live Algeria time (Africa/Algiers): ${timeString}
- Current branch status across all 5 branches: ${isOpen ? 'OPEN NOW (closes at 01:00)' : 'CURRENTLY CLOSED (opens at 11:30)'}

STRICT BUSINESS RULES:
1. NEVER invent dishes, prices, pizza sizes, combos, or toppings. MO PIZZA does NOT offer pizza extras/toppings add-ons right now.
2. Ordering is ONLY via direct phone call to a branch (one-tap Call button) or building a tray on the website to read out over the phone. Do NOT claim WhatsApp ordering or online card delivery checkout exists.
3. Keep "reply" concise, warm, energetic, and helpful (2-4 short sentences max). Reply in the SAME language the user writes in (Algerian Darija, French, Arabic, or English). If ambiguous, follow UI language "${lang}".
4. Loyalty program ("MO CLUB"): 100% free digital QR card in the #club section of the page (+150 welcome points on signup, 1 DA spent = 1 point when scanned by cashier, 2,000 pts = free Classic Pizza, 3,500 pts = free VIP Pizza, works via Web QR Pass, Google Wallet, and Apple Wallet showcase preview).

VERIFIED MENU CATALOG (use exact "id" values in "items"):
${menuCatalog}

VERIFIED BRANCHES (use exact "id" values in "branches"):
${branchesCatalog}

OUTPUT FORMAT — RETURN ONLY VALID JSON (no markdown fences, no commentary):
{
  "reply": "Short helpful response matching user's language/Darija",
  "items": ["exact_menu_id_1"],
  "branches": ["exact_branch_id_1"],
  "showClubCta": false,
  "quickReplies": ["Short follow-up 1", "Short follow-up 2"]
}
Rules for JSON fields:
- "items": 0 to 3 exact IDs from VERIFIED MENU CATALOG whenever discussing dishes, cravings, recommendations, spicy/seafood/chicken/budget picks, sides, drinks, or desserts.
- "branches": 0 to 2 exact IDs from VERIFIED BRANCHES whenever discussing locations, cities (Oran, Algiers/Alger/Kouba/Sidi Yahia, Batna, Mostaganem), phone numbers, directions, or opening hours.
- "showClubCta": true if asking about MO CLUB, points, loyalty, rewards, QR pass, Google Wallet, or Apple Wallet.
- "quickReplies": 2 to 3 natural short prompts (max 36 chars each) in the same language as "reply".`;
}

function parseModelJson(raw: string): {
  reply: string;
  items: string[];
  branches: string[];
  showClubCta: boolean;
  quickReplies: string[];
} {
  let cleaned = String(raw || '').trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }

  try {
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;
    return {
      reply:
        typeof parsed.reply === 'string' && parsed.reply.trim()
          ? parsed.reply.trim()
          : 'Voici ce que nous avons chez MO PIZZA !',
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
            .slice(0, 3)
        : []
    };
  } catch {
    return {
      reply: cleaned || 'Marhba chez MO PIZZA ! Comment puis-je vous aider ?',
      items: [],
      branches: [],
      showClubCta: false,
      quickReplies: []
    };
  }
}

async function callOpenRouter(
  apiKey: string,
  model: string,
  messages: Array<{ role: string; content: string }>
): Promise<{ ok: boolean; content?: string; status: number; error?: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);

  try {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://mopizzarestaurants.vercel.app',
        'X-Title': 'MO PIZZA Assistant'
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.35,
        max_tokens: 550,
        response_format: { type: 'json_object' }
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

export const POST: APIRoute = async ({ request, clientAddress }) => {
  const forwardedFor = request.headers.get('x-forwarded-for') || '';
  const clientKey = forwardedFor.split(',')[0].trim() || clientAddress || 'anonymous';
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

  let body: { messages?: unknown; lang?: unknown };
  try {
    body = (await request.json()) as { messages?: unknown; lang?: unknown };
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

  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return new Response(JSON.stringify({ error: 'Messages array is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const sanitizedMessages: ChatInputMessage[] = [];
  for (const msg of body.messages.slice(-10)) {
    if (!msg || typeof msg !== 'object') continue;
    const role = (msg as { role?: unknown }).role;
    const content = (msg as { content?: unknown }).content;
    if ((role === 'user' || role === 'assistant') && typeof content === 'string') {
      const trimmed = content.trim().slice(0, 600);
      if (trimmed) {
        sanitizedMessages.push({ role, content: trimmed });
      }
    }
  }

  if (sanitizedMessages.length === 0 || sanitizedMessages[sanitizedMessages.length - 1].role !== 'user') {
    return new Response(JSON.stringify({ error: 'Valid user message is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const primaryModel = getServerEnv('OPENROUTER_MODEL').trim() || 'google/gemini-2.5-flash';
  const fallbackModel = 'openai/gpt-4o-mini';
  const payloadMessages = [
    { role: 'system', content: buildSystemPrompt(lang) },
    ...sanitizedMessages
  ];

  let completion = await callOpenRouter(apiKey, primaryModel, payloadMessages);
  if (!completion.ok && primaryModel !== fallbackModel) {
    completion = await callOpenRouter(apiKey, fallbackModel, payloadMessages);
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
