/* ═══════════════════════════════════════════════════════════
   BranZar v9.17.1 — ui.js
   Layer 3: UI + Theme + View + Search + Render + Modals + Cart + PWA + SW
   ✅ v9.17.1: Live store name resolution
                - Product card shows live store name (by store_id lookup)
                - Product modal shows live store name
                - WhatsApp cart message uses live store name per item
   ═══════════════════════════════════════════════════════════ */
'use strict';

/* ═══════════════════════════════════════════════════════════════
   🎨 SVG Icon Engine
   ═══════════════════════════════════════════════════════════════ */
var SVG_NS = 'http://www.w3.org/2000/svg';
var XLINK_NS = 'http://www.w3.org/1999/xlink';
function bzrSvgIcon(iconId, className) {
  var svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', className || 'mi mi-sm');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.setAttribute('viewBox', '0 0 24 24');
  var use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', '#' + iconId);
  use.setAttributeNS(XLINK_NS, 'xlink:href', '#' + iconId);
  svg.appendChild(use);
  return svg;
}
function bzrSetIcon(parentEl, iconId, className) {
  if (!parentEl) return;
  while (parentEl.firstChild) parentEl.removeChild(parentEl.firstChild);
  parentEl.appendChild(bzrSvgIcon(iconId, className || 'mi mi-sm'));
}
window.bzrSvgIcon = bzrSvgIcon;
window.bzrSetIcon = bzrSetIcon;

/* ═══ Currency ═══ */
var _BZR_FALLBACK_CURRENCY = { code: 'SDG', name: 'جنيه سوداني', symbol: 'SDG', flag: '🇸🇩' };
var _BZR_LEGACY_SYMBOLS = { 'ج.س': 'SDG', 'ج.س.': 'SDG', 'جنيه': 'SDG', 'جنية': 'SDG', 'sdg': 'SDG', 'SDG': 'SDG', 'usd': 'USD', 'USD': 'USD' };

function bzrNormalizeCurrencySymbol(sym) {
  if (!sym) return null;
  var s = String(sym).trim();
  if (_BZR_LEGACY_SYMBOLS[s]) return _BZR_LEGACY_SYMBOLS[s];
  var lower = s.toLowerCase();
  for (var k in _BZR_LEGACY_SYMBOLS) { if (_BZR_LEGACY_SYMBOLS.hasOwnProperty(k) && k.toLowerCase() === lower) return _BZR_LEGACY_SYMBOLS[k]; }
  return s;
}

function bzrResolveProductCurrency(product) {
  if (typeof window.BZR_CURRENCIES === 'undefined') return _BZR_FALLBACK_CURRENCY;
  if (!product) return window.BZR_CURRENCIES[window.BZR_DEFAULT_CURRENCY] || _BZR_FALLBACK_CURRENCY;
  if (product.currency) {
    var normalized = bzrNormalizeCurrencySymbol(String(product.currency).trim());
    var found = (typeof window.bzrGetCurrencyBySymbol === 'function') ? window.bzrGetCurrencyBySymbol(normalized) : null;
    if (found) return found;
    return { code: normalized, name: normalized, symbol: normalized, flag: '💱' };
  }
  try {
    if (product.store_id && typeof stores !== 'undefined' && Array.isArray(stores)) {
      var store = stores.find(function (s) { return s && s.id === product.store_id; });
      if (store && store.currency && typeof window.bzrGetCurrencyByCode === 'function') return window.bzrGetCurrencyByCode(store.currency);
    } else if (product.store_name && typeof stores !== 'undefined' && Array.isArray(stores)) {
      var storeByName = stores.find(function (s) { return s && s.name === product.store_name; });
      if (storeByName && storeByName.currency && typeof window.bzrGetCurrencyByCode === 'function') return window.bzrGetCurrencyByCode(storeByName.currency);
    }
  } catch (e) {}
  return window.BZR_CURRENCIES[window.BZR_DEFAULT_CURRENCY] || _BZR_FALLBACK_CURRENCY;
}

function bzrSafeFormatPrice(price, currencySymbol) {
  var sym = bzrNormalizeCurrencySymbol(currencySymbol) || _BZR_FALLBACK_CURRENCY.symbol;
  if (typeof window.bzrFormatPrice === 'function') return window.bzrFormatPrice(price, sym);
  return (parseFloat(price) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ' + sym;
}

window.bzrResolveProductCurrency = bzrResolveProductCurrency;
window.bzrSafeFormatPrice = bzrSafeFormatPrice;
window.bzrNormalizeCurrencySymbol = bzrNormalizeCurrencySymbol;

/* 🆕 v9.17.1 — Live store name resolver */
function bzrResolveStoreName(product) {
  if (!product) return '';
  try {
    if (product.store_id && typeof stores !== 'undefined' && Array.isArray(stores)) {
      var live = stores.find(function (s) { return s && String(s.id) === String(product.store_id); });
      if (live && live.name) return live.name;
    }
  } catch (e) {}
  return product.store_name || '';
}
window.bzrResolveStoreName = bzrResolveStoreName;
var storeDetailUnsubscribe = null, storeExpiryTimeout = null;

(function migrateLegacyCartCurrencies() {
  try {
    var key = (typeof KEYS !== 'undefined' && KEYS.CART) ? KEYS.CART : 'branzar_cart';
    var raw = localStorage.getItem(key); if (!raw) return;
    var list = JSON.parse(raw); if (!Array.isArray(list)) return;
    var changed = false;
    list.forEach(function (it) { if (it && it.currency) { var norm = bzrNormalizeCurrencySymbol(it.currency); if (norm && norm !== it.currency) { it.currency = norm; changed = true; } } });
    if (changed) localStorage.setItem(key, JSON.stringify(list));
  } catch (e) {}
})();

/* ═══ THEME ═══ */
function applyTheme(theme) {
  document.body.classList.toggle('theme-dark', theme === 'dark');
  var accountSwitch = document.getElementById('accountThemeSwitch');
  if (accountSwitch) accountSwitch.classList.toggle('on', theme === 'dark');
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0F172A' : '#FF7A00');
}
function initTheme() {
  var saved = localStorage.getItem(KEYS.THEME);
  if (saved) { applyTheme(saved); return; }
  applyTheme(window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
}
function toggleTheme() {
  var current = document.body.classList.contains('theme-dark') ? 'dark' : 'light';
  var next = current === 'dark' ? 'light' : 'dark';
  applyTheme(next); localStorage.setItem(KEYS.THEME, next); haptic('light');
}
document.getElementById('themeToggleBtn')?.addEventListener('click', toggleTheme);
document.getElementById('accountThemeSwitch')?.addEventListener('click', toggleTheme);
document.getElementById('accountThemeSwitch')?.addEventListener('keydown', function (e) {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleTheme(); }
});

/* ═══ VIEW MODE ═══ */
function applyViewMode(mode) {
  document.body.classList.remove('view-mobile', 'view-desktop');
  document.body.classList.add('view-' + mode);
  $$('.view-toggle-pill button').forEach(function(b){ b.classList.toggle('active', b.dataset.view === mode); });
  localStorage.setItem(KEYS.VIEW, mode);
}
function initViewMode() {
  var saved = localStorage.getItem(KEYS.VIEW);
  if (saved) { applyViewMode(saved); return; }
  var isMobile = /Android|iPhone|iPad|iPod|Opera Mini|IEMobile|Mobile/i.test(navigator.userAgent) || window.matchMedia('(max-width: 767px)').matches;
  applyViewMode(isMobile ? 'mobile' : 'desktop');
}
function setView(mode) { applyViewMode(mode); haptic('light'); }
document.getElementById('viewMobileBtn')?.addEventListener('click', function(){ setView('mobile'); });
document.getElementById('viewDesktopBtn')?.addEventListener('click', function(){ setView('desktop'); });
document.getElementById('accountViewMobileBtn')?.addEventListener('click', function(){ setView('mobile'); });
document.getElementById('accountViewDesktopBtn')?.addEventListener('click', function(){ setView('desktop'); });

/* ═══ AUTO-SCROLL ═══ */
var isHoveringStores = false, lastStoresInteraction = 0, _scrollRAFId = null, _lastScrollFrame = 0;
var isHoveringCategories = false, lastCategoriesInteraction = 0, _catScrollRAFId = null, _lastCatScrollFrame = 0;
function getStoresMaxScroll() { var c = document.getElementById('storesScrollContainer'); return c ? Math.max(0, c.scrollWidth - c.clientWidth) : 0; }
function getCategoriesMaxScroll() { var c = document.getElementById('categoriesContainer'); return c ? Math.max(0, c.scrollWidth - c.clientWidth) : 0; }
function _autoScrollLoop(ts) {
  var c = document.getElementById('storesScrollContainer'); if (!c) { _scrollRAFId = null; return; }
  if (!isPageVisible) { _scrollRAFId = requestAnimationFrame(_autoScrollLoop); return; }
  if (isHoveringStores || (Date.now() - lastStoresInteraction < CONFIG.AUTO_SCROLL_RESUME)) { _scrollRAFId = requestAnimationFrame(_autoScrollLoop); return; }
  if (ts - _lastScrollFrame < CONFIG.AUTO_SCROLL_INTERVAL) { _scrollRAFId = requestAnimationFrame(_autoScrollLoop); return; }
  _lastScrollFrame = ts;
  var max = getStoresMaxScroll(); if (max <= 0) { _scrollRAFId = null; return; }
  if (c.scrollLeft <= 1) c.scrollLeft = max; else c.scrollLeft -= CONFIG.SCROLL_STEP;
  _scrollRAFId = requestAnimationFrame(_autoScrollLoop);
}
function startAutoScroll() { stopAutoScroll(); var c = document.getElementById('storesScrollContainer'); if (!c) return; requestAnimationFrame(function(){ c.scrollLeft = getStoresMaxScroll(); _scrollRAFId = requestAnimationFrame(_autoScrollLoop); }); }
function stopAutoScroll() { if (_scrollRAFId) { cancelAnimationFrame(_scrollRAFId); _scrollRAFId = null; } }
function _categoriesAutoScrollLoop(ts) {
  var c = document.getElementById('categoriesContainer'); if (!c) { _catScrollRAFId = null; return; }
  if (!isPageVisible) { _catScrollRAFId = requestAnimationFrame(_categoriesAutoScrollLoop); return; }
  if (isHoveringCategories || (Date.now() - lastCategoriesInteraction < CONFIG.AUTO_SCROLL_RESUME)) { _catScrollRAFId = requestAnimationFrame(_categoriesAutoScrollLoop); return; }
  if (ts - _lastCatScrollFrame < CONFIG.AUTO_SCROLL_INTERVAL) { _catScrollRAFId = requestAnimationFrame(_categoriesAutoScrollLoop); return; }
  _lastCatScrollFrame = ts;
  var max = getCategoriesMaxScroll(); if (max <= 0) { _catScrollRAFId = null; return; }
  if (c.scrollLeft <= 1) c.scrollLeft = max; else c.scrollLeft -= CONFIG.SCROLL_STEP;
  _catScrollRAFId = requestAnimationFrame(_categoriesAutoScrollLoop);
}
function startCategoriesAutoScroll() { stopCategoriesAutoScroll(); var c = document.getElementById('categoriesContainer'); if (!c) return; requestAnimationFrame(function(){ c.scrollLeft = getCategoriesMaxScroll(); _catScrollRAFId = requestAnimationFrame(_categoriesAutoScrollLoop); }); }
function stopCategoriesAutoScroll() { if (_catScrollRAFId) { cancelAnimationFrame(_catScrollRAFId); _catScrollRAFId = null; } }

/* ═══ BODY SCROLL LOCK ═══ */
function updateBodyScroll() {
  var anyOpen = !document.getElementById('storeModal').classList.contains('hidden') ||
                !document.getElementById('productModal').classList.contains('hidden') ||
                document.getElementById('cartSidebar').classList.contains('open') ||
                !document.getElementById('accountModal').classList.contains('hidden');
  document.body.style.overflow = anyOpen ? 'hidden' : '';
  document.body.classList.toggle('modal-open', anyOpen);
}

/* ═══ ANDROID BACK ═══ */
var _ignoreNextPop = false;
function bzrPushModal() { try { history.pushState({ bzrModal: Date.now() }, ''); } catch(e){} }
function bzrCloseModalUI() { if (history.state && history.state.bzrModal) { _ignoreNextPop = true; try { history.back(); } catch(e){ _ignoreNextPop = false; } } }
function closeTopmostModal() {
  if (!document.getElementById('productModal').classList.contains('hidden')) { closeProductModalInternal(); return true; }
  if (!document.getElementById('accountModal').classList.contains('hidden')) { closeAccountModalInternal(); return true; }
  if (!document.getElementById('storeModal').classList.contains('hidden')) { closeStoreModalInternal(); return true; }
  if (document.getElementById('cartSidebar').classList.contains('open')) { closeCartInternal(); return true; }
  return false;
}
window.addEventListener('popstate', function () { if (_ignoreNextPop) { _ignoreNextPop = false; return; } closeTopmostModal(); });

/* ═══ BOTTOM NAV ═══ */
var bottomNav = document.getElementById('bzrBottomNav');
var bottomNavBadge = document.getElementById('bottomNavCartBadge');
function setActiveNav(nav) { if (!bottomNav) return; bottomNav.querySelectorAll('.bzr-nav-item').forEach(function(b){ b.classList.toggle('active', b.dataset.nav === nav); }); }
bottomNav?.addEventListener('click', function (e) {
  var btn = e.target.closest('.bzr-nav-item'); if (!btn) return; haptic('light');
  var nav = btn.dataset.nav;
  if (nav === 'home') { window.scrollTo({ top: 0, behavior: 'smooth' }); setActiveNav('home'); }
  else if (nav === 'categories') { var sec = document.getElementById('categories'); if (sec) { sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); setActiveNav('categories'); } }
  else if (nav === 'cart') { openCart(); }
  else if (nav === 'account') { openAccountModal(); }
});
function updateBottomNavBadge() {
  if (!bottomNavBadge) return;
  var total = cart.reduce(function(s,i){ return s + i.quantity; }, 0);
  if (total > 0) { bottomNavBadge.textContent = total > 99 ? '99+' : total; bottomNavBadge.style.display = 'flex'; }
  else bottomNavBadge.style.display = 'none';
}

