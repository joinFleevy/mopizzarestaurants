import { createSign } from 'node:crypto';
import branchesInfo from '../data/branches_info.json';
import { getServerEnv } from './env';
import { LOYALTY_CONFIG } from './loyaltyConfig';
import { getSiteUrl } from './siteConfig';
import { mediaUrl } from '../utils/mediaUrl.js';
import type { MoClubMember } from './supabaseAdmin';

let cachedAccessToken: { token: string; expiresAt: number } | null = null;

interface WalletCredentials {
  issuerId: string;
  clientEmail: string;
  privateKey: string;
}

function getWalletCredentials(): WalletCredentials | null {
  const issuerId = getServerEnv('GOOGLE_WALLET_ISSUER_ID').trim();
  const clientEmail = getServerEnv('GOOGLE_WALLET_CLIENT_EMAIL').trim();
  const rawPrivateKey = getServerEnv('GOOGLE_WALLET_PRIVATE_KEY')
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/\\n/g, '\n');

  if (!issuerId || !clientEmail || !rawPrivateKey.includes('PRIVATE KEY')) {
    return null;
  }

  return {
    issuerId,
    clientEmail,
    privateKey: rawPrivateKey
  };
}

export function isGoogleWalletConfigured(): boolean {
  return Boolean(getWalletCredentials());
}

export function getGoogleWalletIds(issuerId: string, memberCode: string) {
  const safeCode = memberCode.replace(/[^A-Za-z0-9._-]/g, '_');
  return {
    classId: `${issuerId}.mo_club_loyalty_v1`,
    objectId: `${issuerId}.mo_member_${safeCode}`
  };
}

export function signJwtRs256(payload: Record<string, unknown>, privateKey: string): string {
  const header = { alg: 'RS256', typ: 'JWT' };
  const encodedHeader = Buffer.from(JSON.stringify(header)).toString('base64url');
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  const signer = createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = signer.sign(privateKey).toString('base64url');
  return `${signingInput}.${signature}`;
}

function buildLoyaltyClass(classId: string) {
  return {
    id: classId,
    issuerName: 'MO PIZZA',
    programName: 'MO CLUB',
    localizedIssuerName: {
      defaultValue: { language: 'fr', value: 'MO PIZZA' }
    },
    localizedProgramName: {
      defaultValue: { language: 'fr', value: 'MO CLUB' }
    },
    programLogo: {
      sourceUri: {
        uri: mediaUrl('/favicon-192x192.png')
      },
      contentDescription: {
        defaultValue: { language: 'fr', value: 'MO PIZZA Logo' }
      }
    },
    heroImage: {
      sourceUri: {
        uri: mediaUrl('/images/wallet-hero.jpg')
      },
      contentDescription: {
        defaultValue: { language: 'fr', value: 'MO CLUB — MO PIZZA' }
      }
    },
    hexBackgroundColor: '#111111',
    countryCode: 'DZ',
    reviewStatus: 'UNDER_REVIEW',
    locations: branchesInfo.map((b) => ({ latitude: b.lat, longitude: b.lng })),
    linksModuleData: {
      uris: [
        {
          id: 'order_menu',
          uri: `${getSiteUrl()}/#menu`,
          description: 'Commander MO PIZZA'
        },
        {
          id: 'instagram',
          uri: 'https://www.instagram.com/mopizza.off/',
          description: 'Instagram @mopizza.off'
        },
        {
          id: 'tiktok',
          uri: 'https://www.tiktok.com/@mo.pizza_off',
          description: 'TikTok @mo.pizza_off'
        }
      ]
    }
  };
}

