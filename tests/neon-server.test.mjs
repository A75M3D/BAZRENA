import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';

process.env.AWS_ACCESS_KEY_ID = 'test-access-key';
process.env.AWS_SECRET_ACCESS_KEY = 'test-secret-key';
process.env.AWS_ENDPOINT_URL_S3 = 'https://br-test.storage.c-11.us-east-2.aws.neon.tech';
process.env.AWS_REGION = 'us-east-2';
process.env.NEON_API_KEY = 'test-neon-api-key';

const {
  NEON_AUTH_URL,
  isAnonymousPayload,
  presignDownloadUrl,
  presignUploadPost,
  storageConfig,
  verifyNeonJwt,
} = await import('../api/_neon.js');
const imageHandler = (await import('../api/image.js')).default;
const deleteHandler = (await import('../api/delete-user.js')).default;

/* Local Ed25519 keypair standing in for Neon Auth's JWKS. */
const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
const jwk = publicKey.export({ format: 'jwk' });
jwk.kid = 'test-kid';
jwk.alg = 'EdDSA';

const realFetch = globalThis.fetch;
let consoleDeleteCalls = [];
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.endsWith('/.well-known/jwks.json')) {
    return { ok: true, status: 200, json: async () => ({ keys: [jwk] }) };
  }
  if (u.startsWith('https://console.neon.tech/api/v2/')) {
    consoleDeleteCalls.push({ url: u, opts });
    return { ok: true, status: 204, json: async () => ({}) };
  }
  return realFetch(url, opts);
};