/* ═══ ACCOUNT MODAL ═══ */
var accountModal = document.getElementById('accountModal');
var createStoreModal = document.getElementById('createStoreModal');
function openAccountModal() { accountModal.classList.remove('hidden'); updateBodyScroll(); haptic('light'); bzrPushModal(); }
function closeAccountModalInternal() { accountModal.classList.add('hidden'); updateBodyScroll(); }
function closeAccountModal() { closeAccountModalInternal(); bzrCloseModalUI(); }
document.getElementById('closeAccountModal')?.addEventListener('click', closeAccountModal);
document.getElementById('accountOverlay')?.addEventListener('click', closeAccountModal);
document.getElementById('logoMenuBtn')?.addEventListener('click', function () { haptic('light'); window.scrollTo({ top: 0, behavior: 'smooth' }); });
document.getElementById('accountShareAppBtn')?.addEventListener('click', async function () {
  haptic('medium');
  var shareData = { title: 'BranZar - بران زار', text: 'اكتشف أفضل المتاجر والبراندات السودانية والعالمية في مكان واحد 🛒🛍️', url: 'https://branzar.com/' };
  if (navigator.share) { try { await navigator.share(shareData); return; } catch (err) { if (err && err.name === 'AbortError') return; } }
  try {
    if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(shareData.url); showToast('✅ تم نسخ رابط التطبيق'); }
    else { var ta = document.createElement('textarea'); ta.value = shareData.url; ta.style.cssText = 'position:fixed;left:-9999px;top:-9999px;'; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta); showToast('✅ تم نسخ رابط التطبيق'); }
  } catch (e) { showToast('تعذر نسخ الرابط'); }
});

/* ═══ Persistent install action: Google Play on Android, PWA on iPhone/desktop ═══ */
var deferredPrompt = null;
var ANDROID_APP_ID = 'app.vercel.branzar.twa';
var installWidget = document.getElementById('installWidget');
var installPlayAction = document.getElementById('installPlayAction');
var installPwaAction = document.getElementById('installPwaAction');
var installPwaGuide = document.getElementById('installPwaGuide');
var installCheckRunning = false;
var PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=app.vercel.branzar.twa';
// ارفع هذا الرقم عند إصدار تحديث جديد حتى يظهر البانر من جديد للمستخدمين.
var APP_UPDATE_VERSION = '2026-11-29-1';
var APP_UPDATE_DISMISSED_KEY = 'bzr_app_update_dismissed_version';
var APP_UPDATE_LAST_SHOWN_KEY = 'bzr_app_update_last_shown';
var appStoreUpdateBanner = document.getElementById('appStoreUpdateBanner');
var appStoreUpdateAction = document.getElementById('appStoreUpdateAction');