function buildLoyaltyObject(classId: string, objectId: string, member: MoClubMember) {
  const balance = Number(member.points_balance || 0);
  const secondaryLoyaltyPoints =
    balance >= LOYALTY_CONFIG.vipRewardPts
      ? { label: 'PIZZA VIP', balance: { string: 'PRÊTE !' } }
      : balance >= LOYALTY_CONFIG.classicRewardPts
      ? {
          label: 'PIZZA VIP',
          balance: { string: `${balance} / ${LOYALTY_CONFIG.vipRewardPts}` }
        }
      : {
          label: 'PIZZA CLASSIQUE',
          balance: { string: `${balance} / ${LOYALTY_CONFIG.classicRewardPts}` }
        };

  return {
    id: objectId,
    classId,
    state: 'ACTIVE',
    accountName: member.full_name,
    accountId: member.member_code,
    barcode: {
      type: 'QR_CODE',
      value: member.member_code,
      alternateText: member.member_code
    },
    loyaltyPoints: {
      label: 'MO POINTS',
      balance: {
        int: balance
      }
    },
    secondaryLoyaltyPoints,
    textModulesData: [
      {
        id: 'rewards',
        header: 'RÉCOMPENSES MO CLUB',
        body: '1 DA = 1 Point · 8 000 pts = Pizza Classique · 14 000 pts = Pizza VIP (échange en agence)'
      },
      {
        id: 'branches',
        header: '5 AGENCES ALGÉRIE',
        body: 'Oran · Alger (Kouba & Sidi Yahia) · Batna · Mostaganem • 11h30 – 01h00'
      }
    ]
  };
}

export function buildGoogleWalletSaveUrl(
  member: MoClubMember,
  requestOrigin?: string
): {
  configured: boolean;
  saveUrl: string | null;
  objectId: string | null;
  classId: string | null;
} {
  const creds = getWalletCredentials();
  if (!creds) {
    return { configured: false, saveUrl: null, objectId: null, classId: null };
  }

  const { classId, objectId } = getGoogleWalletIds(creds.issuerId, member.member_code);
  const nowSec = Math.floor(Date.now() / 1000);
  const siteOrigin = getSiteUrl();
  const cleanRequestOrigin = String(requestOrigin || '').trim().replace(/\/+$/, '');
  const origins = Array.from(
    new Set([siteOrigin, cleanRequestOrigin, 'http://localhost:4321'].filter(Boolean))
  );

  // Class ${classId} is already created & approved on Google Wallet servers,
  // so only the per-member loyaltyObject needs to be signed in the Save JWT.
  const claims = {
    iss: creds.clientEmail,
    aud: 'google',
    typ: 'savetowallet',
    iat: nowSec,
    origins,
    payload: {
      loyaltyObjects: [buildLoyaltyObject(classId, objectId, member)]
    }
  };

  const token = signJwtRs256(claims, creds.privateKey);
  return {
    configured: true,
    saveUrl: `https://pay.google.com/gp/v/save/${token}`,
    objectId,
    classId
  };
}

export async function getGoogleWalletAccessToken(): Promise<string | null> {
  const creds = getWalletCredentials();
  if (!creds) return null;

  const nowMs = Date.now();
  if (cachedAccessToken && cachedAccessToken.expiresAt > nowMs + 60_000) {
    return cachedAccessToken.token;
  }

  const iat = Math.floor(nowMs / 1000);
  const assertion = signJwtRs256(
    {
      iss: creds.clientEmail,
      scope: 'https://www.googleapis.com/auth/wallet_object.issuer',
      aud: 'https://oauth2.googleapis.com/token',
      iat,
      exp: iat + 3600
    },
    creds.privateKey
  );

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion
    })
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OAuth2 token error (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) {
    throw new Error('OAuth2 response missing access_token');
  }

  const ttlMs = ((data.expires_in || 3600) - 300) * 1000;
  cachedAccessToken = {
    token: data.access_token,
    expiresAt: nowMs + Math.max(ttlMs, 60_000)
  };
  return cachedAccessToken.token;
}

const ALMOST_CLASSIC_PTS = 6500;