function signToken(payload) {
  const head = Buffer.from(JSON.stringify({ alg: 'EdDSA', kid: 'test-kid' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.sign(null, Buffer.from(head + '.' + body), privateKey).toString('base64url');
  return head + '.' + body + '.' + sig;
}

function claims(extra = {}) {
  const now = Math.floor(Date.now() / 1000);
  return {
    sub: 'user-123',
    role: 'authenticated',
    iss: NEON_AUTH_URL,
    aud: new URL(NEON_AUTH_URL).origin,
    iat: now,
    exp: now + 900,
    ...extra,
  };
}

function mockRes() {
  return {
    statusCode: null,
    body: null,
    headers: {},
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
    setHeader(k, v) { this.headers[k] = v; },
    end() { return this; },
  };
}

test('verifyNeonJwt accepts a valid EdDSA token and rejects tampering/expiry', async () => {
  const payload = await verifyNeonJwt(signToken(claims()));
  assert.equal(payload.sub, 'user-123');
  assert.equal(isAnonymousPayload(payload), false);

  const anon = await verifyNeonJwt(signToken(claims({ sub: 'anonymous', role: 'anonymous' })));
  assert.equal(isAnonymousPayload(anon), true);

  const good = signToken(claims());
  const tampered = good.slice(0, -4) + 'AAAA';
  await assert.rejects(() => verifyNeonJwt(tampered));

  const expired = signToken(claims({ exp: Math.floor(Date.now() / 1000) - 10 }));
  await assert.rejects(() => verifyNeonJwt(expired), /expired/);

  const wrongIss = signToken(claims({ iss: 'https://evil.example/auth' }));
  await assert.rejects(() => verifyNeonJwt(wrongIss), /issuer/);
});

test('presignUploadPost binds key, type and size range in the policy', () => {
  const cfg = storageConfig();
  const signed = presignUploadPost(cfg, {
    key: 'images/user-123/logo/abc.webp',
    contentType: 'image/webp',
    maxBytes: 1000000,
    now: new Date('2026-12-31T00:00:00Z'),
  });
  assert.equal(signed.url, cfg.endpoint + '/branzar-images');
  const policy = JSON.parse(Buffer.from(signed.fields.policy, 'base64').toString());
  assert.deepEqual(policy.conditions, [
    { bucket: 'branzar-images' },
    { key: 'images/user-123/logo/abc.webp' },
    { 'Content-Type': 'image/webp' },
    ['content-length-range', 1, 1000000],
    { success_action_status: '201' },
    { 'x-amz-algorithm': 'AWS4-HMAC-SHA256' },
    { 'x-amz-credential': 'test-access-key/20261231/us-east-2/s3/aws4_request' },
    { 'x-amz-date': '20261231T000000Z' },
  ]);
  assert.match(signed.fields['x-amz-signature'], /^[0-9a-f]{64}$/);
  assert.ok(!JSON.stringify(signed).includes('test-secret-key'));
});

test('presignDownloadUrl is a SigV4 query-signed GET for the exact key', () => {
  const cfg = storageConfig();
  const url = presignDownloadUrl(cfg, {
    key: 'images/anon/cover/abc.jpg',
    now: new Date('2026-12-31T00:00:00Z'),
  });
  assert.ok(url.startsWith(cfg.endpoint + '/branzar-images/images/anon/cover/abc.jpg?'));
  assert.ok(url.includes('X-Amz-Expires=600'));
  assert.match(url, /X-Amz-Signature=[0-9a-f]{64}$/);
  assert.ok(!url.includes('test-secret-key'));
});

test('POST /api/image signs for a signed-in user, scopes anon to logo/cover', async () => {
  const userTok = signToken(claims());
  let res = mockRes();
  await imageHandler(
    { method: 'POST', headers: { authorization: 'Bearer ' + userTok },
      body: { kind: 'product', contentType: 'image/webp', size: 5000 } },
    res
  );
  assert.equal(res.statusCode, 200);
  assert.match(res.body.key, /^images\/user-123\/product\/[0-9a-f-]{36}\.webp$/);
  assert.equal(res.body.publicUrl, '/api/image?key=' + encodeURIComponent(res.body.key));
  assert.ok(res.body.fields.policy);

  const anonTok = signToken(claims({ sub: 'anonymous', role: 'anonymous' }));
  res = mockRes();
  await imageHandler(
    { method: 'POST', headers: { authorization: 'Bearer ' + anonTok },
      body: { kind: 'logo', contentType: 'image/jpeg', size: 5000 } },
    res
  );
  assert.equal(res.statusCode, 200);
  assert.match(res.body.key, /^images\/anon\/logo\//);

  res = mockRes();
  await imageHandler(
    { method: 'POST', headers: { authorization: 'Bearer ' + anonTok },
      body: { kind: 'product', contentType: 'image/jpeg', size: 5000 } },
    res
  );
  assert.equal(res.statusCode, 403);
});

test('POST /api/image rejects bad type, oversize and missing identity', async () => {
  const userTok = signToken(claims());
  for (const body of [
    { kind: 'logo', contentType: 'image/svg+xml', size: 100 },
    { kind: 'logo', contentType: 'image/png', size: 1000001 },
    { kind: 'logo', contentType: 'image/png', size: 0 },
    { kind: 'banner', contentType: 'image/png', size: 100 },
  ]) {
    const res = mockRes();
    await imageHandler(
      { method: 'POST', headers: { authorization: 'Bearer ' + userTok }, body }, res);
    assert.equal(res.statusCode, 400, JSON.stringify(body));
  }
  const res = mockRes();
  await imageHandler(
    { method: 'POST', headers: {}, body: { kind: 'logo', contentType: 'image/png', size: 100 } },
    res);
  assert.equal(res.statusCode, 401);
});

test('GET /api/image redirects only well-formed keys', async () => {
  const key = 'images/user-123/logo/123e4567-e89b-12d3-a456-426614174000.webp';
  let res = mockRes();
  await imageHandler({ method: 'GET', headers: {}, query: { key } }, res);
  assert.equal(res.statusCode, 302);
  assert.ok(res.headers.Location.includes('/branzar-images/' + key));

  res = mockRes();
  await imageHandler({ method: 'GET', headers: {}, query: { key: '../../etc/passwd' } }, res);
  assert.equal(res.statusCode, 400);
});

test('POST /api/delete-user deletes only the JWT subject via Neon Console API', async () => {
  consoleDeleteCalls = [];
  const res = mockRes();
  await deleteHandler(
    { method: 'POST', headers: { authorization: 'Bearer ' + signToken(claims()) } }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { ok: true });
  assert.equal(consoleDeleteCalls.length, 1);
  assert.equal(consoleDeleteCalls[0].opts.method, 'DELETE');
  assert.ok(consoleDeleteCalls[0].url.endsWith('/auth/users/user-123'));
  assert.ok(consoleDeleteCalls[0].url.includes('/projects/lucky-union-94519188/'));
  assert.ok(consoleDeleteCalls[0].url.includes('/branches/br-cold-tree-bopsawvy/'));
  assert.equal(consoleDeleteCalls[0].opts.headers.Authorization, 'Bearer test-neon-api-key');
});

test('POST /api/delete-user rejects anonymous and unauthenticated callers', async () => {
  consoleDeleteCalls = [];
  let res = mockRes();
  await deleteHandler(
    { method: 'POST',
      headers: { authorization: 'Bearer ' + signToken(claims({ sub: 'anonymous', role: 'anonymous' })) } },
    res);
  assert.equal(res.statusCode, 401);

  res = mockRes();
  await deleteHandler({ method: 'POST', headers: {} }, res);
  assert.equal(res.statusCode, 401);
  assert.equal(consoleDeleteCalls.length, 0);
});
