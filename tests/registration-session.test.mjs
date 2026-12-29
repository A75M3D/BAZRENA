import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { classifySignupAuthSession } = require('../js/registration-session.js');

test('opens the form for an abandoned unverified session without a draft', () => {
  assert.equal(
    classifySignupAuthSession({ emailVerified: false }, null, false),
    'form'
  );
});

test('keeps an unverified session with a draft on the verification gate', () => {
  assert.equal(
    classifySignupAuthSession({ emailVerified: false }, { store_id: 'store-1' }, false),
    'waiting'
  );
});

test('finalizes a verified session that still has a draft', () => {
  assert.equal(
    classifySignupAuthSession({ emailVerified: true }, { store_id: 'store-1' }, false),
    'finalize'
  );
});

test('preserves the existing-account redirect for verified users without a draft', () => {
  assert.equal(
    classifySignupAuthSession({ emailVerified: true }, null, false),
    'existing-account'
  );
});

test('does not discard a session when the remote draft lookup failed', () => {
  assert.equal(
    classifySignupAuthSession({ emailVerified: false }, null, true),
    'blocked'
  );
});

const { googleSignInErrorMessage } = require('../js/registration-session.js');

test('treats closing the Google popup as a silent cancellation', () => {
  assert.equal(googleSignInErrorMessage('auth/popup-closed-by-user'), '');
  assert.equal(googleSignInErrorMessage('auth/cancelled-popup-request'), '');
});

test('explains an existing password account for the same email', () => {
  assert.match(
    googleSignInErrorMessage('auth/account-exists-with-different-credential'),
    /مسجل من قبل/
  );
});

test('explains a blocked popup and a disabled Google provider', () => {
  assert.match(googleSignInErrorMessage('auth/popup-blocked'), /النافذة المنبثقة/);
  assert.match(googleSignInErrorMessage('auth/operation-not-allowed'), /غير مفعّلة/);
});