function getCrossedMilestoneMessage(
  previousPoints: number,
  nextPoints: number
): { key: string; header: string; body: string } | null {
  if (!Number.isFinite(previousPoints) || !Number.isFinite(nextPoints) || nextPoints <= previousPoints) {
    return null;
  }

  if (previousPoints < LOYALTY_CONFIG.vipRewardPts && nextPoints >= LOYALTY_CONFIG.vipRewardPts) {
    return {
      key: 'vip_unlocked',
      header: 'Pizza VIP Gratuite débloquée !',
      body: 'Félicitations ! Vous avez atteint 14 000 MO Points. Présentez votre carte MO CLUB en agence pour votre Pizza VIP offerte.'
    };
  }

  if (
    previousPoints < LOYALTY_CONFIG.classicRewardPts &&
    nextPoints >= LOYALTY_CONFIG.classicRewardPts
  ) {
    return {
      key: 'classic_unlocked',
      header: 'Pizza Classique Gratuite débloquée !',
      body: 'Félicitations ! Vous avez atteint 8 000 MO Points. Présentez votre carte MO CLUB en agence pour votre Pizza Classique offerte.'
    };
  }

  if (previousPoints < ALMOST_CLASSIC_PTS && nextPoints >= ALMOST_CLASSIC_PTS) {
    const remaining = Math.max(0, LOYALTY_CONFIG.classicRewardPts - nextPoints);
    return {
      key: 'almost_classic',
      header: 'Presque une pizza gratuite !',
      body: `Plus que ${remaining.toLocaleString('fr-FR')} pts pour débloquer votre Pizza Classique Gratuite chez MO PIZZA.`
    };
  }

  return null;
}

export async function syncGoogleWalletPoints(
  member: MoClubMember,
  opts?: { previousPoints?: number }
): Promise<{ synced: boolean; objectId?: string; reason?: string; notifiedMilestone?: string }> {
  const creds = getWalletCredentials();
  if (!creds) {
    return { synced: false, reason: 'WALLET_NOT_CONFIGURED' };
  }

  const { classId, objectId } = getGoogleWalletIds(creds.issuerId, member.member_code);

  try {
    const token = await getGoogleWalletAccessToken();
    if (!token) {
      return { synced: false, objectId, reason: 'NO_ACCESS_TOKEN' };
    }

    const res = await fetch(
      `https://walletobjects.googleapis.com/walletobjects/v1/loyaltyObject/${encodeURIComponent(objectId)}`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(buildLoyaltyObject(classId, objectId, member))
      }
    );

    if (res.status === 404) {
      return { synced: false, objectId, reason: 'PASS_NOT_SAVED_YET' };
    }

    if (!res.ok) {
      return { synced: false, objectId, reason: `HTTP_${res.status}` };
    }

    let notifiedMilestone: string | undefined;
    if (typeof opts?.previousPoints === 'number') {
      const milestone = getCrossedMilestoneMessage(opts.previousPoints, Number(member.points_balance || 0));
      if (milestone) {
        try {
          const msgRes = await fetch(
            `https://walletobjects.googleapis.com/walletobjects/v1/loyaltyObject/${encodeURIComponent(objectId)}/addMessage`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({
                message: {
                  id: `${milestone.key}_${Date.now()}`,
                  header: milestone.header,
                  body: milestone.body,
                  messageType: 'TEXT_AND_NOTIFY'
                }
              })
            }
          );
          if (msgRes.ok) {
            notifiedMilestone = milestone.key;
          }
        } catch {
          // Best-effort lock-screen notification; points sync already succeeded.
        }
      }
    }

    return { synced: true, objectId, ...(notifiedMilestone ? { notifiedMilestone } : {}) };
  } catch (err) {
    return {
      synced: false,
      objectId,
      reason: err instanceof Error ? err.message : 'SYNC_ERROR'
    };
  }
}

export interface WalletClassMessage {
  id: string;
  header: string;
  body: string;
  messageType: string;
  sentAt: string | null;
}