function isStandaloneMode() {
  return window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.navigator.standalone === true ||
    (document.referrer || '').indexOf('android-app://') === 0;
}
function isIOS() {
  var ua = navigator.userAgent || '';
  return /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
function isAndroid() { return /Android/i.test(navigator.userAgent || ''); }
function isPreviouslyInstalled() { try { return localStorage.getItem(KEYS.INSTALLED) === 'true'; } catch(e) { return false; } }
function markInstallComplete() { try { localStorage.setItem(KEYS.INSTALLED, 'true'); } catch(e) {} }
function hideInstallWidget() {
  if (!installWidget) return;
  installWidget.classList.remove('is-visible');
  window.setTimeout(function () { installWidget.hidden = true; }, 240);
}
function showInstallGuide() {
  if (!installPwaGuide) return;
  var steps = isIOS()
    ? '<button type="button" class="install-guide-close" aria-label="إغلاق التعليمات">×</button><strong>إضافة BranZar إلى الشاشة الرئيسية</strong><ol><li>اضغط زر المشاركة في Safari.</li><li>اختر «إضافة إلى الشاشة الرئيسية».</li><li>اضغط «إضافة»، ثم افتح BranZar من الأيقونة.</li></ol>'
    : '<button type="button" class="install-guide-close" aria-label="إغلاق التعليمات">×</button><strong>تثبيت BranZar على Chrome</strong><ol><li>افتح قائمة Chrome ⋮ أعلى الصفحة.</li><li>اختر «تثبيت BranZar» أو «تثبيت الصفحة كتطبيق».</li><li>وافق على التثبيت لفتح BranZar كتطبيق.</li></ol>';
  installPwaGuide.innerHTML = steps;
  installPwaGuide.hidden = false;
  installPwaGuide.querySelector('.install-guide-close')?.addEventListener('click', function () { installPwaGuide.hidden = true; });
}
function showInstallChoice() {
  if (!installWidget || isStandaloneMode() || isPreviouslyInstalled()) return;
  if (isAndroid()) {
    installPlayAction.hidden = false;
    installPwaAction.hidden = true;
  } else {
    installPlayAction.hidden = true;
    installPwaAction.hidden = false;
    installPwaAction.querySelector('span').textContent = isIOS() ? 'طريقة التثبيت على iPhone' : (deferredPrompt ? 'ثبّت BranZar الآن' : 'ثبّت BranZar');
  }
  installWidget.hidden = false;
  requestAnimationFrame(function () { installWidget.classList.add('is-visible'); });
}
async function hasRelatedAndroidApp() {
  if (!isAndroid() || typeof navigator.getInstalledRelatedApps !== 'function') return false;
  try {
    var apps = await navigator.getInstalledRelatedApps();
    return apps.some(function (app) { return app.id === ANDROID_APP_ID; });
  } catch (e) { return false; }
}
function getAppUpdateTodayKey() { return new Date().toISOString().slice(0, 10); }
function isAppUpdateDismissed() {
  try { return localStorage.getItem(APP_UPDATE_DISMISSED_KEY) === APP_UPDATE_VERSION; } catch (e) { return false; }
}
function hideAppStoreUpdateBanner() {
  if (!appStoreUpdateBanner) return;
  appStoreUpdateBanner.classList.remove('is-visible');
  window.setTimeout(function () { appStoreUpdateBanner.hidden = true; }, 220);
}
async function initAppStoreUpdateBanner() {
  if (!appStoreUpdateBanner || !appStoreUpdateAction || !isAndroid() || isAppUpdateDismissed()) return;

  // standalone تعني أن الصفحة تعمل داخل TWA/PWA. وخارجها نستخدم
  // getInstalledRelatedApps حتى لا يظهر بانر التحديث لمستخدم موقع عادي.
  var installed = isStandaloneMode() || await hasRelatedAndroidApp();
  if (!installed || isAppUpdateDismissed()) return;

  var today = getAppUpdateTodayKey();
  var lastShown = '';
  try { lastShown = localStorage.getItem(APP_UPDATE_LAST_SHOWN_KEY) || ''; } catch (e) {}
  if (lastShown === today) return;

  try { localStorage.setItem(APP_UPDATE_LAST_SHOWN_KEY, today); } catch (e) {}
  appStoreUpdateBanner.hidden = false;
  requestAnimationFrame(function () { appStoreUpdateBanner.classList.add('is-visible'); });
}
if (appStoreUpdateAction) appStoreUpdateAction.addEventListener('click', function () {
  try { localStorage.setItem(APP_UPDATE_DISMISSED_KEY, APP_UPDATE_VERSION); } catch (e) {}
  hideAppStoreUpdateBanner();
  window.setTimeout(function () { window.location.href = PLAY_STORE_URL; }, 80);
});
async function checkInstallStatus() {
  if (installCheckRunning || !installWidget || document.visibilityState === 'prerender') return;
  if (isStandaloneMode()) { markInstallComplete(); hideInstallWidget(); return; }
  if (isPreviouslyInstalled()) { hideInstallWidget(); return; }
  installCheckRunning = true;
  try {
    if (await hasRelatedAndroidApp()) {
      markInstallComplete();
      hideInstallWidget();
      return;
    }
    showInstallChoice();
  } finally { installCheckRunning = false; }
}
window.addEventListener('beforeinstallprompt', function (e) {
  e.preventDefault();
  deferredPrompt = e;
  if (!isAndroid() && !isIOS() && installPwaAction) installPwaAction.querySelector('span').textContent = 'ثبّت BranZar الآن';
});
window.addEventListener('appinstalled', function () {
  markInstallComplete();
  deferredPrompt = null;
  hideInstallWidget();
  try { showToast('✅ تم تثبيت BranZar بنجاح'); haptic('heavy'); } catch(e) {}
});
if (installPlayAction) installPlayAction.addEventListener('click', function () {
  // فتح متجر Google Play يعني أن المستخدم بدأ التثبيت من الهاتف؛ احفظ اختياره
  // حتى لا يعود الزر عند الرجوع للموقع أو إعادة فتحه.
  markInstallComplete();
  hideInstallWidget();
});
if (installPwaAction) installPwaAction.addEventListener('click', async function () {
  if (isIOS() || !deferredPrompt) {
    // في iPhone أو Chrome بدون prompt، تظهر التعليمات مرة واحدة فقط.
    markInstallComplete();
    showInstallGuide();
    return;
  }
  try {
    var promptEvent = deferredPrompt;
    deferredPrompt = null;
    await promptEvent.prompt();
    var choice = await promptEvent.userChoice;
    if (choice && choice.outcome === 'accepted') {
      markInstallComplete();
      installPwaAction.querySelector('span').textContent = 'جارٍ تثبيت BranZar…';
      hideInstallWidget();
    } else {
      installPwaAction.querySelector('span').textContent = 'طريقة التثبيت على Chrome';
    }
  } catch (err) { showInstallGuide(); }
});
async function initInstallWidget() { await checkInstallStatus(); }
if (document.readyState === 'complete') {
  window.setTimeout(initInstallWidget, 1200);
  window.setTimeout(initAppStoreUpdateBanner, 1400);
} else window.addEventListener('load', function () {
  window.setTimeout(initInstallWidget, 1200);
  window.setTimeout(initAppStoreUpdateBanner, 1400);
}, { once: true });
function refreshInstallStatusOnReturn() {
  if (document.visibilityState !== 'visible') return;
  [0, 500, 1500, 3500, 7000].forEach(function (delay) {
    window.setTimeout(checkInstallStatus, delay);
  });
}
window.addEventListener('pageshow', refreshInstallStatusOnReturn);
window.addEventListener('focus', refreshInstallStatusOnReturn);
document.addEventListener('visibilitychange', refreshInstallStatusOnReturn);

/* ═══ NOTIFICATIONS ═══ */
var messaging = null;
var NOTIF_PROMPT_KEY = 'branzarNotifPromptShownAt';
var NOTIF_DISMISS_KEY = 'branzarNotifDismissed';
var NOTIF_DELAY_DAYS = 7;
function isNotificationSupported() { return 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window; }
function getNotifLastActionTime() { try { return Math.max(Number(localStorage.getItem(NOTIF_PROMPT_KEY) || 0), Number(localStorage.getItem(NOTIF_DISMISS_KEY) || 0)); } catch (error) { return 0; } }
function shouldShowNotifBanner() { if (!isNotificationSupported() || Notification.permission === 'granted' || Notification.permission === 'denied') return false; var lastAction = getNotifLastActionTime(); if (lastAction && Date.now() - lastAction < NOTIF_DELAY_DAYS * 24 * 60 * 60 * 1000) return false; return true; }
function markNotifPromptShown() { try { localStorage.setItem(NOTIF_PROMPT_KEY, Date.now().toString()); } catch (error) {} }
function markNotifDismissed() { try { localStorage.setItem(NOTIF_DISMISS_KEY, Date.now().toString()); } catch (error) {} }
function showNotifBanner() { var banner = document.getElementById('notifPermissionBanner'); if (!banner) return; markNotifPromptShown(); banner.classList.remove('hidden'); requestAnimationFrame(function(){ setTimeout(function(){ banner.classList.add('show'); }, 50); }); }
function hideNotifBanner() { var banner = document.getElementById('notifPermissionBanner'); if (!banner) return; banner.classList.remove('show'); setTimeout(function(){ banner.classList.add('hidden'); }, 600); }
async function registerFCMToken(reg) {
  try {
    var token = await messaging.getToken({ vapidKey: CONFIG.VAPID, serviceWorkerRegistration: reg });
    if (!token) return null;
    localStorage.setItem(KEYS.FCM_TOKEN, token);
    var previousToken = localStorage.getItem(KEYS.FCM_TOKEN + '_saved');
    if (previousToken !== token) {
      await db.collection('fcm_tokens').doc(token).set({ token: token, createdAt: firebase.firestore.FieldValue.serverTimestamp(), lastSeen: firebase.firestore.FieldValue.serverTimestamp(), active: true }, { merge: true });
      localStorage.setItem(KEYS.FCM_TOKEN + '_saved', token);
    }
    return token;
  } catch (error) { return null; }
}
async function initFCM() {
  try {
    if (!isNotificationSupported()) return;
    messaging = firebase.messaging(); var reg = await navigator.serviceWorker.ready;
    messaging.onMessage(function (payload) {
      var title = (payload.notification && payload.notification.title) || 'إشعار جديد';
      var body = (payload.notification && payload.notification.body) || 'لديك جديد في BranZar';
      showPushToast(title, body);
    });
    if (Notification.permission === 'granted') await registerFCMToken(reg);
    else if (shouldShowNotifBanner()) setTimeout(function(){ if (shouldShowNotifBanner()) showNotifBanner(); }, 12000);
  } catch (error) {}
}
function showPushToast(title, body) {
  var toast = document.getElementById('pushToast'); if (!toast) return;
  var titleEl = document.getElementById('pushToastTitle'), bodyEl = document.getElementById('pushToastBody');
  if (titleEl) titleEl.textContent = title; if (bodyEl) bodyEl.textContent = body;
  toast.classList.add('show'); setTimeout(function(){ toast.classList.remove('show'); }, 5000);
}
document.getElementById('enableNotifBtn')?.addEventListener('click', async function () {
  var button = document.getElementById('enableNotifBtn'); if (!button) return; button.disabled = true;
  try {
    var permission = await Notification.requestPermission();
    if (permission === 'granted') { await registerFCMToken(await navigator.serviceWorker.ready); hideNotifBanner(); showToast('✅ تم تفعيل الإشعارات'); haptic('medium'); }
    else { markNotifDismissed(); hideNotifBanner(); }
  } catch (error) { markNotifDismissed(); hideNotifBanner(); } finally { button.disabled = false; }
});
document.getElementById('dismissNotifBtn')?.addEventListener('click', function () { markNotifDismissed(); hideNotifBanner(); });

/* ═══ SEARCH ═══ */
var searchInput = document.getElementById('searchInput');
var searchWrapper = document.getElementById('bzrSearchWrapper');
var searchResults = document.getElementById('searchResults');
var searchClearBtn = document.getElementById('searchClearBtn');
var performSearchDebounced = debounce(performSearch, CONFIG.SEARCH_DEBOUNCE_MS);

searchInput?.addEventListener('input', function (e) {
  if (searchInput.value.trim()) searchWrapper.classList.add('has-value'); else searchWrapper.classList.remove('has-value');
  performSearchDebounced(e.target.value);
});
searchInput?.addEventListener('focus', function () { if (searchInput.value.trim()) performSearch(searchInput.value); });
searchClearBtn?.addEventListener('click', function () { searchInput.value = ''; searchWrapper.classList.remove('has-value'); searchResults.classList.remove('show'); searchInput.focus(); });
document.addEventListener('click', function (e) { if (!searchResults.contains(e.target) && !searchWrapper.contains(e.target)) searchResults.classList.remove('show'); });

function performSearch(query) {
  query = (query || '').trim().toLowerCase().slice(0, 100); if (!query) { searchResults.classList.remove('show'); return; }
  var searchPool = allProductsLocal.slice(0, CONFIG.SEARCH_CAP);
  var matchedCats = categories.filter(function(c){ return c.toLowerCase().indexOf(query) > -1; });
  var matchedStores = stores.filter(function(s){ return (s.name || '').toLowerCase().indexOf(query) > -1 || (s.category || '').toLowerCase().indexOf(query) > -1; });
  var matchedProducts = searchPool.filter(function(p){
    if (typeof window.bzrCanDisplayProduct === 'function' && !window.bzrCanDisplayProduct(p, stores, currentStore)) return false;
    var liveName = bzrResolveStoreName(p);
    return (p.name || '').toLowerCase().indexOf(query) > -1 || liveName.toLowerCase().indexOf(query) > -1;
  }).slice(0, 8);
  searchResults.innerHTML = '';
  if (!matchedCats.length && !matchedStores.length && !matchedProducts.length) {
    searchResults.innerHTML = '<div style="text-align:center;padding:2rem 0;color:var(--c-text-soft);"><p style="font-weight:700;">لا توجد نتائج</p></div>';
    searchResults.classList.add('show'); return;
  }
  if (matchedCats.length) {
    searchResults.appendChild(createSectionTitle('الفئات'));
    var chips = document.createElement('div'); chips.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px;';
    matchedCats.forEach(function(cat){
      var chip = document.createElement('button'); chip.className = 'chip'; chip.textContent = cat;
      chip.addEventListener('click', function(){ searchResults.classList.remove('show'); searchInput.value = ''; searchWrapper.classList.remove('has-value'); goToCategory(cat); });
      chips.appendChild(chip);
    });
    searchResults.appendChild(chips);
  }
  if (matchedStores.length) {
    searchResults.appendChild(createSectionTitle('المتاجر (' + matchedStores.length + ')'));
    matchedStores.slice(0, 5).forEach(function(store){ searchResults.appendChild(createSearchStoreRow(store)); });
  }
  if (matchedProducts.length) {
    searchResults.appendChild(createSectionTitle('المنتجات (' + matchedProducts.length + ')'));
    matchedProducts.forEach(function(p){ searchResults.appendChild(createSearchProductRow(p)); });
  }
  searchResults.classList.add('show');
}
function createSectionTitle(txt) { var p = document.createElement('p'); p.style.cssText = 'font-size:0.78rem;font-weight:800;color:var(--c-text-soft);margin:14px 0 10px;'; p.textContent = txt; return p; }

function createSearchStoreRow(store) {
  var row = document.createElement('div'); row.style.cssText = 'display:flex;align-items:center;gap:12px;padding:10px;border-radius:12px;cursor:pointer;';
  row.onmouseover = function(){ row.style.background = 'var(--c-surface-2)'; }; row.onmouseout = function(){ row.style.background = ''; };
  var img = document.createElement('img'); img.style.cssText = 'width:42px;height:42px;border-radius:50%;object-fit:cover;background:var(--c-surface-2);flex-shrink:0;'; img.src = optimizeCloudinaryUrl(store.logo_url) || 'https://via.placeholder.com/150/FF7A00/FFFFFF?text=Store';
  var info = document.createElement('div'); info.style.cssText = 'flex:1;min-width:0;';
  var nm = document.createElement('div'); nm.style.cssText = 'font-weight:800;font-size:0.88rem;color:var(--c-text);display:flex;align-items:center;gap:4px;';
  if (store.is_verified) { var v = document.createElement('span'); v.className = 'verified-icon'; v.innerHTML = VERIFIED_BADGE_SVG; nm.appendChild(v); }
  var nameText = document.createElement('span'); nameText.textContent = store.name || ''; nm.appendChild(nameText);
  var meta = document.createElement('div'); meta.style.cssText = 'font-size:0.72rem;color:var(--c-text-soft);margin-top:2px;'; meta.textContent = (store.category || 'عام');
  info.appendChild(nm); info.appendChild(meta);
  var arrow = document.createElement('span'); arrow.style.cssText = 'color:var(--c-text-soft);display:inline-flex;align-items:center;flex-shrink:0;'; arrow.appendChild(bzrSvgIcon('mi-chevron-left', 'mi mi-xs'));
  row.appendChild(img); row.appendChild(info); row.appendChild(arrow);
  row.addEventListener('click', function(){ searchResults.classList.remove('show'); searchInput.value = ''; searchWrapper.classList.remove('has-value'); openStoreModal(store); });
  return row;
}
function createSearchProductRow(product) {
  var row = document.createElement('div'); row.style.cssText = 'display:flex;align-items:center;gap:12px;padding:10px;border-radius:12px;cursor:pointer;';
  row.onmouseover = function(){ row.style.background = 'var(--c-surface-2)'; }; row.onmouseout = function(){ row.style.background = ''; };
  var img = document.createElement('img'); img.style.cssText = 'width:42px;height:42px;border-radius:10px;object-fit:contain;background:var(--c-surface-2);padding:4px;flex-shrink:0;'; img.src = optimizeCloudinaryUrl(product.img_url) || 'https://via.placeholder.com/100';
  var info = document.createElement('div'); info.style.cssText = 'flex:1;min-width:0;';
  var nm = document.createElement('div'); nm.style.cssText = 'font-weight:800;font-size:0.88rem;color:var(--c-text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;'; nm.textContent = product.name || '';
  var meta = document.createElement('div'); meta.style.cssText = 'font-size:0.72rem;color:#FF7A00;margin-top:2px;font-weight:800;'; meta.textContent = bzrSafeFormatPrice(parseFloat(product.price) || 0, bzrResolveProductCurrency(product).symbol);
  info.appendChild(nm); info.appendChild(meta);
  row.appendChild(img); row.appendChild(info);
  row.addEventListener('click', function () {
    searchResults.classList.remove('show'); searchInput.value = ''; searchWrapper.classList.remove('has-value');
    // 🆕 Use live store name
    var liveName = bzrResolveStoreName(product);
    openProductModal({
      id: product.id, name: product.name, img_url: product.img_url,
      price: parseFloat(product.price) || 0,
      original_price: product.original_price ? parseFloat(product.original_price) : null,
      store_id: product.store_id,
      store_name: liveName,
      description: product.description || '',
      colors: product.colors || null,
      category: product.category || null,
      currency: bzrNormalizeCurrencySymbol(product.currency) || null
    });
  });
  return row;
}
function goToCategory(cat) {
  currentCategory = cat; filterStoresByCategory(cat);
  var btns = Array.from(document.getElementById('categoriesContainer').querySelectorAll('button'));
  var target = btns.find(function(b){ return b.textContent.trim() === cat; }); if (target) highlightCategory(target);
  applyProductsFilter(cat);
  var s = document.getElementById('stores'); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ═══ RENDER STORES ═══ */
function displayStores() {
  var c = document.getElementById('storesScrollContainer'); c.innerHTML = '';
  var frag = document.createDocumentFragment(); stores.forEach(function(s){ frag.appendChild(createStoreCard(s)); }); c.appendChild(frag);
}
function createStoreCard(store) {
  var storeId = getStoreId(store); var followed = isStoreFollowed(storeId);
  var card = document.createElement('div'); card.className = 'store-card';
  card.dataset.storeId = String(storeId);
  var cover = document.createElement('img'); cover.className = 'cover-image'; cover.loading = 'lazy'; cover.alt = store.name || ''; cover.src = optimizeCloudinaryUrl(store.cover_url) || 'https://via.placeholder.com/600x300/FF7A00/FFFFFF?text=Cover';
  var logo = document.createElement('img'); logo.className = 'store-logo'; logo.loading = 'lazy'; logo.alt = ''; logo.src = optimizeCloudinaryUrl(store.logo_url) || 'https://via.placeholder.com/150/FF7A00/FFFFFF?text=Store';
  var info = document.createElement('div'); info.className = 'store-info';
  var nameRow = document.createElement('div'); nameRow.className = 'store-name';
  if (store.is_verified) { var v = document.createElement('span'); v.className = 'verified-icon'; v.innerHTML = VERIFIED_BADGE_SVG; nameRow.appendChild(v); }
  var nameText = document.createElement('span'); nameText.textContent = store.name || ''; nameRow.appendChild(nameText);
  var catRow = document.createElement('div'); catRow.className = 'store-category'; catRow.textContent = store.category || 'عام';
  var bottomRow = document.createElement('div'); bottomRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:10px;';
  var followBtn = document.createElement('button'); followBtn.type = 'button'; followBtn.className = 'bzr-follow-btn'; followBtn.dataset.storeId = storeId;
  setCardFollowState(followBtn, followed);
  followBtn.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); haptic('light'); toggleFollowFromCard(store, followBtn); });
  var shareBtn = document.createElement('button'); shareBtn.type = 'button'; shareBtn.className = 'bzr-card-share'; shareBtn.style.cssText = 'width:34px;height:34px;border-radius:50%;background:var(--c-primary-soft,#FFF1E0);color:#FF7A00;border:1.5px solid #FFE0BD;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0;flex-shrink:0;';
  shareBtn.appendChild(bzrSvgIcon('mi-share', 'mi mi-sm'));
  shareBtn.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); haptic('light'); shareStore(store); });
  bottomRow.appendChild(followBtn); bottomRow.appendChild(shareBtn);
  info.appendChild(nameRow); info.appendChild(catRow); info.appendChild(bottomRow);
  card.appendChild(cover); card.appendChild(logo); card.appendChild(info);
  card.addEventListener('click', function () { haptic('light'); openStoreModal(store); });
  return card;
}
function setCardFollowState(btn, following) {
  if (!btn) return; btn.classList.toggle('following', following);
  while (btn.firstChild) btn.removeChild(btn.firstChild);
  btn.appendChild(bzrSvgIcon(following ? 'mi-check' : 'mi-plus', 'mi mi-xs'));
  var sp = document.createElement('span'); sp.textContent = following ? 'متابَع' : 'متابعة'; btn.appendChild(sp);
  btn.style.cssText = 'background:#FF7A00;color:#fff;border:1.5px solid #FF7A00;border-radius:9999px;padding:0.35rem 0.75rem;font-size:0.72rem;font-weight:800;cursor:pointer;display:inline-flex;align-items:center;gap:5px;white-space:nowrap;flex-shrink:0;font-family:inherit;';
  if (following) { btn.style.background = 'transparent'; btn.style.color = '#FF7A00'; btn.style.borderColor = '#FF7A00'; }
}
async function toggleFollowFromCard(store, btn) {
  var storeId = String(getStoreId(store)); if (btn.disabled) return;
  var guardCheck = FollowGuard.canFollow(storeId);
  if (!guardCheck.allowed) { haptic('heavy'); showToast(guardCheck.message); return; }
  btn.disabled = true; haptic('light');
  try {
    var result = await performFollowToggle(store); FollowGuard.recordAction(storeId);
    var wasFollowing = (result.action === 'unfollowed');
    if (wasFollowing) _followedFromServer.delete(storeId); else _followedFromServer.add(storeId);
    var list = getFollowedStores();
    if (wasFollowing) { var i = list.indexOf(storeId); if (i > -1) list.splice(i, 1); store.followers = Math.max(0, (parseInt(store.followers) || 0) - 1); }
    else { if (list.indexOf(storeId) === -1) list.push(storeId); store.followers = (parseInt(store.followers) || 0) + 1; }
    saveFollowedStores(list); updateCardFollowButtons(storeId); renderFollowedStores();
    if (currentStoreId === storeId) { isFollowing = !wasFollowing; currentFollowersCount = store.followers; updateFollowersDisplay(); updateFollowButtonUI(); }
    showToast(wasFollowing ? 'تم إلغاء المتابعة' : 'تمت المتابعة بنجاح!'); haptic('medium');
  } catch(err) { showToast('حدث خطأ، حاول مرة أخرى'); } finally { btn.disabled = false; }
}
function updateCardFollowButtons(storeId) {
  var following = isStoreFollowed(storeId);
  document.querySelectorAll('.store-card .bzr-follow-btn').forEach(function(btn){ if (String(btn.dataset.storeId) === String(storeId)) setCardFollowState(btn, following); });
}
function renderFollowedStores() {
  var section = document.getElementById('followedStoresSection'); var container = document.getElementById('followedStoresContainer'); var badge = document.getElementById('followedCountBadge');
  var ids = getFollowedStores();
  if (!ids.length) { if (section) section.classList.add('hidden'); if (container) container.innerHTML = ''; if (badge) badge.textContent = ''; return; }
  var followed = ids.map(function(id){ return stores.find(function(s){ return getStoreId(s) === id; }); }).filter(Boolean);
  if (!followed.length) { if (section) section.classList.add('hidden'); if (container) container.innerHTML = ''; return; }
  if (section) section.classList.remove('hidden'); if (badge) badge.textContent = followed.length + ' متجر'; if (container) container.innerHTML = '';
  var frag = document.createDocumentFragment();
  followed.forEach(function(store){
    var item = document.createElement('div'); item.className = 'followed-store-item';
    var avatar = document.createElement('div'); avatar.className = 'followed-store-avatar';
    var img = document.createElement('img'); img.loading = 'lazy'; img.alt = ''; img.draggable = false; img.src = optimizeCloudinaryUrl(store.logo_url) || 'https://via.placeholder.com/150/FF7A00/FFFFFF?text=Store';
    avatar.appendChild(img);
    var nm = document.createElement('div'); nm.className = 'followed-store-name'; nm.textContent = store.name || '';
    item.appendChild(avatar); item.appendChild(nm);
    item.addEventListener('click', function(){ haptic('light'); openStoreModal(store); });
    frag.appendChild(item);
  });
  if (container) container.appendChild(frag);
}
function filterStoresByCategory(cat) {
  currentCategory = cat; var filtered = stores.filter(function(s){ return s.category === cat; });
  var c = document.getElementById('storesScrollContainer'); c.innerHTML = '';
  if (!filtered.length) c.innerHTML = '<div style="text-align:center;width:100%;padding:2.5rem 0;color:var(--c-text-soft);">لا توجد متاجر في هذه الفئة</div>';
  else { var frag = document.createDocumentFragment(); filtered.forEach(function(s){ frag.appendChild(createStoreCard(s)); }); c.appendChild(frag); }
  lastStoresInteraction = Date.now(); startAutoScroll();
}

