(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.classifySignupAuthSession = api.classifySignupAuthSession;
    root.googleSignInErrorMessage = api.googleSignInErrorMessage;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function classifySignupAuthSession(user, draft, draftLookupFailed) {
    if (!user) return 'form';
    if (user.emailVerified) return draft ? 'finalize' : 'existing-account';
    if (draft) return 'waiting';
    return draftLookupFailed ? 'blocked' : 'form';
  }

  function googleSignInErrorMessage(code) {
    const messages = {
      'auth/popup-closed-by-user': '',
      'auth/cancelled-popup-request': '',
      'auth/popup-blocked': 'المتصفح حظر النافذة المنبثقة — اسمح بالنوافذ المنبثقة لهذا الموقع ثم حاول مجددًا',
      'auth/account-exists-with-different-credential': 'هذا البريد مسجل من قبل بكلمة مرور — سجّل الدخول بالبريد وكلمة المرور',
      'auth/operation-not-allowed': 'المتابعة بقوقل غير مفعّلة بعد — تابع بالبريد الإلكتروني',
      'auth/unauthorized-domain': 'هذا النطاق غير مصرّح به لتسجيل الدخول بقوقل',
      'auth/network-request-failed': 'تحقق من اتصالك بالإنترنت ثم حاول مجددًا',
      'auth/too-many-requests': 'طلبات كثيرة، حاول لاحقاً',
      'auth/user-disabled': 'هذا الحساب معطّل'
    };
    return Object.prototype.hasOwnProperty.call(messages, code)
      ? messages[code]
      : 'تعذّرت المتابعة بقوقل، حاول مجددًا';
  }

  return { classifySignupAuthSession, googleSignInErrorMessage };
});
