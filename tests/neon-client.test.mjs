import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

/* Load js/neon-client.js (browser IIFE) in a sandbox with stubbed
   window/location/fetch so the auth + data-layer contracts are testable. */
function loadClient(fetchImpl) {
  const code = fs.readFileSync(new URL('../js/neon-client.js', import.meta.url), 'utf8');
  const sandbox = {
    console,
    location: { origin: 'https://branzar.com', href: 'https://branzar.com/reset-password.html' },
    localStorage: { getItem: () => null, setItem: () => {} },
    document: { hidden: false },
    setInterval: () => 0,
    fetch: fetchImpl,
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return sandbox.window.BZR;
}

function jsonRes(body, ok = true, status = 200) {
  return { ok, status, json: async () => body, text: async () => JSON.stringify(body) };
}

test('password reset uses Neon Auth request/reset endpoints with token', async () => {
  const calls = [];
  const BZR = loadClient(async (url, opts = {}) => {
    calls.push({ url: String(url), body: opts.body ? JSON.parse(opts.body) : null });
    return jsonRes({ status: true });
  });
  const auth = BZR.auth();
  await auth.sendPasswordResetEmail('user@example.com');
  assert.match(calls[0].url, /\/request-password-reset$/);
  assert.equal(calls[0].body.email, 'user@example.com');
  assert.equal(calls[0].body.redirectTo, 'https://branzar.com/reset-password.html');

  await auth.confirmPasswordReset('tok_abc123456789', 'NewPass123!');
  assert.match(calls[1].url, /\/reset-password$/);
  assert.deepEqual(calls[1].body, { token: 'tok_abc123456789', newPassword: 'NewPass123!' });

  await assert.rejects(() => auth.confirmPasswordReset('', 'NewPass123!'),
    (e) => e.code === 'auth/invalid-action-code');
  await assert.rejects(() => auth.confirmPasswordReset('tok_abc123456789', 'short'),
    (e) => e.code === 'auth/weak-password');
  await assert.rejects(() => auth.verifyPasswordResetCode('!!'),
    (e) => e.code === 'auth/invalid-action-code');
  assert.equal(await auth.verifyPasswordResetCode('tok_abc123456789'), '');
});

test('invalid reset token maps to Arabic-friendly auth/invalid-action-code', async () => {
  const BZR = loadClient(async () =>
    jsonRes({ message: 'Invalid token', code: 'INVALID_TOKEN' }, false, 400));
  await assert.rejects(
    () => BZR.auth().confirmPasswordReset('tok_abc123456789', 'NewPass123!'),
    (e) => e.code === 'auth/invalid-action-code');
});

test('checkActionCode never crashes callers reading info.data', async () => {
  const BZR = loadClient(async () => jsonRes({}));
  const info = await BZR.auth().checkActionCode('some-code');
  assert.equal(info.data.email, undefined);
  await assert.rejects(() => BZR.auth().checkActionCode(''),
    (e) => e.code === 'auth/invalid-action-code');
});

test('signInWithPopup rejects instead of hanging when no url returned', async () => {
  const BZR = loadClient(async () => jsonRes({}));
  await assert.rejects(() => BZR.auth().signInWithPopup(),
    (e) => e.code === 'auth/popup-failed');
});

test('fromRow strips sensitive fields on read', async () => {
  const row = {
    id: 's1', name: 'Store', login_password: 'secret', password: 'secret',
    password_hash: 'h', google_sub: 'g', legacy_uid: 'l', owner_email: 'o@example.com',
    followers_count: 3,
  };
  const BZR = loadClient(async (url) => {
    if (String(url).includes('/token/anonymous')) {
      const payload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url');
      return jsonRes({ token: 'x.' + payload + '.y' });
    }
    return jsonRes([row]);
  });
  const snap = await BZR.database().collection('stores').doc('s1').get();
  const data = snap.data();
  assert.equal(data.name, 'Store');
  for (const f of ['login_password', 'password', 'password_hash', 'google_sub', 'legacy_uid', 'owner_email']) {
    assert.equal(f in data, false, f + ' must be stripped');
  }
});