/* ═══ CATEGORIES ═══ */
function displayCategories() {
  var c = document.getElementById('categoriesContainer'); c.innerHTML = '';
  var frag = document.createDocumentFragment();
  var allBtn = document.createElement('button'); allBtn.className = 'chip active'; allBtn.textContent = 'الكل';
  allBtn.addEventListener('click', function(){ haptic('light'); currentCategory = null; displayStores(); highlightCategory(allBtn); startAutoScroll(); applyProductsFilter(null); });
  frag.appendChild(allBtn);
  categories.forEach(function(cat){
    var btn = document.createElement('button'); btn.className = 'chip'; btn.textContent = cat;
    btn.addEventListener('click', function(){ haptic('light'); filterStoresByCategory(cat); highlightCategory(btn); applyProductsFilter(cat); });
    frag.appendChild(btn);
  });
  c.appendChild(frag); startCategoriesAutoScroll();
}
function highlightCategory(active) { document.getElementById('categoriesContainer').querySelectorAll('button').forEach(function(b){ b.classList.remove('active'); }); active.classList.add('active'); }

/* ═══ STORE CATEGORIES TABS ═══ */
function renderStoreCategoryTabs(store) {
  var container = document.getElementById('storeCategoriesTabs'); if (!container) return; container.innerHTML = '';
  var mainCat = (store.category && String(store.category).trim()) ? String(store.category).trim() : '';
  var additional = Array.isArray(store.categories) ? store.categories.map(function(c){ return String(c || '').trim(); }).filter(function(c){ return c && c !== mainCat; }) : [];
  var subscribed = typeof window.bzrIsStoreSubscriptionActive === 'function' && window.bzrIsStoreSubscriptionActive(store);
  if (!mainCat && !additional.length) { container.style.display = 'none'; return; }
  container.style.display = 'flex';
  if (mainCat) {
    var tab = document.createElement('button'); tab.type = 'button'; tab.className = 'store-cat-tab main-tab active'; tab.dataset.cat = mainCat;
    tab.appendChild(bzrSvgIcon('mi-tag', 'mi mi-xs')); var sp = document.createElement('span'); sp.textContent = mainCat; tab.appendChild(sp);
    tab.addEventListener('click', function(){ selectStoreCategoryTab(tab, mainCat); }); container.appendChild(tab);
  }
  additional.forEach(function(cat){
    var tab = document.createElement('button'); tab.type = 'button'; tab.className = 'store-cat-tab' + (subscribed ? '' : ' locked'); tab.dataset.cat = cat;
    tab.appendChild(bzrSvgIcon(subscribed ? 'mi-tag' : 'mi-lock', 'mi mi-xs')); var sp = document.createElement('span'); sp.textContent = cat; tab.appendChild(sp);
    tab.addEventListener('click', function(){ if (!subscribed) { haptic('medium'); showToast('🔒 هذه الفئة متاحة في النسخة المدفوعة فقط'); return; } selectStoreCategoryTab(tab, cat); });
    container.appendChild(tab);
  });
}
function selectStoreCategoryTab(tab, category) {
  var container = document.getElementById('storeCategoriesTabs');
  if (container) container.querySelectorAll('.store-cat-tab').forEach(function(t){ t.classList.remove('active'); });
  tab.classList.add('active'); haptic('light');
  currentStoreCategoryForProducts = category || null;
  if (currentStore) loadStoreProducts(currentStore.id, currentStoreCategoryForProducts);
}
function refreshGlobalProductVisibility() {
  var source = Array.isArray(allProductsLocal) ? allProductsLocal : [];
  var visible = source.filter(function(product){ return window.bzrCanDisplayProduct(product, stores, currentStore); });
  var grid = document.getElementById('allProductsGrid');
  if (grid) {
    grid.innerHTML = '';
    if (visible.length) renderProductsBatch(visible, 'replace');
  }
  var empty = document.getElementById('allProductsEmpty');
  if (empty && source.length) empty.classList.toggle('hidden', visible.length > 0);
  if (typeof currentModalProduct !== 'undefined' && currentModalProduct && !window.bzrCanDisplayProduct(currentModalProduct, stores, currentStore)) closeProductModalInternal();
}
function scheduleStoreExpiryRefresh() {
  if (storeExpiryTimeout) clearTimeout(storeExpiryTimeout);
  storeExpiryTimeout = null;
  var now = Date.now();
  var candidates = (Array.isArray(stores) ? stores : []).concat(currentStore ? [currentStore] : []);
  var nextExpiry = candidates.reduce(function(next, store){
    if (!store || store.is_subscribed !== true) return next;
    var expiry = window.bzrSubscriptionEndMillis(store.subscriptionEndsAt);
    return expiry > now && (!next || expiry < next) ? expiry : next;
  }, 0);
  if (!nextExpiry) return;
  storeExpiryTimeout = setTimeout(function(){
    if (currentStore) applyCurrentStoreSnapshot(currentStore, true);
    refreshGlobalProductVisibility();
    scheduleStoreExpiryRefresh();
  }, Math.min(Math.max(25, nextExpiry - now + 25), 2147483647));
}
function updateStoreModalDetails(store) {
  var cover = document.getElementById('storeCoverImage');
  var logo = document.getElementById('storeLogo');
  if (cover) cover.src = optimizeCloudinaryUrl(store.cover_url) || 'https://via.placeholder.com/1200x600/FF7A00/FFFFFF?text=Cover';
  if (logo) logo.src = optimizeCloudinaryUrl(store.logo_url) || 'https://via.placeholder.com/150/FF7A00/FFFFFF?text=Store';
  var description = document.getElementById('storeDescription');
  if (description) description.textContent = store.description || 'متجر مميز';
  var name = document.getElementById('storeName');
  if (name) {
    name.innerHTML = '';
    if (store.is_verified) {
      var badge = document.createElement('span'); badge.className = 'verified-icon'; badge.style.cssText = 'display:inline-flex;width:20px;height:20px;flex-shrink:0;'; badge.innerHTML = VERIFIED_BADGE_SVG; name.appendChild(badge);
    }
    var nameText = document.createElement('span'); nameText.textContent = store.name || ''; name.appendChild(nameText);
  }
  var category = document.getElementById('storeCategory');
  if (category) { category.innerHTML = ''; category.appendChild(bzrSvgIcon('mi-tag', 'mi mi-xs')); var text = document.createElement('span'); text.textContent = (store.category && String(store.category).trim()) ? store.category : 'عام'; category.appendChild(text); }
  var phone = store.phone_number || '', whatsapp = store.whatsapp_number || '';
  var call = document.getElementById('storeCallButton'), wa = document.getElementById('storeWhatsAppButton');
  if (call) { if (phone) { call.href = 'tel:' + phone; call.style.display = ''; } else call.style.display = 'none'; }
  if (wa) { if (whatsapp) { wa.href = 'https://wa.me/' + whatsapp.replace(/[^0-9]/g, ''); wa.style.display = ''; } else wa.style.display = 'none'; }
  renderStoreLocationInModal(store);
  currentFollowersCount = parseInt(store.followers) || 0; updateFollowersDisplay();
}
function updateVisibleStoreCards(store) {
  if (!store) return;
  document.querySelectorAll('.store-card[data-store-id]').forEach(function(card){
    if (String(card.dataset.storeId) === String(store.id)) card.replaceWith(createStoreCard(store));
  });
  var followed = document.getElementById('followedStoresContainer');
  var oldScrollLeft = followed ? followed.scrollLeft : 0;
  renderFollowedStores();
  if (followed) followed.scrollLeft = oldScrollLeft;
}
function applyCurrentStoreSnapshot(fresh, forceEntitlementRefresh) {
  if (!fresh || !currentStoreId || String(fresh.id) !== String(currentStoreId)) return;
  var previous = currentStore || {};
  var oldCategoryState = JSON.stringify([previous.category || '', previous.categories || []]);
  var oldSubscriptionState = [previous.is_subscribed, previous.subscriptionStatus, window.bzrSubscriptionEndMillis(previous.subscriptionEndsAt)];
  currentStore = Object.assign({}, fresh);
  var index = stores.findIndex(function(store){ return String(store.id) === String(currentStoreId); });
  if (index >= 0) stores[index] = Object.assign({}, stores[index], currentStore); else stores.push(currentStore);
  if (typeof dexieBulkUpsertStores === 'function') dexieBulkUpsertStores([currentStore]).catch(function(){});
  updateStoreModalDetails(currentStore);

  var main = String(currentStore.category || '').trim();
  var extras = Array.isArray(currentStore.categories) ? currentStore.categories.map(function(value){ return String(value || '').trim().toLowerCase(); }) : [];
  var selected = String(currentStoreCategoryForProducts || '').trim();
  var isMain = !selected || (main && selected.toLowerCase() === main.toLowerCase());
  var selectedExists = isMain || extras.indexOf(selected.toLowerCase()) > -1;
  var canAccessSelected = !selected || window.bzrCanShowStoreCategory(currentStore, selected);
  var categoryChanged = oldCategoryState !== JSON.stringify([currentStore.category || '', currentStore.categories || []]);
  var newSubscriptionState = [currentStore.is_subscribed, currentStore.subscriptionStatus, window.bzrSubscriptionEndMillis(currentStore.subscriptionEndsAt)];
  var subscriptionChanged = !!forceEntitlementRefresh || JSON.stringify(oldSubscriptionState) !== JSON.stringify(newSubscriptionState);
  var reloadProducts = categoryChanged || subscriptionChanged;
  if (!selectedExists || !canAccessSelected) {
    currentStoreCategoryForProducts = main || null;
    reloadProducts = true;
  }
  if (categoryChanged || subscriptionChanged || reloadProducts) {
    renderStoreCategoryTabs(currentStore);
    var tabs = document.getElementById('storeCategoriesTabs');
    if (tabs) tabs.querySelectorAll('.store-cat-tab').forEach(function(tab){ tab.classList.toggle('active', String(tab.dataset.cat || '').toLowerCase() === String(currentStoreCategoryForProducts || '').toLowerCase()); });
  }
  if (reloadProducts) loadStoreProducts(currentStore.id, currentStoreCategoryForProducts);

  updateVisibleStoreCards(currentStore);
  if (categoryChanged || subscriptionChanged || String(previous.name || '') !== String(currentStore.name || '')) refreshGlobalProductVisibility();
  scheduleStoreExpiryRefresh();
}
function setupStoreDataListener(storeId) {
  if (!storeId) return;
  if (storeDetailUnsubscribe) { try { storeDetailUnsubscribe(); } catch(e){} storeDetailUnsubscribe = null; }
  var id = String(storeId);
  storeDetailUnsubscribe = db.collection('stores').doc(id).onSnapshot(function(doc){
    if (!doc.exists || String(currentStoreId) !== id) return;
    applyCurrentStoreSnapshot(Object.assign({ id: doc.id }, doc.data()));
  }, function(error){ console.warn('Store detail listener:', error); storeDetailUnsubscribe = null; });
}
window.__bzrStoreListUpdated = function(refreshProducts){ if (refreshProducts !== false) refreshGlobalProductVisibility(); scheduleStoreExpiryRefresh(); };
window.__bzrStoreCardsUpdated = function(updatedStores){ (Array.isArray(updatedStores) ? updatedStores : []).forEach(updateVisibleStoreCards); };
function renderStoreLocationInModal(store) {
  var row = document.getElementById('storeLocationRow'); var value = document.getElementById('storeLocationValue'); if (!row || !value) return;
  var loc = (store && store.location && String(store.location).trim()) || '';
  if (loc) { value.textContent = loc; row.classList.add('visible'); } else { row.classList.remove('visible'); value.textContent = ''; }
}