export async function listGoogleWalletClassMessages(): Promise<{
  configured: boolean;
  classId: string | null;
  recentMessages: WalletClassMessage[];
  pushesLast24h: number;
  maxPushesPer24h: number;
  error?: string;
}> {
  const creds = getWalletCredentials();
  if (!creds) {
    return {
      configured: false,
      classId: null,
      recentMessages: [],
      pushesLast24h: 0,
      maxPushesPer24h: 3
    };
  }

  const { classId } = getGoogleWalletIds(creds.issuerId, 'X');
  try {
    const token = await getGoogleWalletAccessToken();
    if (!token) {
      return {
        configured: false,
        classId,
        recentMessages: [],
        pushesLast24h: 0,
        maxPushesPer24h: 3
      };
    }

    const res = await fetch(
      `https://walletobjects.googleapis.com/walletobjects/v1/loyaltyClass/${encodeURIComponent(classId)}`,
      {
        headers: { Authorization: `Bearer ${token}` }
      }
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        configured: true,
        classId,
        recentMessages: [],
        pushesLast24h: 0,
        maxPushesPer24h: 3,
        error: `Google Wallet HTTP ${res.status}: ${errText.slice(0, 160)}`
      };
    }

    const cls = (await res.json()) as {
      messages?: Array<{ id?: string; header?: string; body?: string; messageType?: string }>;
    };
    const rawList = Array.isArray(cls.messages) ? cls.messages : [];
    const nowMs = Date.now();
    const cutoffMs = nowMs - 24 * 60 * 60 * 1000;

    let pushesLast24h = 0;
    const mapped: WalletClassMessage[] = rawList.map((m, idx) => {
      const id = String(m.id || `msg_${idx}`);
      const match = id.match(/^hq_broadcast_(\d+)$/);
      let sentAt: string | null = null;
      if (match) {
        const ts = Number(match[1]);
        if (Number.isFinite(ts) && ts > 0) {
          sentAt = new Date(ts).toISOString();
          if (m.messageType === 'TEXT_AND_NOTIFY' && ts >= cutoffMs) {
            pushesLast24h += 1;
          }
        }
      }
      return {
        id,
        header: String(m.header || ''),
        body: String(m.body || ''),
        messageType: String(m.messageType || 'TEXT'),
        sentAt
      };
    });

    const recentMessages = mapped.reverse().slice(0, 15);
    return {
      configured: true,
      classId,
      recentMessages,
      pushesLast24h,
      maxPushesPer24h: 3
    };
  } catch (err) {
    return {
      configured: true,
      classId,
      recentMessages: [],
      pushesLast24h: 0,
      maxPushesPer24h: 3,
      error: err instanceof Error ? err.message : 'WALLET_FETCH_ERROR'
    };
  }
}

export async function sendGoogleWalletClassBroadcast(input: {
  header: string;
  body: string;
  notify?: boolean;
}): Promise<
  | { ok: true; messageId: string; classId: string }
  | { ok: false; status: number; code: string; error: string }
> {
  const creds = getWalletCredentials();
  if (!creds) {
    return {
      ok: false,
      status: 503,
      code: 'WALLET_NOT_CONFIGURED',
      error: 'Google Wallet non configuré sur le serveur.'
    };
  }

  const { classId } = getGoogleWalletIds(creds.issuerId, 'X');
  try {
    const token = await getGoogleWalletAccessToken();
    if (!token) {
      return {
        ok: false,
        status: 503,
        code: 'NO_ACCESS_TOKEN',
        error: "Impossible d'obtenir le jeton OAuth2 Google Wallet."
      };
    }

    const messageId = `hq_broadcast_${Date.now()}`;
    const messageType = input.notify === false ? 'TEXT' : 'TEXT_AND_NOTIFY';

    const res = await fetch(
      `https://walletobjects.googleapis.com/walletobjects/v1/loyaltyClass/${encodeURIComponent(classId)}/addMessage`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message: {
            id: messageId,
            header: input.header.trim(),
            body: input.body.trim(),
            messageType
          }
        })
      }
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      if (res.status === 429 || /QuotaExceeded/i.test(errText)) {
        return {
          ok: false,
          status: 429,
          code: 'QUOTA_EXCEEDED',
          error: 'Quota Google Wallet atteint (max 3 notifications push par 24h).'
        };
      }
      return {
        ok: false,
        status: res.status >= 400 && res.status < 600 ? res.status : 502,
        code: 'WALLET_BROADCAST_ERROR',
        error: `Erreur Google Wallet (${res.status}): ${errText.slice(0, 180)}`
      };
    }

    return { ok: true, messageId, classId };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      code: 'WALLET_BROADCAST_ERROR',
      error: err instanceof Error ? err.message : 'Erreur réseau Google Wallet.'
    };
  }
}
