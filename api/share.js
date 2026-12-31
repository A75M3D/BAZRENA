// api/share.js — Open Graph preview for a store, data from Neon Data API.
const NEON_AUTH_URL = 'https://ep-cool-term-bohkblil.neonauth.c-11.us-east-2.aws.neon.tech/neondb/auth';
const NEON_API_URL = 'https://ep-cool-term-bohkblil.apirest.c-11.us-east-2.aws.neon.tech/neondb/rest/v1';

let anonToken = null;
let anonTokenExp = 0;

async function getAnonToken() {
  if (anonToken && Date.now() < anonTokenExp - 30000) return anonToken;
  const r = await fetch(NEON_AUTH_URL + '/token/anonymous');
  if (!r.ok) throw new Error('Neon auth ' + r.status);
  const d = await r.json();
  anonToken = d.token;
  try {
    anonTokenExp = JSON.parse(Buffer.from(anonToken.split('.')[1], 'base64url').toString()).exp * 1000;
  } catch (e) {
    anonTokenExp = Date.now() + 600000;
  }
  return anonToken;
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export default async function handler(req, res) {
  const { store = '' } = req.query || {};
  // روابط المتاجر العامة يجب أن تستخدم الدومين الأساسي دائمًا، وليس نطاق المعاينة.
  const publicStoreUrl = 'https://branzar.com/?store=' + encodeURIComponent(String(store));
  // بيانات افتراضية
  let title = 'BranZar | بران زار - أكبر سوق إلكتروني';
  let description = 'اكتشف أفضل المتاجر والبراندات السودانية والعالمية في مكان واحد. تسوق الآن 🛒🛍️';
  let image = 'https://i.ibb.co/fG8PmHV2/file-0000000072408210b10e441c56a8683e.png';

  if (store) {
    try {
      // جلب بيانات المتجر من Neon Data API
      const token = await getAnonToken();
      const url = NEON_API_URL + '/stores?select=name,description,cover_url,logo_url&id=eq.' +
        encodeURIComponent(String(store));
      const response = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
      const rows = response.ok ? await response.json() : null;
      const row = Array.isArray(rows) ? rows[0] : null;
      if (row) {
        title = (row.name || 'متجر') + ' | BranZar';
        description = row.description || description;
        image = row.cover_url || row.logo_url || image;
        if (image.startsWith('/')) image = 'https://branzar.com' + image;
      }
    } catch (e) { /* استخدم الافتراضي */ }
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`
    <!DOCTYPE html>
    <html lang="ar" dir="rtl">
    <head>
      <meta charset="UTF-8">
      <meta property="og:type" content="website">
      <meta property="og:title" content="${escapeHtml(title)}">
      <meta property="og:description" content="${escapeHtml(description)}">
      <meta property="og:image" content="${escapeHtml(image)}">
      <meta property="og:url" content="${escapeHtml(publicStoreUrl)}">
      <meta name="twitter:card" content="summary_large_image">
      <meta name="twitter:title" content="${escapeHtml(title)}">
      <meta name="twitter:description" content="${escapeHtml(description)}">
      <meta name="twitter:image" content="${escapeHtml(image)}">
      <meta http-equiv="refresh" content="0; url=${escapeHtml(publicStoreUrl)}">
    </head>
    <body></body>
    </html>
  `);
}