/* ═══ STORE MODAL ═══ */
function openStoreModal(store) {
  currentStore = store; currentStoreId = String(getStoreId(store));
  currentFollowersCount = parseInt(store.followers) || 0; isFollowing = isStoreFollowed(currentStoreId);
  currentStoreCategoryForProducts = (store.category && String(store.category).trim()) ? String(store.category).trim() : null;
  document.getElementById('storeCoverImage').src = optimizeCloudinaryUrl(store.cover_url) || 'https://via.placeholder.com/1200x600/FF7A00/FFFFFF?text=Cover';
  document.getElementById('storeLogo').src = optimizeCloudinaryUrl(store.logo_url) || 'https://via.placeholder.com/150/FF7A00/FFFFFF?text=Store';
  document.getElementById('storeDescription').textContent = store.description || 'متجر مميز';
  var catEl = document.getElementById('storeCategory');
  if (catEl) { catEl.innerHTML = ''; catEl.appendChild(bzrSvgIcon('mi-tag', 'mi mi-xs')); var sp = document.createElement('span'); sp.textContent = (store.category && String(store.category).trim()) ? store.category : 'عام'; catEl.appendChild(sp); }
  renderStoreLocationInModal(store); updateFollowersDisplay(); updateFollowButtonUI();
  var storeNameEl = document.getElementById('storeName');
  if (storeNameEl) {
    if (store.is_verified) {
      storeNameEl.innerHTML = '';
      var badge = document.createElement('span'); badge.className = 'verified-icon'; badge.style.cssText = 'display:inline-flex;width:20px;height:20px;flex-shrink:0;'; badge.innerHTML = VERIFIED_BADGE_SVG;
      var nameTxt = document.createElement('span'); nameTxt.textContent = store.name || ''; storeNameEl.appendChild(badge); storeNameEl.appendChild(nameTxt);
    } else { storeNameEl.textContent = store.name || ''; }
  }
  var phone = store.phone_number || '', wa = store.whatsapp_number || '';
  var callBtn = document.getElementById('storeCallButton'); var waBtn = document.getElementById('storeWhatsAppButton');
  if (callBtn) { if (phone) { callBtn.href = 'tel:' + phone; callBtn.style.display = ''; } else callBtn.style.display = 'none'; }
  if (waBtn) { if (wa) { waBtn.href = 'https://wa.me/' + wa.replace(/[^0-9]/g, ''); waBtn.style.display = ''; } else waBtn.style.display = 'none'; }
  renderStoreCategoryTabs(store);
  loadStoreProducts(store.id, currentStoreCategoryForProducts);
  document.getElementById('storeModal').classList.remove('hidden'); updateBodyScroll();
  var mc = document.getElementById('storeModal').querySelector('.modal-content'); if (mc) mc.scrollTop = 0; bzrPushModal();
  setupStoreDataListener(currentStoreId);
  var storeIdSnapshot = currentStoreId;
  checkFollowStatusFromServer(storeIdSnapshot).then(function(serverFollowing){
    if (currentStoreId !== storeIdSnapshot) return;
    if (serverFollowing !== isFollowing) {
      isFollowing = serverFollowing;
      if (serverFollowing) _followedFromServer.add(storeIdSnapshot); else _followedFromServer.delete(storeIdSnapshot);
      var list = getFollowedStores();
      if (serverFollowing && list.indexOf(storeIdSnapshot) === -1) { list.push(storeIdSnapshot); saveFollowedStores(list); }
      else if (!serverFollowing) { var i = list.indexOf(storeIdSnapshot); if (i > -1) { list.splice(i, 1); saveFollowedStores(list); } }
      updateFollowButtonUI(); updateCardFollowButtons(storeIdSnapshot); renderFollowedStores();
    }
  }).catch(function(){});
}
function closeStoreModalInternal() { if (storeDetailUnsubscribe) { try { storeDetailUnsubscribe(); } catch(e){} storeDetailUnsubscribe = null; } if (storeExpiryTimeout) { clearTimeout(storeExpiryTimeout); storeExpiryTimeout = null; } document.getElementById('storeModal').classList.add('hidden'); updateBodyScroll(); currentStore = null; currentStoreId = null; currentStoreCategoryForProducts = null; scheduleStoreExpiryRefresh(); }
function closeStoreModal() { closeStoreModalInternal(); bzrCloseModalUI(); }
document.getElementById('closeStoreModal')?.addEventListener('click', closeStoreModal);
function updateFollowersDisplay() { var el = document.getElementById('storeFollowers'); if (el) el.textContent = currentFollowersCount.toLocaleString(); }
function updateFollowButtonUI() { var btn = document.getElementById('storeFollowButton'); var txt = document.getElementById('storeFollowText'); if (!btn || !txt) return; if (isFollowing) { btn.classList.add('following'); txt.textContent = 'متابَع'; } else { btn.classList.remove('following'); txt.textContent = 'متابعة'; } }
document.getElementById('storeFollowButton')?.addEventListener('click', async function () {
  if (!currentStoreId || isUpdatingFollow || !currentStore) return;
  var guardCheck = FollowGuard.canFollow(currentStoreId);
  if (!guardCheck.allowed) { haptic('heavy'); showToast(guardCheck.message); return; }
  isUpdatingFollow = true; var btn = document.getElementById('storeFollowButton'); btn.disabled = true; var wasFollowing = isFollowing;
  var followTxt = document.getElementById('storeFollowText'); if (followTxt) followTxt.textContent = 'جاري...'; haptic('light');
  try {
    var result = await performFollowToggle(currentStore); FollowGuard.recordAction(currentStoreId);
    var nowFollowing = (result.action === 'followed'); isFollowing = nowFollowing;
    if (nowFollowing) _followedFromServer.add(currentStoreId); else _followedFromServer.delete(currentStoreId);
    var list = getFollowedStores();
    if (!nowFollowing) { var i = list.indexOf(currentStoreId); if (i > -1) list.splice(i, 1); currentFollowersCount = Math.max(0, currentFollowersCount - 1); }
    else { if (list.indexOf(currentStoreId) === -1) list.push(currentStoreId); currentFollowersCount = currentFollowersCount + 1; }
    saveFollowedStores(list); updateFollowersDisplay(); updateFollowButtonUI(); updateCardFollowButtons(currentStoreId); renderFollowedStores();
    showToast(nowFollowing ? 'تمت المتابعة بنجاح!' : 'تم إلغاء المتابعة'); if (currentStore) currentStore.followers = currentFollowersCount;
  } catch(err) { showToast('حدث خطأ'); isFollowing = wasFollowing; updateFollowButtonUI(); updateFollowersDisplay(); }
  finally { isUpdatingFollow = false; btn.disabled = false; }
});

/* ═══ STORE PRODUCTS (By Store ID) ═══ */
function filterStoreProductsByCategory(products, category) {
  if (!Array.isArray(products)) return [];
  var requested = String(category || '').trim().toLowerCase();
  var mainCat = String((currentStore && currentStore.category) || '').trim().toLowerCase();
  return products.filter(function(product){
    var productCategory = String(product.category || '').trim();
    if (!window.bzrCanShowStoreCategory(currentStore, productCategory)) return false;
    if (!requested) return true;
    if (requested === mainCat) return !productCategory || productCategory.toLowerCase() === mainCat;
    return productCategory.toLowerCase() === requested;
  });
}

