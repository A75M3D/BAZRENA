// api/image.js — Branzar image upload signing + display redirect.
//
// POST /api/image  { kind, contentType, size }  + Authorization: Bearer <Neon Auth JWT>
//   Verifies the caller's Neon Auth identity server-side, then returns a
//   short-lived presigned POST for Neon Object Storage (bucket
//   branzar-images). The policy binds one server-generated key, the exact
//   Content-Type and a 1..1MB size range, which Neon enforces on upload.
//   The browser uploads bytes directly to Neon; no storage secret ever
//   reaches the browser. Signed-in users may upload any kind; an
//   anonymous Neon session may upload only logo/cover, because the
//   signup form collects those before the account is created.
//   Response: { url, fields, key, publicUrl } — POST multipart form with
//   every field first and the file last; store publicUrl in the DB.
//
// GET /api/image?key=<key>
//   302-redirects to a 10-minute presigned GET URL, so stored image URLs
//   work whether the bucket is private or public_read.
import crypto from 'node:crypto';
import {
  bearerToken,
  isAnonymousPayload,
  presignDownloadUrl,
  presignUploadPost,
  storageConfig,
  verifyNeonJwt,
} from './_neon.js';

const KINDS = new Set(['logo', 'cover', 'product', 'image']);
const ANON_KINDS = new Set(['logo', 'cover']);
const TYPES = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };
const MAX_BYTES = 1000000; // matches the in-browser compression cap
const KEY_RE =
  /^images\/[A-Za-z0-9_-]{1,64}\/(logo|cover|product|image)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg|png)$/;

function json(res, status, body) {
  res.status(status).json(body);
}

export default async function handler(req, res) {
  const cfg = storageConfig();
  if (!cfg.configured) {
    json(res, 503, { error: 'storage_not_configured' });
    return;
  }

  if (req.method === 'GET') {
    const key = String((req.query && req.query.key) || '');
    if (!KEY_RE.test(key)) {
      json(res, 400, { error: 'bad_key' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.setHeader('Location', presignDownloadUrl(cfg, { key }));
    res.status(302).end();
    return;
  }

  if (req.method !== 'POST') {
    json(res, 405, { error: 'method_not_allowed' });
    return;
  }

  let payload;
  try {
    payload = await verifyNeonJwt(bearerToken(req));
  } catch (e) {
    json(res, 401, { error: 'unauthorized' });
    return;
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch (e) { body = null; }
  }
  const kind = body && body.kind;
  const contentType = body && body.contentType;
  const size = body && body.size;
  if (!KINDS.has(kind) || !TYPES[contentType] ||
      !Number.isInteger(size) || size < 1 || size > MAX_BYTES) {
    json(res, 400, { error: 'bad_image' });
    return;
  }
  const anonymous = isAnonymousPayload(payload);
  if (anonymous && !ANON_KINDS.has(kind)) {
    json(res, 403, { error: 'sign_in_required' });
    return;
  }

  const owner = anonymous
    ? 'anon'
    : String(payload.sub).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64) || 'user';
  const key = `images/${owner}/${kind}/${crypto.randomUUID()}.${TYPES[contentType]}`;
  const signed = presignUploadPost(cfg, { key, contentType, maxBytes: MAX_BYTES });
  json(res, 200, {
    url: signed.url,
    fields: signed.fields,
    key,
    publicUrl: '/api/image?key=' + encodeURIComponent(key),
  });
}
