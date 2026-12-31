// api/delete-user.js — delete the caller's own Neon Auth account.
//
// Managed Neon Auth does not expose a working self-service /delete-user
// route (it returned 404 for a signed-in user). The documented path is
// the Neon Console API, branch-scoped, with a server-side API key:
//   DELETE https://console.neon.tech/api/v2/projects/{project_id}/
//          branches/{branch_id}/auth/users/{auth_user_id}
//   https://neon.com/docs/auth/guides/manage-auth-api
//
// POST /api/delete-user + Authorization: Bearer <Neon Auth JWT>
// The user id is taken only from the verified JWT (sub) — a caller can
// delete their own account and nobody else's. The API key stays on the
// server (NEON_API_KEY env var) and is never sent to the browser.
import { bearerToken, isAnonymousPayload, verifyNeonJwt } from './_neon.js';

const PROJECT_ID = process.env.NEON_PROJECT_ID || 'lucky-union-94519188';
const BRANCH_ID = process.env.NEON_BRANCH_ID || 'br-cold-tree-bopsawvy';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method_not_allowed' });
    return;
  }
  let payload;
  try {
    payload = await verifyNeonJwt(bearerToken(req));
  } catch (e) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  if (isAnonymousPayload(payload)) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  const apiKey = process.env.NEON_API_KEY;
  if (!apiKey) {
    res.status(503).json({ error: 'delete_not_configured' });
    return;
  }
  const url =
    'https://console.neon.tech/api/v2/projects/' + encodeURIComponent(PROJECT_ID) +
    '/branches/' + encodeURIComponent(BRANCH_ID) +
    '/auth/users/' + encodeURIComponent(payload.sub);
  let r;
  try {
    r = await fetch(url, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer ' + apiKey },
    });
  } catch (e) {
    res.status(502).json({ error: 'neon_unreachable' });
    return;
  }
  if (r.ok || r.status === 404) {
    // 404 = already gone; the account no longer exists either way.
    res.status(200).json({ ok: true });
    return;
  }
  res.status(502).json({ error: 'neon_delete_failed', status: r.status });
}