async function loadStoreProducts(storeId, category) {
  var grid = document.getElementById('storeProductsGrid');
  var loadMoreBtn = document.getElementById('loadMoreStoreProductsBtn');
  if (loadMoreBtn) {
    loadMoreBtn.classList.add('hidden'); loadMoreBtn.hidden = true; loadMoreBtn.disabled = false; loadMoreBtn.innerHTML = '';
    var lbl = document.createElement('span'); lbl.textContent = 'عرض المزيد'; loadMoreBtn.appendChild(lbl); loadMoreBtn.appendChild(bzrSvgIcon('mi-chevron-down', 'mi mi-xs'));
  }
  if (!grid) return;
  grid.innerHTML = '';
  var spin = bzrSvgIcon('mi-refresh', 'mi mi-spin'); spin.style.cssText = 'color:#FF7A00;width:32px;height:32px;';
  var spinWrap = document.createElement('div'); spinWrap.style.cssText = 'grid-column:1/-1;text-align:center;padding:2rem 0;'; spinWrap.appendChild(spin); grid.appendChild(spinWrap);

  currentStoreNameForProducts = storeId;
  currentStoreCategoryForProducts = category || null;
  storeProductsLastDoc = null; storeProductsHasMore = false;

  if (category && !window.bzrCanShowStoreCategory(currentStore, category)) {
    grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:1.5rem 0;color:var(--c-text-soft);">الفئة الإضافية مقفلة حتى تجديد الاشتراك</div>';
    if (loadMoreBtn) { loadMoreBtn.classList.add('hidden'); loadMoreBtn.hidden = true; }
    cacheManager.remove('store_products_page1_' + storeId + '_' + category);
    return;
  }

  var cacheKey = 'store_products_page1_' + storeId + '_' + (category || 'main');
  var cached = cacheManager.get(cacheKey);
  if (cached && Array.isArray(cached.items)) {
    var filtered = filterStoreProductsByCategory(cached.items, category);
    if (!filtered.length) { grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:1.5rem 0;color:var(--c-text-soft);">لا توجد منتجات في هذه الفئة</div>'; return; }
    renderStoreProducts(filtered);
    if (cached.hasMore === true) { storeProductsHasMore = true; loadMoreBtn.classList.remove('hidden'); loadMoreBtn.hidden = false; }
    return;
  }

  if (!RateLimiter.canRequest('store_products')) return;
  try {
    var q = db.collection('products').where('store_id', '==', String(storeId)).limit(CONFIG.STORE_PRODUCTS_PER_PAGE);
    try { q = q.orderBy('created_at', 'desc'); } catch(e){}
    var snap;
    try { snap = await q.get(); } catch(innerErr) { snap = await db.collection('products').where('store_id', '==', String(storeId)).limit(CONFIG.STORE_PRODUCTS_PER_PAGE).get(); }

    var rawList = snap.docs.map(function(d){ return { id: d.id, ...d.data() }; });

    // ✅ Live store name override
    var displayName = bzrResolveStoreName({ store_id: storeId, store_name: currentStore ? currentStore.name : null });
    if (displayName) { rawList.forEach(function(p){ p.store_name = displayName; }); }

    if (snap.docs.length > 0) storeProductsLastDoc = snap.docs[snap.docs.length - 1];
    storeProductsHasMore = (snap.docs.length === CONFIG.STORE_PRODUCTS_PER_PAGE);
    var filteredList = filterStoreProductsByCategory(rawList, category);

    if (!filteredList.length) { grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:1.5rem 0;color:var(--c-text-soft);">لا توجد منتجات في هذه الفئة</div>'; }
    else {
      renderStoreProducts(filteredList);
      if (storeProductsHasMore && loadMoreBtn) { loadMoreBtn.classList.remove('hidden'); loadMoreBtn.hidden = false; }
    }
    cacheManager.set(cacheKey, { items: rawList, hasMore: storeProductsHasMore }, CONFIG.CACHE_TTL_PRODUCTS);
  } catch(err) { grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:1.5rem 0;color:var(--c-text-soft);">تعذر التحميل</div>'; }
}

document.getElementById('loadMoreStoreProductsBtn')?.addEventListener('click', async function (e) {
  var btn = e.currentTarget;
  if (btn.disabled || btn.classList.contains('hidden') || btn.hidden === true || !storeProductsHasMore || !currentStoreNameForProducts || !storeProductsLastDoc) return;
  if (currentStoreCategoryForProducts && !window.bzrCanShowStoreCategory(currentStore, currentStoreCategoryForProducts)) { loadStoreProducts(currentStore && currentStore.id, currentStore && currentStore.category); return; }
  if (!RateLimiter.canRequest('store_products')) { showToast('⏳ يرجى المحاولة بعد قليل'); return; }
  btn.disabled = true; var origHTML = btn.innerHTML;
  btn.innerHTML = ''; btn.appendChild(bzrSvgIcon('mi-refresh', 'mi mi-xs mi-spin')); var l2 = document.createElement('span'); l2.textContent = 'جاري التحميل...'; btn.appendChild(l2);
  haptic('light');
  try {
    var q = db.collection('products').where('store_id', '==', String(currentStoreNameForProducts)).startAfter(storeProductsLastDoc).limit(CONFIG.STORE_PRODUCTS_PER_PAGE);
    try { q = q.orderBy('created_at', 'desc'); } catch(e){}
    var snap;
    try { snap = await q.get(); } catch(err) { snap = await db.collection('products').where('store_id', '==', String(currentStoreNameForProducts)).startAfter(storeProductsLastDoc).limit(CONFIG.STORE_PRODUCTS_PER_PAGE).get(); }

    var rawList = snap.docs.map(function(d){ return { id: d.id, ...d.data() }; });
    var displayName = bzrResolveStoreName({ store_id: currentStoreNameForProducts, store_name: currentStore ? currentStore.name : null });
    if (displayName) rawList.forEach(function(p){ p.store_name = displayName; });

    if (snap.docs.length > 0) storeProductsLastDoc = snap.docs[snap.docs.length - 1];
    storeProductsHasMore = (snap.docs.length === CONFIG.STORE_PRODUCTS_PER_PAGE);
    var filtered = filterStoreProductsByCategory(rawList, currentStoreCategoryForProducts);
    if (filtered.length) renderStoreProducts(filtered, true);

    var cacheKey = 'store_products_page1_' + currentStoreNameForProducts + '_' + (currentStoreCategoryForProducts || 'main');
    var cached = cacheManager.get(cacheKey);
    var allItems = (cached && Array.isArray(cached.items)) ? cached.items.concat(rawList) : rawList;
    cacheManager.set(cacheKey, { items: allItems, hasMore: storeProductsHasMore }, CONFIG.CACHE_TTL_PRODUCTS);

    if (!storeProductsHasMore) { btn.classList.add('hidden'); btn.hidden = true; btn.disabled = true; showToast('✅ عرضت جميع المنتجات'); }
    else { btn.innerHTML = origHTML; btn.disabled = false; }
  } catch(err){ showToast('❌ تعذر تحميل المزيد'); btn.innerHTML = origHTML; btn.disabled = false; }
});

/* ═══ PRODUCT CARD ═══ */
function buildProductCard(product, showStoreName) {
  var price = parseFloat(product.price) || 0;
  var fav = isProductFav(product.id);
  var _pCurr = bzrResolveProductCurrency(product);

  var pm = {
    id: product.id, name: product.name, img_url: product.img_url,
    price: price,
    original_price: product.original_price ? parseFloat(product.original_price) : null,
    store_id: product.store_id,
    store_name: bzrResolveStoreName(product),   // 🆕 live
    description: product.description || '',
    colors: product.colors || null,
    category: product.category || null,
    currency: bzrNormalizeCurrencySymbol(product.currency) || _pCurr.symbol
  };

  var card = document.createElement('div');
  card.className = 'store-product-card';
  if (product.id) card.setAttribute('data-product-id', String(product.id));

  var favBtn = document.createElement('button');
  favBtn.className = 'store-product-fav' + (fav ? ' active' : '');
  favBtn.appendChild(bzrSvgIcon(fav ? 'mi-heart-filled' : 'mi-heart', 'mi mi-xs'));
  favBtn.addEventListener('click', function (e) {
    e.stopPropagation(); haptic('light');
    var now = toggleProductFav(product.id);
    favBtn.classList.toggle('active', now);
    bzrSetIcon(favBtn, now ? 'mi-heart-filled' : 'mi-heart', 'mi mi-xs');
    showToast(now ? 'أُضيف للمفضلة' : 'أُزيل');
  });

  var imgWrap = document.createElement('div'); imgWrap.className = 'store-product-img-wrap';
  var img = document.createElement('img'); img.loading = 'lazy'; img.alt = product.name || ''; img.src = optimizeCloudinaryUrl(product.img_url) || 'https://via.placeholder.com/300'; imgWrap.appendChild(img);

  var info = document.createElement('div'); info.className = 'store-product-info';
  var nameEl = document.createElement('div'); nameEl.className = 'store-product-name'; nameEl.textContent = product.name || ''; info.appendChild(nameEl);

  var desc = (product.description && String(product.description).trim()) || '';
  if (desc) { var descEl = document.createElement('div'); descEl.className = 'product-card-desc'; descEl.textContent = truncateText(desc, CONFIG.PRODUCT_DESCRIPTION_MAX); info.appendChild(descEl); }

  // ✅ Live store name display
  if (showStoreName && pm.store_name) {
    var storeEl = document.createElement('div');
    storeEl.style.cssText = 'font-size:0.68rem;color:var(--c-text-soft);font-weight:700;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
    storeEl.textContent = pm.store_name;
    info.appendChild(storeEl);
  }

  var priceEl = document.createElement('div'); priceEl.className = 'store-product-price'; priceEl.textContent = bzrSafeFormatPrice(price, _pCurr.symbol); info.appendChild(priceEl);

  var viewBtn = document.createElement('button'); viewBtn.className = 'store-product-btn ripple';
  var vs = document.createElement('span'); vs.textContent = 'عرض'; viewBtn.appendChild(vs); viewBtn.appendChild(document.createTextNode(' ')); viewBtn.appendChild(bzrSvgIcon('mi-chevron-left', 'mi mi-xs'));
  viewBtn.addEventListener('click', function (e) { e.stopPropagation(); haptic('light'); openProductModal(pm); }); info.appendChild(viewBtn);

  card.appendChild(favBtn); card.appendChild(imgWrap); card.appendChild(info);
  card.addEventListener('click', function () { haptic('light'); openProductModal(pm); });
  return card;
}

function renderProductsBatch(products, mode) {
  var grid = document.getElementById('allProductsGrid'); if (!grid || !Array.isArray(products)) return;
  var visibleProducts = products.filter(function(product){ return window.bzrCanDisplayProduct(product, stores, currentStore); });
  var operation = 'append';
  if (mode === false || mode === 'replace') operation = 'replace';
  else if (mode === true || mode === 'prepend') operation = 'prepend';
  else if (mode === 'append') operation = 'append';
  else operation = grid.children.length > 0 ? 'append' : 'replace';
  if (operation === 'replace') grid.innerHTML = '';
  if (!visibleProducts.length) return;
  var existingIds = new Set();
  if (operation !== 'replace') grid.querySelectorAll('[data-product-id]').forEach(function(el){ existingIds.add(el.getAttribute('data-product-id')); });
  var frag = document.createDocumentFragment(); var addedIds = new Set(); var addedCount = 0;
  visibleProducts.forEach(function(product){
    var id = product && product.id ? String(product.id) : null;
    if (id) { if (existingIds.has(id) || addedIds.has(id)) return; addedIds.add(id); }
    frag.appendChild(buildProductCard(product, true)); addedCount++;
  });
  if (addedCount === 0) return;
  if (operation === 'prepend') grid.insertBefore(frag, grid.firstChild); else grid.appendChild(frag);
}
function renderStoreProducts(products, append) {
  var grid = document.getElementById('storeProductsGrid'); if (!grid) return;
  if (!append) grid.innerHTML = '';
  var visible = (Array.isArray(products) ? products : []).filter(function(product){ return window.bzrCanShowStoreCategory(currentStore, product.category); });
  var frag = document.createDocumentFragment(); visible.forEach(function(product){ frag.appendChild(buildProductCard(product, false)); }); grid.appendChild(frag);
}

/* ═══ PRODUCT MODAL ═══ */
var currentModalProduct = null, selectedColorVariant = null;
function openProductModal(product) {
  if (!window.bzrCanDisplayProduct(product, stores, currentStore)) { showToast('هذا المنتج غير متاح قبل تجديد اشتراك المتجر'); return; }
  currentModalProduct = product; selectedColorVariant = null;
  var defaultImg = optimizeCloudinaryUrl(product.img_url) || 'https://via.placeholder.com/600';
  var imgEl = document.getElementById('productModalImage'); imgEl.src = defaultImg; imgEl.style.opacity = '1';
  document.getElementById('productModalName').textContent = product.name;
  // ✅ Live store name
  var displayStoreName = bzrResolveStoreName(product) || 'غير محدد';
  document.getElementById('productModalStore').textContent = displayStoreName;
  var _pCurr = bzrResolveProductCurrency(product);
  document.getElementById('productModalPrice').textContent = bzrSafeFormatPrice(product.price || 0, _pCurr.symbol);
  var origEl = document.getElementById('productModalOriginalPrice');
  if (product.original_price) { origEl.textContent = bzrSafeFormatPrice(product.original_price, _pCurr.symbol); origEl.classList.remove('hidden'); } else { origEl.textContent = ''; origEl.classList.add('hidden'); }
  renderProductDescriptionInModal(product);

  var colorsContainer = document.getElementById('productColorsContainer'); var swatchesContainer = document.getElementById('productColorSwatches'); var selColorName = document.getElementById('selectedColorName'); swatchesContainer.innerHTML = '';
  if (product.colors && Array.isArray(product.colors) && product.colors.length > 0) {
    colorsContainer.classList.remove('hidden'); colorsContainer.style.display = 'flex'; selColorName.textContent = 'الأصلي';
    var frag = document.createDocumentFragment();
    var originalBtn = document.createElement('div'); originalBtn.className = 'color-swatch active'; originalBtn.title = 'الصورة الأصلية'; originalBtn.style.cssText = 'background:linear-gradient(135deg,#FF7A00,#FFA64D);display:flex;align-items:center;justify-content:center;position:relative;';
    var imgIco = bzrSvgIcon('mi-image', 'mi'); imgIco.style.cssText = 'color:#fff;width:16px;height:16px;filter:drop-shadow(0 1px 2px rgba(0,0,0,0.35))'; originalBtn.appendChild(imgIco);
    originalBtn.addEventListener('click', function () {
      if (selectedColorVariant === null) return; haptic('light'); imgEl.style.opacity = '0';
      setTimeout(function(){ selectedColorVariant = null; imgEl.src = defaultImg; imgEl.onload = function(){ imgEl.style.opacity = '1'; }; }, 200);
      document.querySelectorAll('.color-swatch').forEach(function(el){ el.classList.remove('active'); }); originalBtn.classList.add('active'); selColorName.textContent = 'الأصلي'; updateModalActionButtons();
    });
    frag.appendChild(originalBtn);
    product.colors.forEach(function(color){
      var swatch = document.createElement('div');
      var hex = safeHex(color && color.hex) || getFallbackHex(color && color.name);
      var isLight = ['#ffffff','#fff','#f8f9fa','white'].indexOf(String(hex).toLowerCase()) > -1;
      swatch.className = 'color-swatch ' + (isLight ? 'light-color' : ''); swatch.style.backgroundColor = hex; swatch.title = String((color && color.name) || '');
      swatch.addEventListener('click', function () {
        if (selectedColorVariant && selectedColorVariant.name === color.name) return; haptic('light'); imgEl.style.opacity = '0';
        setTimeout(function(){ selectedColorVariant = color; imgEl.src = optimizeCloudinaryUrl(color.image) || defaultImg; imgEl.onload = function(){ imgEl.style.opacity = '1'; }; }, 200);
        document.querySelectorAll('.color-swatch').forEach(function(el){ el.classList.remove('active'); }); swatch.classList.add('active'); selColorName.textContent = color.name; updateModalActionButtons();
      });
      frag.appendChild(swatch);
    });
    swatchesContainer.appendChild(frag);
  } else { colorsContainer.classList.add('hidden'); colorsContainer.style.display = 'none'; }
  document.getElementById('productModal').classList.remove('hidden'); updateBodyScroll(); updateModalActionButtons(); bzrPushModal();
}
function renderProductDescriptionInModal(product) {
  var descBox = document.getElementById('productModalDesc'); var descText = document.getElementById('productModalDescText'); if (!descBox || !descText) return;
  var desc = (product && product.description && String(product.description).trim()) || '';
  if (desc) { descText.textContent = truncateText(desc, CONFIG.PRODUCT_DESCRIPTION_MAX); descBox.classList.add('visible'); }
  else { descText.textContent = ''; descBox.classList.remove('visible'); }
}
function closeProductModalInternal() { document.getElementById('productModal').classList.add('hidden'); updateBodyScroll(); }
function closeProductModal() { closeProductModalInternal(); bzrCloseModalUI(); }
function updateModalActionButtons() {
  var p = Object.assign({}, currentModalProduct);
  if (selectedColorVariant) { p.selectedColor = selectedColorVariant.name; p.img_url = selectedColorVariant.image || currentModalProduct.img_url; }
  var _c = bzrResolveProductCurrency(p); p.currency = bzrNormalizeCurrencySymbol(p.currency) || _c.symbol;
  document.getElementById('addToCartFromModal').dataset.product = JSON.stringify(p);
  document.getElementById('buyNowFromModal').dataset.product = JSON.stringify(p);
}
document.getElementById('closeProductModal')?.addEventListener('click', closeProductModal);
document.getElementById('productModal')?.addEventListener('click', function (e) { if (e.target === document.getElementById('productModal')) closeProductModal(); });
document.getElementById('addToCartFromModal')?.addEventListener('click', function (e) {
  var btn = e.currentTarget; var p = JSON.parse(btn.dataset.product); addToCart(p); haptic('medium');
  var origBg = btn.style.background; btn.style.background = 'linear-gradient(135deg,#10B981,#059669)'; btn.innerHTML = ''; btn.appendChild(bzrSvgIcon('mi-check', 'mi mi-xs')); btn.appendChild(document.createTextNode(' تمت الإضافة'));
  setTimeout(function(){ btn.style.background = origBg; btn.innerHTML = ''; btn.appendChild(bzrSvgIcon('mi-shopping-bag', 'mi mi-xs')); btn.appendChild(document.createTextNode(' أضف إلى السلة')); }, 1500);
});
document.getElementById('buyNowFromModal')?.addEventListener('click', function (e) {
  var p = JSON.parse(e.currentTarget.dataset.product);
  var store = null;
  if (p.store_id && Array.isArray(stores)) store = stores.find(function(s){ return String(s.id) === String(p.store_id); });
  if (!store && p.store_name && Array.isArray(stores)) store = stores.find(function(s){ return s.name === p.store_name; });
  var wa = store && store.whatsapp_number ? store.whatsapp_number : '';
  if (!wa) { showToast('رقم الواتساب غير متوفر'); return; } haptic('medium');
  var _pCurr = bzrResolveProductCurrency(p); var priceStr = bzrSafeFormatPrice(p.price || 0, _pCurr.symbol);
  var liveStoreName = bzrResolveStoreName(p);
  var msg = 'مرحباً، أريد شراء:\n\n' + p.name + '\n' + (p.selectedColor ? 'اللون: ' + p.selectedColor + '\n' : '') + 'السعر: ' + priceStr + '\n' + (liveStoreName ? 'من متجر: ' + liveStoreName : '');
  window.open('https://wa.me/' + wa.replace(/[^0-9]/g, '') + '?text=' + encodeURIComponent(msg), '_blank', 'noopener,noreferrer');
});

/* ═══ CART ═══ */
function addToCart(product) {
  var store = null;
  if (product.store_id && Array.isArray(stores)) store = stores.find(function(s){ return String(s.id) === String(product.store_id); });
  if (!store && product.store_name && Array.isArray(stores)) store = stores.find(function(s){ return s.name === product.store_name; });
  var cartItemId = product.selectedColor ? product.id + '_' + product.selectedColor : product.id;
  var _pCurr = bzrResolveProductCurrency(product); var finalSymbol = bzrNormalizeCurrencySymbol(product.currency) || _pCurr.symbol;
  var item = Object.assign({}, product, { cartItemId: cartItemId, currency: finalSymbol, quantity: 1, store_whatsapp: (store && store.whatsapp_number) || '' });
  var existing = cart.find(function(i){ return (i.cartItemId || i.id) === cartItemId; });
  if (existing) existing.quantity += 1; else cart.push(item);
  updateCartUI(); try { localStorage.setItem(KEYS.CART, JSON.stringify(cart)); } catch(e){}
  animateCartBounce(); showToast('تمت الإضافة إلى السلة');
}
function animateCartBounce() { var btn = document.getElementById('cartButton'); if (!btn) return; btn.classList.add('bounce'); setTimeout(function(){ btn.classList.remove('bounce'); }, 650); }
function updateCartUI() {
  var totalItems = cart.reduce(function(s,i){ return s + i.quantity; }, 0); var cc = document.getElementById('cartCount');
  if (cc) { if (totalItems > 0) { cc.textContent = totalItems > 99 ? '99+' : totalItems; cc.style.display = 'flex'; } else cc.style.display = 'none'; }
  var items = document.getElementById('cartItems'); items.innerHTML = '';
  if (cart.length === 0) {
    var empty = document.createElement('div'); empty.style.cssText = 'text-align:center;color:var(--c-text-soft);padding:2.5rem 0;';
    var bag = bzrSvgIcon('mi-shopping-bag', 'mi'); bag.style.cssText = 'width:48px;height:48px;color:#CBD5E1;display:inline-block;margin-bottom:1rem'; empty.appendChild(bag);
    var p = document.createElement('p'); p.style.fontWeight = '700'; p.textContent = 'السلة فارغة'; empty.appendChild(p); items.appendChild(empty);
  } else {
    var frag = document.createDocumentFragment();
    cart.forEach(function(item){
      var normalizedSymbol = bzrNormalizeCurrencySymbol(item.currency) || _BZR_FALLBACK_CURRENCY.symbol;
      var itemCurr = (window.bzrGetCurrencyBySymbol ? (window.bzrGetCurrencyBySymbol(normalizedSymbol) || { symbol: normalizedSymbol }) : { symbol: normalizedSymbol });
      var itemSym = itemCurr.symbol;
      var lineTotal = (parseFloat(item.price) || 0) * (item.quantity || 1);
      var lineTotalStr = bzrSafeFormatPrice(lineTotal, itemSym);
      var liveName = bzrResolveStoreName(item);  // 🆕 live store name
      var div = document.createElement('div'); div.style.cssText = 'display:flex;align-items:center;gap:12px;padding:12px;border-bottom:1px solid var(--c-border);'; var itemId = item.cartItemId || item.id;
      var colorBadge = item.selectedColor ? '<span style="font-size:0.7rem;color:var(--c-text-soft);font-weight:700;background:var(--c-surface-2);padding:2px 8px;border-radius:6px;display:inline-block;margin-top:4px;">اللون: ' + sanitizeHTML(item.selectedColor) + '</span>' : '';
      var storeLine = liveName ? '<span style="font-size:0.72rem;color:#FF7A00;font-weight:800;display:block;">' + sanitizeHTML(liveName) + '</span>' : '';
      div.innerHTML = '<img src="' + sanitizeHTML(optimizeCloudinaryUrl(item.img_url) || 'https://via.placeholder.com/80') + '" class="cart-item-image" alt="" loading="lazy"><div style="flex:1;min-width:0;"><h5 style="font-weight:800;font-size:0.85rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--c-text);margin:0;">' + sanitizeHTML(item.name) + '</h5>' + storeLine + colorBadge + '<div style="display:flex;align-items:center;gap:8px;margin-top:6px;"><button class="decrease-btn" data-id="' + itemId + '" style="width:26px;height:26px;border-radius:50%;background:var(--c-surface-2);border:none;font-weight:800;cursor:pointer;color:var(--c-text);">−</button><span style="font-weight:800;color:var(--c-text);min-width:20px;text-align:center;">' + item.quantity + '</span><button class="increase-btn" data-id="' + itemId + '" style="width:26px;height:26px;border-radius:50%;background:var(--c-surface-2);border:none;font-weight:800;cursor:pointer;color:var(--c-text);">+</button></div></div><div style="text-align:left;flex-shrink:0;"><div style="font-weight:900;color:#FF7A00;white-space:nowrap;">' + sanitizeHTML(lineTotalStr) + '</div><button class="remove-btn" data-id="' + itemId + '" style="color:#EF4444;margin-top:4px;background:none;border:none;cursor:pointer;padding:0;display:inline-flex;"></button></div>';
      var rmBtn = div.querySelector('.remove-btn'); if (rmBtn) rmBtn.appendChild(bzrSvgIcon('mi-trash', 'mi mi-xs')); frag.appendChild(div);
    });
    items.appendChild(frag);
    items.querySelectorAll('.decrease-btn').forEach(function(b){ b.onclick = function(){ haptic('light'); changeQuantity(b.dataset.id, -1); }; });
    items.querySelectorAll('.increase-btn').forEach(function(b){ b.onclick = function(){ haptic('light'); changeQuantity(b.dataset.id, 1); }; });
    items.querySelectorAll('.remove-btn').forEach(function(b){ b.onclick = function(){ haptic('light'); removeFromCart(b.dataset.id); }; });
  }
  if (typeof window.bzrRenderCartTotals === 'function') {
    var normalizedCart = cart.map(function(i){ return Object.assign({}, i, { currency: bzrNormalizeCurrencySymbol(i.currency) || _BZR_FALLBACK_CURRENCY.symbol }); });
    window.bzrRenderCartTotals(normalizedCart);
  } else {
    var total = cart.reduce(function(s,i){ return s + (parseFloat(i.price)||0) * (i.quantity||0); }, 0);
    var el = document.getElementById('cartTotalAmount'); if (el) el.textContent = total.toLocaleString() + ' ' + _BZR_FALLBACK_CURRENCY.symbol;
  }
  updateBottomNavBadge();
}
function changeQuantity(id, delta) { var item = cart.find(function(i){ return (i.cartItemId || i.id) === id; }); if (!item) return; item.quantity = Math.max(1, item.quantity + delta); updateCartUI(); try { localStorage.setItem(KEYS.CART, JSON.stringify(cart)); } catch(e){} }
function removeFromCart(id) { cart = cart.filter(function(i){ return (i.cartItemId || i.id) !== id; }); updateCartUI(); try { localStorage.setItem(KEYS.CART, JSON.stringify(cart)); } catch(e){} showToast('تمت الإزالة'); }
function openCart() { document.getElementById('cartSidebar').classList.add('open'); updateBodyScroll(); setActiveNav('cart'); bzrPushModal(); }
function closeCartInternal() { document.getElementById('cartSidebar').classList.remove('open'); updateBodyScroll(); setActiveNav('home'); }
function closeCart() { closeCartInternal(); bzrCloseModalUI(); }
document.getElementById('cartButton')?.addEventListener('click', function () { haptic('light'); openCart(); });
document.getElementById('closeCart')?.addEventListener('click', closeCart);
document.getElementById('cartOverlay')?.addEventListener('click', closeCart);
document.getElementById('continueShopping')?.addEventListener('click', closeCart);

/* ═══ WHATSAPP ORDER (Smart Routing + Live Names) ═══ */
document.getElementById('whatsappOrder')?.addEventListener('click', function () {
  if (cart.length === 0) { showToast('السلة فارغة'); return; } haptic('medium');
  var msg = '🛒 *طلب جديد من BranZar*\n\n📋 *تفاصيل الطلب:*\n━━━━━━━━━━━━━━\n';
  cart.forEach(function(item, index){
    var normalizedSymbol = bzrNormalizeCurrencySymbol(item.currency) || _BZR_FALLBACK_CURRENCY.symbol;
    var lineTotal = (parseFloat(item.price) || 0) * (item.quantity || 1);
    msg += (index + 1) + '. *' + item.name + '*\n   • الكمية: ' + item.quantity + '\n   • السعر: ' + lineTotal.toLocaleString() + ' ' + normalizedSymbol + '\n';
    if (item.selectedColor) msg += '   • اللون: ' + item.selectedColor + '\n';
    var liveStoreName = bzrResolveStoreName(item);
    if (liveStoreName) msg += '   • المتجر: ' + liveStoreName + '\n';
    msg += '\n';
  });
  msg += '━━━━━━━━━━━━━━\n';

  var totalStr;
  if (typeof window.bzrComputeCartTotals === 'function' && typeof window.bzrFormatCartTotals === 'function') {
    var normalizedCart = cart.map(function(i){ return Object.assign({}, i, { currency: bzrNormalizeCurrencySymbol(i.currency) || _BZR_FALLBACK_CURRENCY.symbol }); });
    totalStr = window.bzrFormatCartTotals(window.bzrComputeCartTotals(normalizedCart));
  } else {
    var total = cart.reduce(function(s, i){ return s + (parseFloat(i.price) || 0) * (i.quantity || 0); }, 0);
    totalStr = total.toLocaleString() + ' ' + _BZR_FALLBACK_CURRENCY.symbol;
  }

  var itemCount = cart.reduce(function(s, i){ return s + (i.quantity || 0); }, 0);
  msg += '💰 *المجموع الكلي:* ' + totalStr + '\n\n📦 عدد المنتجات: ' + itemCount + '\n\nشكراً لاستخدامكم BranZar 🌟';

  // Smart routing
  var uniqueStoreIds = new Set(cart.map(function(item){ return item.store_id; }).filter(Boolean));
  var targetWhatsapp = CONFIG.FIXED_WHATSAPP;
  if (uniqueStoreIds.size === 1) {
    var singleStoreId = Array.from(uniqueStoreIds)[0];
    var storeObj = stores.find(function(s){ return String(s.id) === String(singleStoreId); });
    var storeWa = storeObj ? storeObj.whatsapp_number : null;
    if (!storeWa) {
      var cartItem = cart.find(function(i){ return String(i.store_id) === String(singleStoreId); });
      if (cartItem && cartItem.store_whatsapp) storeWa = cartItem.store_whatsapp;
    }
    if (storeWa && String(storeWa).trim() !== '') targetWhatsapp = storeWa;
  }
  targetWhatsapp = String(targetWhatsapp).replace(/[^0-9]/g, '');
  window.open('https://wa.me/' + targetWhatsapp + '?text=' + encodeURIComponent(msg), '_blank', 'noopener,noreferrer');
});

/* ═══ SHARE STORE ═══ */
var BRANZAR_PUBLIC_ORIGIN = 'https://branzar.com';
function getPublicStoreUrl(storeId) {
  return BRANZAR_PUBLIC_ORIGIN + '/?store=' + encodeURIComponent(String(storeId));
}
function updateMetaTagsForStore(store) {
  if (!store) return;
  var storeName = store.name || 'BranZar';
  var storeDesc = (store.description && String(store.description).trim()) ? store.description : 'اكتشف أفضل المتاجر والبراندات السودانية والعالمية في مكان واحد. تسوق الآن🛒🛍️';
  var storeImage = optimizeCloudinaryUrl(store.cover_url) || optimizeCloudinaryUrl(store.logo_url) || CONFIG.DEFAULT_OG_IMAGE;
  var storeUrl = getPublicStoreUrl(getStoreId(store));
  var ogTitle = document.querySelector('meta[property="og:title"]'); if (ogTitle) ogTitle.setAttribute('content', storeName + ' | BranZar');
  var ogDesc = document.querySelector('meta[property="og:description"]'); if (ogDesc) ogDesc.setAttribute('content', storeDesc);
  var ogImage = document.querySelector('meta[property="og:image"]'); if (ogImage) ogImage.setAttribute('content', storeImage);
  var ogUrl = document.querySelector('meta[property="og:url"]'); if (ogUrl) ogUrl.setAttribute('content', storeUrl);
  var twTitle = document.querySelector('meta[name="twitter:title"]'); if (twTitle) twTitle.setAttribute('content', storeName + ' | BranZar');
  var twDesc = document.querySelector('meta[name="twitter:description"]'); if (twDesc) twDesc.setAttribute('content', storeDesc);
  var twImage = document.querySelector('meta[name="twitter:image"]'); if (twImage) twImage.setAttribute('content', storeImage);
  document.title = storeName + ' | BranZar';
}
document.getElementById('storeShareBtn')?.addEventListener('click', function () { if (currentStore) shareStore(currentStore); });
async function shareStore(store) {
  if (!store) return;
  updateMetaTagsForStore(store);
  var storeId = String(getStoreId(store));
  var url = getPublicStoreUrl(storeId);
  var shareText = 'اكتشف متجر ' + store.name + ' على BranZar 🛒🛍️\n' + (store.description || 'أفضل المنتجات والبراندات في مكان واحد');
  if (navigator.share) { try { await navigator.share({ title: store.name + ' | BranZar', text: shareText, url: url }); haptic('medium'); return; } catch(err){ if (err && err.name === 'AbortError') return; } }
  try { if (navigator.clipboard) { await navigator.clipboard.writeText(url); showToast('✅ تم نسخ الرابط'); } } catch(err){ showToast('تعذر النسخ'); }
}

/* ═══ KEYBOARD & CONTROLS & SW ═══ */
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') { if (searchResults.classList.contains('show')) { searchResults.classList.remove('show'); return; } closeTopmostModal(); }
});
document.getElementById('categoriesContainer')?.addEventListener('wheel', function (e) { if (e.deltaY !== 0) { e.preventDefault(); e.currentTarget.scrollLeft += e.deltaY; } }, { passive: false });
document.getElementById('prevStoresBtn')?.addEventListener('click', function () { var c = document.getElementById('storesScrollContainer'); lastStoresInteraction = Date.now(); c.scrollBy({ left: 300, behavior: 'smooth' }); });
document.getElementById('nextStoresBtn')?.addEventListener('click', function () { var c = document.getElementById('storesScrollContainer'); lastStoresInteraction = Date.now(); c.scrollBy({ left: -300, behavior: 'smooth' }); });
document.getElementById('prevCategoriesBtn')?.addEventListener('click', function () { var c = document.getElementById('categoriesContainer'); lastCategoriesInteraction = Date.now(); c.scrollBy({ left: -200, behavior: 'smooth' }); });
document.getElementById('nextCategoriesBtn')?.addEventListener('click', function () { var c = document.getElementById('categoriesContainer'); lastCategoriesInteraction = Date.now(); c.scrollBy({ left: 200, behavior: 'smooth' }); });

var storesContainer = document.getElementById('storesScrollContainer');
if (storesContainer) {
  ['pointerdown','pointerup','pointercancel','touchstart','touchend','touchcancel','wheel','mousedown','mouseup'].forEach(function(evt){ storesContainer.addEventListener(evt, function(){ lastStoresInteraction = Date.now(); }, { passive: true }); });
  storesContainer.addEventListener('mouseenter', function(){ isHoveringStores = true; }, { passive: true });
  storesContainer.addEventListener('mouseleave', function(){ isHoveringStores = false; lastStoresInteraction = Date.now(); }, { passive: true });
}
var categoriesScrollContainer = document.getElementById('categoriesContainer');
if (categoriesScrollContainer) {
  ['pointerdown','pointerup','pointercancel','touchstart','touchend','touchcancel','wheel','mousedown','mouseup'].forEach(function(evt){ categoriesScrollContainer.addEventListener(evt, function(){ lastCategoriesInteraction = Date.now(); }, { passive: true }); });
  categoriesScrollContainer.addEventListener('mouseenter', function(){ isHoveringCategories = true; }, { passive: true });
  categoriesScrollContainer.addEventListener('mouseleave', function(){ isHoveringCategories = false; lastCategoriesInteraction = Date.now(); }, { passive: true });
}

/* ═══ SERVICE WORKER & UPDATES ═══ */
var swRegistration = null, isReloading = false, updateCheckInterval = null, _updateButtonShownThisLoad = false, _lastUpdateCheck = 0;
function getSWVersionFromWorker(worker) { return new Promise(function (resolve) { if (!worker) return resolve(null); var timeout = setTimeout(function(){ resolve(null); }, 1500); try { var channel = new MessageChannel(); channel.port1.onmessage = function (e) { clearTimeout(timeout); var v = e.data && e.data.version; resolve(typeof v === 'string' ? v : null); }; worker.postMessage({ type: 'GET_VERSION' }, [channel.port2]); } catch(e) { clearTimeout(timeout); resolve(null); } }); }
function showUpdateButton() { var btn = document.getElementById('updateAvailableBtn'); if (!btn || btn.classList.contains('show')) return; btn.classList.remove('hidden'); requestAnimationFrame(function(){ setTimeout(function(){ btn.classList.add('show'); try { haptic('medium'); } catch(e){} }, 50); }); }
function triggerUpdate() { var btn = document.getElementById('updateAvailableBtn'); if (!btn || btn.disabled) return; btn.disabled = true; var reg = swRegistration; if (reg && reg.waiting) { reg.waiting.postMessage({ type: 'SKIP_WAITING' }); setTimeout(function(){ if (!isReloading) { isReloading = true; window.location.reload(); } }, 2000); } else { window.location.reload(); } }
async function maybeShowUpdate() { if (_updateButtonShownThisLoad) return; if (!swRegistration) return; var waiting = swRegistration.waiting; var active = navigator.serviceWorker.controller; if (!waiting || !active) return; try { var v = await Promise.all([getSWVersionFromWorker(waiting), getSWVersionFromWorker(active)]); var newV = v[0], oldV = v[1]; if (newV && oldV && newV === oldV) return; if (!newV) return; _updateButtonShownThisLoad = true; showUpdateButton(); try { showToast('🎉 تحديث جديد متوفر!'); } catch(e){} } catch(e){} }
async function checkForUpdate() { if (!swRegistration || document.hidden) return; try { await swRegistration.update(); await maybeShowUpdate(); } catch(err){} }
function throttledCheckForUpdate() { var now = Date.now(); if (now - _lastUpdateCheck < CONFIG.UPDATE_CHECK_THROTTLE_MS) return; _lastUpdateCheck = now; checkForUpdate(); }
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).then(function (reg) {
      swRegistration = reg; if (reg.waiting && navigator.serviceWorker.controller) maybeShowUpdate();
      reg.addEventListener('updatefound', function () { var nw = reg.installing; if (!nw) return; nw.addEventListener('statechange', function () { if (nw.state === 'installed' && navigator.serviceWorker.controller) { setTimeout(function(){ maybeShowUpdate(); }, 500); } }); });
      if (updateCheckInterval) clearInterval(updateCheckInterval); updateCheckInterval = setInterval(function(){ if (!document.hidden) checkForUpdate(); }, CONFIG.UPDATE_CHECK_INTERVAL_MS);
    }).catch(function (err) { console.warn('[BZR] SW registration failed:', err); });
    var hadControllerAtLoad = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (!hadControllerAtLoad) { hadControllerAtLoad = true; return; } if (isReloading) return; isReloading = true; window.location.reload(); });
    navigator.serviceWorker.addEventListener('message', function (event) { var data = event.data || {}; if (data.type === 'SW_ACTIVATED') _updateButtonShownThisLoad = false; });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) throttledCheckForUpdate(); });
  });
}
document.getElementById('updateAvailableBtn')?.addEventListener('click', triggerUpdate);

