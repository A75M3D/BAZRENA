(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.classifySignupAuthSession = api.classifySignupAuthSession;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function classifySignupAuthSession(user, draft, draftLookupFailed) {
    if (!user) return 'form';
    if (user.emailVerified) return draft ? 'finalize' : 'existing-account';
    if (draft) return 'waiting';
    return draftLookupFailed ? 'blocked' : 'form';
  }

  return { classifySignupAuthSession };
});
