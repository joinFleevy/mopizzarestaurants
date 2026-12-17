import { createSign } from 'node:crypto';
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
    reviewStatus: 'UNDER_REVIEW'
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

export async function syncGoogleWalletPoints(
  member: MoClubMember
): Promise<{ synced: boolean; objectId?: string; reason?: string }> {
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

    return { synced: true, objectId };
  } catch (err) {
    return {
      synced: false,
      objectId,
      reason: err instanceof Error ? err.message : 'SYNC_ERROR'
    };
  }
}
