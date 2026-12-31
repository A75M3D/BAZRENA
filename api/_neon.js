// api/_neon.js — server-only helpers for Neon Auth JWT verification and
// Neon Object Storage (S3-compatible) request signing.
// No npm dependencies: Node stdlib only (crypto). Secrets come from
// environment variables and are never sent to the browser.
//
// Documented patterns implemented here:
// - Neon Auth JWTs are EdDSA (Ed25519), verified against
//   <NEON_AUTH_URL>/.well-known/jwks.json
//   https://neon.com/docs/auth/guides/plugins/jwt
// - Browser uploads use a presigned POST whose policy conditions
//   (content-length-range + exact Content-Type) Neon enforces.
//   https://neon.com/docs/storage/user-files
// - Storage credentials/endpoint/region are the AWS_* variables that
//   `neon env pull` writes; addressing is path-style.
//   https://neon.com/docs/storage/get-started
import crypto from 'node:crypto';

export const NEON_AUTH_URL =
  process.env.NEON_AUTH_URL ||
  'https://ep-cool-term-bohkblil.neonauth.c-11.us-east-2.aws.neon.tech/neondb/auth';

/* ── Neon Auth JWT verification ── */

let jwksCache = null; // { keys: Map<kid, KeyObject>, fetchedAt }

async function loadJwks(fetchImpl) {
  const r = await fetchImpl(NEON_AUTH_URL + '/.well-known/jwks.json');
  if (!r.ok) throw new Error('JWKS fetch ' + r.status);
  const d = await r.json();
  const keys = new Map();
  for (const jwk of d.keys || []) {
    if (jwk.kid) keys.set(jwk.kid, crypto.createPublicKey({ key: jwk, format: 'jwk' }));
  }
  jwksCache = { keys, fetchedAt: Date.now() };
  return jwksCache;
}

function b64urlJson(part) {
  return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
}

// Verifies signature, expiry, issuer and audience. Returns the payload.
// Throws on any failure. `fetchImpl` is injectable for tests.
export async function verifyNeonJwt(token, fetchImpl = fetch) {
  if (!token || typeof token !== 'string') throw new Error('missing token');
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('malformed token');
  const header = b64urlJson(parts[0]);
  const payload = b64urlJson(parts[1]);
  if (header.alg !== 'EdDSA') throw new Error('unexpected alg');

  if (!jwksCache || Date.now() - jwksCache.fetchedAt > 10 * 60 * 1000) {
    await loadJwks(fetchImpl);
  }
  let key = jwksCache.keys.get(header.kid);
  if (!key) {
    // Key rotation: refetch once.
    await loadJwks(fetchImpl);
    key = jwksCache.keys.get(header.kid);
  }
  if (!key) throw new Error('unknown kid');

  const signed = Buffer.from(parts[0] + '.' + parts[1]);
  const signature = Buffer.from(parts[2], 'base64url');
  if (!crypto.verify(null, signed, key, signature)) throw new Error('bad signature');

  const now = Math.floor(Date.now() / 1000);
  if (!payload.exp || payload.exp <= now) throw new Error('token expired');
  // Live tokens carry iss = full auth URL and aud = its origin; accept
  // either exact form for both claims, nothing else.
  const origin = new URL(NEON_AUTH_URL).origin;
  const accepted = new Set([NEON_AUTH_URL, origin]);
  if (!accepted.has(payload.iss)) throw new Error('bad issuer');
  const auds = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!auds.some((a) => accepted.has(a))) throw new Error('bad audience');
  if (!payload.sub) throw new Error('missing sub');
  return payload;
}

export function isAnonymousPayload(payload) {
  return payload.role === 'anonymous' || String(payload.sub).startsWith('anonymous');
}

export function bearerToken(req) {
  const h = (req.headers && (req.headers.authorization || req.headers.Authorization)) || '';
  const m = /^Bearer\s+(.+)$/i.exec(h);
  return m ? m[1].trim() : null;
}

/* ── Neon Object Storage (S3 SigV4 signing) ── */

export function storageConfig(env = process.env) {
  const cfg = {
    accessKeyId: env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY || '',
    endpoint: (env.AWS_ENDPOINT_URL_S3 || '').replace(/\/+$/, ''),
    region: env.AWS_REGION || 'us-east-2',
    bucket: env.NEON_STORAGE_BUCKET || 'branzar-images',
  };
  cfg.configured = Boolean(cfg.accessKeyId && cfg.secretAccessKey && cfg.endpoint);
  return cfg;
}

function hmac(key, data) {
  return crypto.createHmac('sha256', key).update(data).digest();
}

function signingKey(secret, dateStamp, region) {
  const kDate = hmac('AWS4' + secret, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, 's3');
  return hmac(kService, 'aws4_request');
}

function amzDates(now) {
  const iso = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  return { amzDate: iso, dateStamp: iso.slice(0, 8) };
}

// Presigned POST for one exact key. Neon enforces the policy conditions:
// oversize files and a different Content-Type are rejected and not stored.
export function presignUploadPost(cfg, { key, contentType, maxBytes, expiresSeconds = 120, now = new Date() }) {
  const { amzDate, dateStamp } = amzDates(now);
  const credential = `${cfg.accessKeyId}/${dateStamp}/${cfg.region}/s3/aws4_request`;
  const policy = {
    expiration: new Date(now.getTime() + expiresSeconds * 1000).toISOString(),
    conditions: [
      { bucket: cfg.bucket },
      { key },
      { 'Content-Type': contentType },
      ['content-length-range', 1, maxBytes],
      { success_action_status: '201' },
      { 'x-amz-algorithm': 'AWS4-HMAC-SHA256' },
      { 'x-amz-credential': credential },
      { 'x-amz-date': amzDate },
    ],
  };
  const policyB64 = Buffer.from(JSON.stringify(policy)).toString('base64');
  const signature = crypto
    .createHmac('sha256', signingKey(cfg.secretAccessKey, dateStamp, cfg.region))
    .update(policyB64)
    .digest('hex');
  return {
    url: `${cfg.endpoint}/${cfg.bucket}`,
    fields: {
      key,
      'Content-Type': contentType,
      success_action_status: '201',
      policy: policyB64,
      'x-amz-algorithm': 'AWS4-HMAC-SHA256',
      'x-amz-credential': credential,
      'x-amz-date': amzDate,
      'x-amz-signature': signature,
    },
  };
}

// Presigned GET URL for one exact key (works whether the bucket is
// private or public_read).
export function presignDownloadUrl(cfg, { key, expiresSeconds = 600, now = new Date() }) {
  const { amzDate, dateStamp } = amzDates(now);
  const credential = `${cfg.accessKeyId}/${dateStamp}/${cfg.region}/s3/aws4_request`;
  const host = new URL(cfg.endpoint).host;
  const canonicalUri =
    '/' + [cfg.bucket, ...key.split('/')].map(encodeURIComponent).join('/');
  const params = new URLSearchParams({
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': credential,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(expiresSeconds),
    'X-Amz-SignedHeaders': 'host',
  });
  params.sort();
  const canonicalRequest = [
    'GET',
    canonicalUri,
    params.toString(),
    `host:${host}\n`,
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');
  const scope = `${dateStamp}/${cfg.region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    scope,
    crypto.createHash('sha256').update(canonicalRequest).digest('hex'),
  ].join('\n');
  const signature = crypto
    .createHmac('sha256', signingKey(cfg.secretAccessKey, dateStamp, cfg.region))
    .update(stringToSign)
    .digest('hex');
  return `${cfg.endpoint}${canonicalUri}?${params.toString()}&X-Amz-Signature=${signature}`;
}
