/* Branzar — Neon client (Neon Auth + Data API). No secrets in browser. */
(function () {
  'use strict';
  var AUTH_URL = 'https://ep-cool-term-bohkblil.neonauth.c-11.us-east-2.aws.neon.tech/neondb/auth';
  var API_URL = 'https://ep-cool-term-bohkblil.apirest.c-11.us-east-2.aws.neon.tech/neondb/rest/v1';

  var FIELD_MAP = {
    stores: { followers: 'followers_count', subscriptionPlan: 'subscription_plan', subscriptionPlanLabel: 'subscription_plan_label', subscriptionStatus: 'subscription_status', subscriptionPrice: 'subscription_price', subscriptionCurrency: 'subscription_currency', subscriptionStartedAt: 'subscription_started_at', subscriptionEndsAt: 'subscription_ends_at', subscriptionInvoiceId: 'subscription_invoice_id', subscriptionPaymentMethod: 'subscription_payment_method', subscriptionActivatedBy: 'subscription_activated_by', subscriptionUpdatedAt: 'subscription_updated_at' },
    categories: { order: 'sort_order' },
    store_follows: { storeId: 'store_id', fingerprint: 'user_uid', createdAt: 'created_at' },
    device_registry: { storeId: 'store_id', deviceId: 'device_id', fingerprint: 'fingerprint_hash', registeredAt: 'registered_at' },
    registration_drafts: { private_contact: 'payload' },
    admin: {}
  };
  /* Explicit SELECT columns per collection. stores has column-level privileges:
     owner_email / device_fingerprint / device_id / password_reset_required are
     not readable through the Data API by anyone, so select=* would be denied.
     Keep in sync with 003_hide_owner_email.sql. WhatsApp/phone stay public
     on purpose (customers order via WhatsApp). */
  var STORE_PUBLIC_COLS = 'id,owner_uid,name,category,categories,description,contact_mode,whatsapp_number,whatsapp_country_code,whatsapp_local,phone_number,phone_country_code,phone_local,location,logo_url,cover_url,followers_count,products_count,rating,is_verified,is_subscribed,created_at,updated_at,last_name_update,last_data_update,subscription_plan,subscription_plan_label,subscription_status,subscription_ends_at';
  var STORE_AUTH_EXTRA_COLS = ',email_verified,subscription_price,subscription_currency,subscription_started_at,subscription_updated_at,subscription_invoice_id,subscription_payment_method,subscription_activated_by';
  function selectCols(col) {
    if (col !== 'stores') return '*';
    return STORE_PUBLIC_COLS + ((currentUser && !currentUser.isAnonymous) ? STORE_AUTH_EXTRA_COLS : '');
  }
  var TS_FIELDS = { created_at: 1, updated_at: 1, last_name_update: 1, last_data_update: 1, createdAt: 1, registeredAt: 1, subscription_started_at: 1, subscription_ends_at: 1, subscription_updated_at: 1 };
  /* Sensitive fields are never written through the client and never
     surfaced on read, even if a row somehow contains them. */
  var DROP_FIELDS = { login_password: 1, password: 1, password_hash: 1,
    password_hash_algo: 1, google_sub: 1, legacy_uid: 1 };
  var READ_DROP_FIELDS = Object.assign({ owner_email: 1 }, DROP_FIELDS);

  function revMap(col) {
    var m = FIELD_MAP[col] || {}, r = {};
    Object.keys(m).forEach(function (k) { r[m[k]] = k; });
    return r;
  }
  function tsObj(v) {
    if (v == null) return v;
    var ms = typeof v === 'number' ? v : Date.parse(v);
    if (isNaN(ms)) return v;
    return { seconds: Math.floor(ms / 1000), nanoseconds: (ms % 1000) * 1e6,
      toMillis: function () { return ms; }, toDate: function () { return new Date(ms); } };
  }
  function toRow(col, data) {
    var m = FIELD_MAP[col] || {}, out = {};
    Object.keys(data || {}).forEach(function (k) {
      if (DROP_FIELDS[k]) return;
      var v = data[k];
      if (v && v.__bzrServerTs) v = new Date().toISOString();
      else if (v && v.__bzrIncrement != null) { out['__increment_' + (m[k] || k)] = v.__bzrIncrement; return; }
      else if (typeof v === 'number' && TS_FIELDS[k] && v > 1e11) v = new Date(v).toISOString();
      else if (v && typeof v.toMillis === 'function') v = new Date(v.toMillis()).toISOString();
      out[m[k] || k] = v;
    });
    return out;
  }
  function fromRow(col, row) {
    if (!row) return row;
    var r = revMap(col), out = {};
    Object.keys(row).forEach(function (k) {
      if (READ_DROP_FIELDS[k]) return;
      var key = r[k] || k, v = row[k];
      if (READ_DROP_FIELDS[key]) return;
      if (TS_FIELDS[key] || TS_FIELDS[k]) v = tsObj(v);
      if (key === 'price' && v != null) v = Number(v);
      out[key] = v;
    });
    if (col === 'stores' && out.followers == null) out.followers = out.followers_count || 0;
    return out;
  }

  var anonToken = null, anonExp = 0, jwt = null, jwtExp = 0;
  function parseExp(t) {
    try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp * 1000; }
    catch (e) { return Date.now() + 600000; }
  }
  async function getToken() {
    if (currentUser && !currentUser.isAnonymous) {
      if (jwt && Date.now() < jwtExp - 30000) return jwt;
      try {
        var r = await fetch(AUTH_URL + '/token', { credentials: 'include' });
        if (r.ok) { var d = await r.json(); if (d.token) { jwt = d.token; jwtExp = parseExp(jwt); return jwt; } }
        console.error('[BZR] تعذر الحصول على رمز جلسة المستخدم المسجّل (HTTP ' + r.status + ') — سيتم استخدام رمز مجهول للقراءة العامة فقط');
      } catch (e) {
        console.error('[BZR] فشل طلب رمز جلسة المستخدم المسجّل — سيتم استخدام رمز مجهول للقراءة العامة فقط', e);
      }
    }
    if (anonToken && Date.now() < anonExp - 30000) return anonToken;
    var r2 = await fetch(AUTH_URL + '/token/anonymous');
    var d2 = null;
    try { d2 = await r2.json(); } catch (e) {}
    if (!r2.ok || !d2 || !d2.token) {
      var terr = new Error('تعذر الاتصال بخدمة تسجيل الدخول — حاول مرة أخرى');
      terr.code = 'auth/token-failed'; terr.status = r2.status;
      throw terr;
    }
    anonToken = d2.token; anonExp = parseExp(anonToken);
    return anonToken;
  }
  async function api(path, opts) {
    opts = opts || {};
    var tok = await getToken();
    var headers = Object.assign({ Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, opts.headers || {});
    var r = await fetch(API_URL + path, { method: opts.method || 'GET', headers: headers, body: opts.body ? JSON.stringify(opts.body) : undefined });
    var text = await r.text();
    var data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
    if (!r.ok) {
      var err = new Error((data && data.message) || ('Neon API ' + r.status));
      err.code = (data && data.code) || r.status; err.status = r.status;
      throw err;
    }
    return data;
  }
  async function authFetch(path, body) {
    var r = await fetch(AUTH_URL + path, { method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    var data = null;
    try { data = await r.json(); } catch (e) {}
    if (!r.ok) {
      var err = new Error((data && data.message) || 'خطأ في تسجيل الدخول');
      err.code = (data && data.code) || ('auth/' + r.status);
      if (/invalid.*credential|invalid.*password/i.test(err.message)) err.code = 'auth/invalid-credential';
      if (/already exists|already registered/i.test(err.message)) err.code = 'auth/email-already-in-use';
      if (/not found/i.test(err.message)) err.code = 'auth/user-not-found';
      if (err.code === 'INVALID_TOKEN' || /invalid token|token.*expired|expired.*token/i.test(err.message)) err.code = 'auth/invalid-action-code';
      if (/password.*(short|weak|at least)|too short/i.test(err.message)) err.code = 'auth/weak-password';
      if (r.status === 429) err.code = 'auth/too-many-requests';
      throw err;
    }
    return data;
  }

  /* ── Auth ── */
  var currentUser = null, listeners = [];
  function makeUser(u, anonymous) {
    if (!u) return null;
    return {
      uid: u.id || u.uid, email: u.email || null, emailVerified: !!u.emailVerified,
      displayName: u.name || u.displayName || null, photoURL: u.image || null,
      isAnonymous: !!anonymous,
      reload: async function () { await refreshSession(); },
      getIdToken: async function () { return getToken(); },
      sendEmailVerification: async function () {
        try { await authFetch('/send-verification-email', { email: this.email, callbackURL: location.origin + '/signup.html?verified=1' }); } catch (e) {}
      },
      delete: async function () {
        // Neon Auth has no working self-service /delete-user route; our
        // server deletes the account via the Neon Console API using the
        // verified JWT identity. See api/delete-user.js.
        var tok = await getToken();
        var r = await fetch('/api/delete-user', { method: 'POST',
          headers: { Authorization: 'Bearer ' + tok } });
        if (!r.ok) {
          var err = new Error('تعذر حذف الحساب');
          err.code = 'auth/delete-failed'; err.status = r.status;
          throw err;
        }
        try { await authFetch('/sign-out', {}); } catch (e) {}
        jwt = null; jwtExp = 0;
        setUser(null);
      },
      reauthenticateWithCredential: async function (cred) {
        await authFetch('/sign-in/email', { email: cred.email, password: cred.password });
      }
    };
  }
  function setUser(u, notify) {
    currentUser = u;
    if (notify === false) return;
    listeners.slice().forEach(function (cb) { try { cb(currentUser); } catch (e) {} });
  }
  /* Set the user, link their legacy store (claim_my_store) and only then
     notify listeners, so dashboard routing never races the claim. */
  async function setUserAndClaim(u) {
    setUser(u, false);
    await claimStore();
    setUser(currentUser);
    return currentUser;
  }
  async function refreshSession() {
    try {
      /* After Google sign-in Neon Auth redirects back with
         ?neon_auth_session_verifier=… . It must be exchanged via
         get-session (with the challenge cookie set by the sign-in POST)
         or no session cookie is issued for this origin and the user
         stays on the login card. */
      var verifier = null;
      try { verifier = new URLSearchParams(location.search).get('neon_auth_session_verifier'); } catch (e) {}
      var url = AUTH_URL + '/get-session' +
        (verifier ? '?neon_auth_session_verifier=' + encodeURIComponent(verifier) : '');
      var r = await fetch(url, { credentials: 'include' });
      var d = await r.json();
      if (verifier) {
        try {
          var clean = new URL(location.href);
          clean.searchParams.delete('neon_auth_session_verifier');
          history.replaceState(null, '', clean.toString());
        } catch (e) {}
      }
      if (d && d.user) { return setUserAndClaim(makeUser(d.user)); }
    } catch (e) {}
    if (!currentUser || !currentUser.isAnonymous) setUser(null);
    return currentUser;
  }
  var claimed = false;
  async function claimStore() {
    if (claimed || !currentUser || currentUser.isAnonymous) return;
    claimed = true;
    try { await api('/rpc/claim_my_store', { method: 'POST', body: {} }); } catch (e) {}
  }
  function deviceUid() {
    var k = 'bzr_device_uid', v = null;
    try { v = localStorage.getItem(k); } catch (e) {}
    if (!v) {
      v = 'dev-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      try { localStorage.setItem(k, v); } catch (e) {}
    }
    return v;
  }

  var auth = {
    get currentUser() { return currentUser; },
    onAuthStateChanged: function (cb, errCb) {
      listeners.push(cb);
      refreshSession().then(function () { try { cb(currentUser); } catch (e) {} });
      return function () { listeners = listeners.filter(function (f) { return f !== cb; }); };
    },
    setPersistence: function () { return Promise.resolve(); },
    signInAnonymously: async function () {
      if (currentUser && !currentUser.isAnonymous) return { user: currentUser };
      var u = makeUser({ id: deviceUid() }, true);
      setUser(u);
      return { user: u };
    },
    signInWithEmailAndPassword: async function (email, password) {
      var d = await authFetch('/sign-in/email', { email: email, password: password });
      jwt = null; await setUserAndClaim(makeUser(d.user));
      return { user: currentUser };
    },
    createUserWithEmailAndPassword: async function (email, password) {
      var d = await authFetch('/sign-up/email', { email: email, password: password, name: email.split('@')[0] });
      jwt = null; await setUserAndClaim(makeUser(d.user));
      return { user: currentUser };
    },
    signInWithPopup: async function (provider) {
      var d = await authFetch('/sign-in/social', { provider: 'google', callbackURL: (function () { var u = new URL(location.href); u.searchParams.delete('neon_auth_session_verifier'); u.searchParams.delete('error'); return u.toString(); })() });
      if (d && d.url) {
        location.href = d.url;
        return new Promise(function () {}); // page redirects to Google
      }
      var perr = new Error('تعذر بدء تسجيل الدخول بقوقل — حاول مرة أخرى');
      perr.code = 'auth/popup-failed';
      throw perr;
    },
    signOut: async function () {
      try { await authFetch('/sign-out', {}); } catch (e) {}
      jwt = null; claimed = false; setUser(null);
    },
    /* Neon Auth (Managed Better Auth) password reset, per official docs
       (neon.com/docs/auth/guides/password-reset): request via
       POST /request-password-reset {email, redirectTo}; the emailed link
       lands on redirectTo with ?token=… (or ?error=INVALID_TOKEN);
       complete via POST /reset-password {token, newPassword}.
       The legacy /forget-password path does not exist (404). */
    sendPasswordResetEmail: async function (email, settings) {
      var redirectTo = (settings && settings.url) || (location.origin + '/reset-password.html');
      await authFetch('/request-password-reset', { email: email, redirectTo: redirectTo });
    },
    /* Better Auth has no non-consuming pre-verify endpoint for reset
       tokens (GET /reset-password/:token consumes it), so only the
       token shape is checked here; the server validates on submit. */
    verifyPasswordResetCode: async function (code) {
      if (!code || !/^[A-Za-z0-9._~-]{10,512}$/.test(String(code))) {
        var verr = new Error('رابط إعادة التعيين غير صالح أو منتهي الصلاحية — اطلب رابطًا جديدًا');
        verr.code = 'auth/invalid-action-code';
        throw verr;
      }
      return '';
    },
    confirmPasswordReset: async function (code, newPassword) {
      if (!code) {
        var cerr = new Error('رابط إعادة التعيين غير صالح أو منتهي الصلاحية — اطلب رابطًا جديدًا');
        cerr.code = 'auth/invalid-action-code';
        throw cerr;
      }
      if (!newPassword || String(newPassword).length < 8) {
        var werr = new Error('كلمة المرور يجب أن تكون 8 أحرف على الأقل');
        werr.code = 'auth/weak-password';
        throw werr;
      }
      await authFetch('/reset-password', { token: code, newPassword: newPassword });
    },
    /* Legacy Firebase-compat shim: Neon Auth has no recoverEmail /
       checkActionCode flow. Always return a safe shape (never crash
       callers reading info.data). */
    checkActionCode: async function (code) {
      if (!code) {
        var aerr = new Error('الرابط غير صالح — اطلب رابطًا جديدًا');
        aerr.code = 'auth/invalid-action-code';
        throw aerr;
      }
      return { operation: 'VERIFY_EMAIL', data: {} };
    },
    applyActionCode: async function (code) {
      var r = await fetch(AUTH_URL + '/verify-email?token=' + encodeURIComponent(code), { credentials: 'include' });
      if (!r.ok) {
        var verr2 = new Error('رابط التحقق غير صالح أو منتهي الصلاحية — اطلب رابطًا جديدًا');
        verr2.code = 'auth/invalid-action-code'; verr2.status = r.status;
        throw verr2;
      }
    }
  };

  /* ── Document-style data layer over Neon Data API (PostgREST) ── */
  function DocSnap(col, id, row) {
    this.id = id; this.exists = !!row; this._row = row; this.ref = new DocRef(col, id);
    this.data = function () { return row ? fromRow(col, row) : undefined; };
  }
  function QuerySnap(col, rows) {
    this.docs = rows.map(function (r) { return new DocSnap(col, r.id || (r.store_id + '_' + r.user_uid), r); });
    this.empty = rows.length === 0; this.size = rows.length;
    this.forEach = function (cb) { this.docs.forEach(cb); };
    this.docChanges = function () {
      return this.docs.map(function (d) { return { type: 'added', doc: d }; });
    };
  }
  function pkOf(col) { return col === 'store_follows' ? null : 'id'; }

  function Query(col, filters, order, lim, cursor) {
    this.col = col; this.filters = filters || []; this.order = order || null;
    this.lim = lim || null; this.cursor = cursor || null;
  }
  Query.prototype.where = function (field, op, val) {
    return new Query(this.col, this.filters.concat([[field, op, val]]), this.order, this.lim, this.cursor);
  };
  Query.prototype.orderBy = function (field, dir) {
    return new Query(this.col, this.filters, [field, dir || 'asc'], this.lim, this.cursor);
  };
  Query.prototype.limit = function (n) { return new Query(this.col, this.filters, this.order, n, this.cursor); };
  Query.prototype.startAfter = function (doc) { return new Query(this.col, this.filters, this.order, this.lim, doc); };
  Query.prototype._path = function () {
    var m = FIELD_MAP[this.col] || {}, qs = ['select=' + selectCols(this.col)];
    this.filters.forEach(function (f) {
      var field = m[f[0]] || f[0], op = f[1], val = f[2];
      if (op === '==') qs.push(field + '=eq.' + encodeURIComponent(val));
      else if (op === 'in') qs.push(field + '=in.(' + val.map(function (v) { return '"' + String(v).replace(/"/g, '') + '"'; }).join(',') + ')');
      else if (op === '>') qs.push(field + '=gt.' + encodeURIComponent(val));
      else if (op === '>=') qs.push(field + '=gte.' + encodeURIComponent(val));
      else if (op === '<') qs.push(field + '=lt.' + encodeURIComponent(val));
      else if (op === '<=') qs.push(field + '=lte.' + encodeURIComponent(val));
      else if (op === '!=') qs.push(field + '=neq.' + encodeURIComponent(val));
    });
    if (this.order) {
      var of = m[this.order[0]] || this.order[0];
      qs.push('order=' + of + '.' + (this.order[1] === 'desc' ? 'desc' : 'asc'));
      if (this.cursor) {
        var cv = this.cursor.data ? this.cursor.data()[this.order[0]] : null;
        var ms = cv && typeof cv.toMillis === 'function' ? cv.toMillis() : cv;
        if (ms != null) qs.push(of + '=lt.' + encodeURIComponent(new Date(ms).toISOString()));
      }
    }
    if (this.lim) qs.push('limit=' + this.lim);
    return '/' + this.col + '?' + qs.join('&');
  };
  Query.prototype.get = async function () {
    var rows = await api(this._path());
    return new QuerySnap(this.col, rows || []);
  };
  Query.prototype.onSnapshot = function (cb, errCb) {
    var self = this, stopped = false;
    function tick() {
      if (stopped || document.hidden) return;
      self.get().then(function (s) { if (!stopped) cb(s); }).catch(function (e) { if (errCb) errCb(e); });
    }
    tick();
    var iv = setInterval(tick, 30000);
    return function () { stopped = true; clearInterval(iv); };
  };

  function DocRef(col, id) { this.col = col; this.id = id; }
  DocRef.prototype.get = async function () {
    if (this.col === 'store_follows') {
      var parts = String(this.id).split('_'), uid = parts.slice(1).join('_');
      var rows = await api('/store_follows?select=*&store_id=eq.' + encodeURIComponent(parts[0]) + '&user_uid=eq.' + encodeURIComponent(uid));
      return new DocSnap(this.col, this.id, rows && rows[0]);
    }
    var pk = this.col === 'registration_drafts' ? 'user_uid' : 'id';
    var r = await api('/' + this.col + '?select=' + selectCols(this.col) + '&' + pk + '=eq.' + encodeURIComponent(this.id));
    return new DocSnap(this.col, this.id, r && r[0]);
  };
  DocRef.prototype.set = async function (data, opts) {
    var row = toRow(this.col, data);
    if (this.col === 'store_follows') {
      await api('/rpc/toggle_follow', { method: 'POST', body: { p_store_id: row.store_id, p_user_uid: row.user_uid, p_desired: true } });
      return;
    }
    if (this.col === 'registration_drafts') row.user_uid = row.user_uid || this.id;
    else row.id = this.id;
    if (this.col === 'stores' && currentUser && !currentUser.isAnonymous && !row.owner_uid) row.owner_uid = currentUser.uid;
    if (this.col === 'stores') {
      await ensureUserRow(row);
      /* No upsert for stores: ON CONFLICT DO UPDATE would require SELECT on
         owner_email, which is deliberately unreadable via the Data API.
         Insert if new, PATCH if it exists. */
      var existing = await api('/stores?select=id&id=eq.' + encodeURIComponent(this.id));
      if (existing && existing.length) {
        var updated = await api('/stores?select=id&id=eq.' + encodeURIComponent(this.id),
          { method: 'PATCH', body: row, headers: { Prefer: 'return=representation' } });
        if (!updated || !updated.length) {
          var denied = new Error('permission denied for table stores');
          denied.code = '42501'; denied.status = 403;
          throw denied;
        }
      } else {
        await api('/stores', { method: 'POST', body: row, headers: { Prefer: 'return=minimal' } });
      }
      return;
    }
    var pk = this.col === 'registration_drafts' ? 'user_uid' : 'id';
    await api('/' + this.col + '?on_conflict=' + pk, { method: 'POST', body: row,
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
  };
  DocRef.prototype.update = async function (data) {
    var row = toRow(this.col, data);
    var inc = {};
    Object.keys(row).forEach(function (k) { if (k.indexOf('__increment_') === 0) { inc[k.slice(12)] = row[k]; delete row[k]; } });
    var pk = this.col === 'registration_drafts' ? 'user_uid' : 'id';
    if (Object.keys(row).length) {
      await api('/' + this.col + '?' + pk + '=eq.' + encodeURIComponent(this.id),
        { method: 'PATCH', body: row, headers: { Prefer: 'return=minimal' } });
    }
    if (inc.followers_count != null && this.col === 'stores') {
      /* counter maintained by toggle_follow RPC; ignore direct increment */
    }
  };
  DocRef.prototype.delete = async function () {
    if (this.col === 'store_follows') {
      var parts = String(this.id).split('_'), uid = parts.slice(1).join('_');
      await api('/rpc/toggle_follow', { method: 'POST', body: { p_store_id: parts[0], p_user_uid: uid, p_desired: false } });
      return;
    }
    var pk = this.col === 'registration_drafts' ? 'user_uid' : 'id';
    await api('/' + this.col + '?' + pk + '=eq.' + encodeURIComponent(this.id), { method: 'DELETE' });
  };
  DocRef.prototype.onSnapshot = function (cb, errCb) {
    var self = this, stopped = false;
    function tick() {
      if (stopped || document.hidden) return;
      self.get().then(function (s) { if (!stopped) cb(s); }).catch(function (e) { if (errCb) errCb(e); });
    }
    tick();
    var iv = setInterval(tick, 30000);
    return function () { stopped = true; clearInterval(iv); };
  };

  async function ensureUserRow(storeRow) {
    if (!currentUser || currentUser.isAnonymous) return;
    try {
      await api('/users?on_conflict=id', { method: 'POST',
        body: { id: currentUser.uid, email: currentUser.email, email_verified: currentUser.emailVerified },
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
    } catch (e) {}
  }

  function Collection(col) { Query.call(this, col); this.col = col; }
  Collection.prototype = Object.create(Query.prototype);
  Collection.prototype.doc = function (id) {
    if (!id) id = Math.random().toString(36).slice(2, 12) + Date.now().toString(36).slice(-8);
    return new DocRef(this.col, String(id));
  };
  Collection.prototype.add = async function (data) {
    var ref = this.doc();
    var row = toRow(this.col, data);
    if (this.col === 'products') {
      if (!row.owner_uid && currentUser && !currentUser.isAnonymous) row.owner_uid = currentUser.uid;
      if (!row.created_at) row.created_at = new Date().toISOString();
    }
    row.id = ref.id;
    await api('/' + this.col, { method: 'POST', body: row, headers: { Prefer: 'return=minimal' } });
    return ref;
  };

  var db = {
    collection: function (name) { return new Collection(name); },
    enablePersistence: function () { return Promise.resolve(); },
    settings: function () {},
    batch: function () {
      var ops = [];
      return {
        set: function (ref, data, opts) { ops.push(function () { return ref.set(data, opts); }); return this; },
        update: function (ref, data) { ops.push(function () { return ref.update(data); }); return this; },
        delete: function (ref) { ops.push(function () { return ref.delete(); }); return this; },
        commit: async function () { for (var i = 0; i < ops.length; i++) await ops[i](); }
      };
    },
    runTransaction: async function (fn) {
      var tx = {
        get: function (ref) { return ref.get(); },
        set: function (ref, data, opts) { tx._ops.push(function () { return ref.set(data, opts); }); },
        update: function (ref, data) { tx._ops.push(function () { return ref.update(data); }); },
        delete: function (ref) { tx._ops.push(function () { return ref.delete(); }); },
        _ops: []
      };
      var result = await fn(tx);
      for (var i = 0; i < tx._ops.length; i++) await tx._ops[i]();
      return result;
    }
  };


  /* ── Images: compressed in-browser, uploaded to Neon Object Storage ──
     Server contract (api/image.js): POST {kind, contentType, size} with a
     Neon Auth JWT returns a presigned POST; bytes go straight to the
     branzar-images bucket. Display path: /api/image?key=… (302 to a
     presigned GET). Pre-signup logo/cover uploads use the anonymous
     Neon session; other kinds require a signed-in user. */
  var IMAGE_KINDS = { logo: 800, cover: 1600, product: 1200, image: 1600 };
  var IMAGE_MAX_INPUT = 8 * 1024 * 1024;
  var IMAGE_MAX_BYTES = 1000000;
  function imageKindForTarget(id) {
    id = String(id || '');
    if (id.indexOf('logo') !== -1) return 'logo';
    if (id.indexOf('cover') !== -1) return 'cover';
    if (id.indexOf('product') !== -1 || id.indexOf('color') !== -1) return 'product';
    return 'image';
  }
  function loadBitmap(file) {
    if (window.createImageBitmap) return createImageBitmap(file);
    return new Promise(function (resolve, reject) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('تعذر قراءة الصورة')); };
      img.src = url;
    });
  }
  function canvasBlob(canvas, type, quality) {
    return new Promise(function (resolve) { canvas.toBlob(resolve, type, quality); });
  }
  async function compressImage(file, kind) {
    var bmp = await loadBitmap(file);
    var maxDim = IMAGE_KINDS[kind] || IMAGE_KINDS.image;
    var scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
    var qualities = [0.82, 0.72, 0.62, 0.52];
    for (var attempt = 0; attempt < 8; attempt++) {
      var w = Math.max(1, Math.round(bmp.width * scale));
      var h = Math.max(1, Math.round(bmp.height * scale));
      var canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      canvas.getContext('2d').drawImage(bmp, 0, 0, w, h);
      var blob = await canvasBlob(canvas, 'image/webp', qualities[Math.min(attempt, 3)]);
      if (!blob || blob.type !== 'image/webp') {
        blob = await canvasBlob(canvas, 'image/jpeg', qualities[Math.min(attempt, 3)]);
      }
      if (blob && blob.size <= IMAGE_MAX_BYTES) return { blob: blob, width: w, height: h };
      if (attempt >= 3) scale *= 0.8;
    }
    throw new Error('الصورة كبيرة جدًا حتى بعد الضغط');
  }
  var images = {
    kindForTarget: imageKindForTarget,
    url: function (key) { return '/api/image?key=' + encodeURIComponent(key); },
    upload: async function (file, opts) {
      opts = opts || {};
      var kind = IMAGE_KINDS[opts.kind] ? opts.kind : 'image';
      if (!file) throw new Error('لم يتم اختيار ملف');
      if (!file.type || file.type.indexOf('image/') !== 0) throw new Error('يجب اختيار صورة');
      if (file.size > IMAGE_MAX_INPUT) throw new Error('الحجم أكبر من 8 ميجا');
      var compressed = await compressImage(file, kind);
      // Ask our server to sign the upload (it verifies identity and
      // binds key/type/size), then send bytes straight to Neon Object
      // Storage. No storage secret ever reaches the browser.
      var tok = await getToken();
      var signRes = await fetch('/api/image', { method: 'POST',
        headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: kind, contentType: compressed.blob.type,
          size: compressed.blob.size }) });
      var signed = null;
      try { signed = await signRes.json(); } catch (e) {}
      if (!signRes.ok || !signed || !signed.url || !signed.fields) {
        throw new Error('تعذر تجهيز رفع الصورة');
      }
      var form = new FormData();
      Object.keys(signed.fields).forEach(function (name) {
        form.append(name, signed.fields[name]);
      });
      form.append('file', compressed.blob);
      var upRes = await fetch(signed.url, { method: 'POST', body: form });
      if (!upRes.ok) throw new Error('تعذر رفع الصورة');
      return signed.publicUrl || images.url(signed.key);
    }
  };

  window.BZR = {
    initializeApp: function () {},
    auth: function () { return auth; },
    database: function () { return db; },
    images: images
  };
  window.BZR.auth.GoogleAuthProvider = function () { this.setCustomParameters = function () {}; };
  window.BZR.auth.EmailAuthProvider = {
    credential: function (email, password) { return { email: email, password: password }; }
  };
  window.BZR.auth.Auth = { Persistence: { LOCAL: 'local', SESSION: 'session', NONE: 'none' } };
  window.BZR.database.FieldValue = {
    serverTimestamp: function () { return { __bzrServerTs: true }; },
    increment: function (n) { return { __bzrIncrement: n }; },
    arrayUnion: function (v) { return v; },
    arrayRemove: function (v) { return v; },
    delete: function () { return null; }
  };
  window.BZR.database.Timestamp = {
    now: function () { return tsObj(Date.now()); },
    fromMillis: function (ms) { return tsObj(ms); }
  };
  window.BZRNeon = { authUrl: AUTH_URL, apiUrl: API_URL, refreshSession: refreshSession };
})();