/* ═══ REFRESH BUTTON ═══ */
document.getElementById('refreshProductsBtn')?.addEventListener('click', async function (e) {
  var btn = e.currentTarget; var svgIcon = btn.querySelector('svg'); if (btn.disabled) return;
  btn.disabled = true; if (svgIcon) svgIcon.classList.add('mi-spin'); haptic('light');
  try {
    cacheManager.remove('all_products_page1'); cacheManager.remove('stores_list');
    if (typeof dexieClearProducts === 'function') await dexieClearProducts();
    if (typeof dexieClearStores === 'function') await dexieClearStores();
    await Promise.all([loadStores(true), loadAllProducts(true)]);
    showToast('✅ تم تحديث البيانات');
  } catch(err) { showToast('تعذر التحديث، حاول مرة أخرى'); }
  finally { if (svgIcon) svgIcon.classList.remove('mi-spin'); btn.disabled = false; }
});

/* ═══ SEARCH & ACCOUNT BUTTONS ═══ */
document.addEventListener('DOMContentLoaded', function () {
  var searchBtn = document.getElementById('openSearchBtn');
  var searchOverlay = document.getElementById('bzrSearchOverlay');
  var closeSearchBtn = document.getElementById('closeSearchBtn');
  var sInput = document.getElementById('searchInput');
  if (searchBtn && searchOverlay) { searchBtn.addEventListener('click', function (e) { e.preventDefault(); searchOverlay.classList.remove('hidden'); searchOverlay.style.display = 'block'; setTimeout(function(){ if (sInput) sInput.focus(); }, 100); if (typeof updateBodyScroll === 'function') updateBodyScroll(); }); }
  if (closeSearchBtn && searchOverlay) { closeSearchBtn.addEventListener('click', function () { searchOverlay.classList.add('hidden'); searchOverlay.style.display = 'none'; if (typeof updateBodyScroll === 'function') updateBodyScroll(); }); }
  var appActions = document.querySelector('.bzr-app-actions');
  if (appActions && !document.querySelector('.bzr-account-btn')) {
    var accBtn = document.createElement('button'); accBtn.className = 'bzr-account-btn'; accBtn.setAttribute('aria-label', 'حسابي'); accBtn.innerHTML = '<svg class="mi" aria-hidden="true"><use href="#mi-person"></use></svg>';
    appActions.insertBefore(accBtn, appActions.firstChild);
    accBtn.addEventListener('click', function (e) { e.preventDefault(); if (typeof openAccountModal === 'function') openAccountModal(); });
  }
});

console.log('[BZR] ui.js loaded ✅ v9.17.1 — Live store name resolution');
