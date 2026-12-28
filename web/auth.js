// BloodBot Remote Access & Session Auth Gate (Mobile-Responsive PWA)
(function () {
  const A = { required: false, authenticated: true, mode: 'none', host: '', booted: false, bootCb: null, pending: false };

  function byId(id) { return document.getElementById(id); }

  function syncLogoutButtons() {
    const show = Boolean(A.required && A.authenticated);
    const tb = byId('tb-logout-btn');
    const st = byId('st-logout-btn');
    if (tb) tb.style.display = show ? '' : 'none';
    if (st) st.style.display = show ? '' : 'none';
  }

  function setAuthError(msg) {
    const box = byId('bb-auth-err');
    if (!box) return;
    box.textContent = msg || '';
    box.style.display = msg ? 'block' : 'none';
  }

  function syncMeta() {
    const hostEl = byId('bb-auth-host');
    const subEl = byId('bb-auth-sub');
    const inp = byId('bb-auth-pw');
    if (hostEl) hostEl.textContent = A.host || location.host || 'bloodbot';
    if (subEl) {
      if (A.mode === 'token') subEl.textContent = 'Enter your BloodBot API token to continue.';
      else if (A.mode === 'password+token') subEl.textContent = 'Enter your password or API token to continue.';
      else subEl.textContent = 'Enter your BloodBot password to continue.';
    }
    if (inp) {
      inp.placeholder = A.mode === 'token' ? 'API token' : (A.mode === 'password+token' ? 'Password or API token' : 'Password');
    }
  }

  function bbAuthShow(msg) {
    const gate = byId('bb-auth-gate');
    if (!gate) return;
    syncMeta();
    setAuthError(msg || '');
    gate.hidden = false;
    gate.classList.add('on');
    syncLogoutButtons();
    const inp = byId('bb-auth-pw');
    if (inp) {
      inp.type = 'password';
      const eye = byId('bb-auth-eye');
      if (eye) { eye.setAttribute('aria-pressed', 'false'); eye.setAttribute('aria-label', 'Show password'); }
      setTimeout(() => { try { inp.focus({ preventScroll: true }); } catch {} }, 40);
    }
  }

  function bbAuthHide() {
    const gate = byId('bb-auth-gate');
    if (!gate) return;
    gate.classList.remove('on');
    gate.hidden = true;
    setAuthError('');
    syncLogoutButtons();
  }

  function bbAuthLocked() {
    const gate = byId('bb-auth-gate');
    return Boolean(gate && !gate.hidden && gate.classList.contains('on'));
  }

  function bbAuthToggleReveal() {
    const inp = byId('bb-auth-pw');
    const eye = byId('bb-auth-eye');
    if (!inp || !eye) return;
    const showing = inp.type === 'text';
    inp.type = showing ? 'password' : 'text';
    eye.setAttribute('aria-pressed', showing ? 'false' : 'true');
    eye.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
    eye.textContent = showing ? 'Show' : 'Hide';
  }

  async function fetchStatus() {
    const r = await fetch('/api/auth/status', { credentials: 'same-origin', cache: 'no-store' });
    const data = await r.json().catch(() => null);
    if (!r.ok || !data) throw new Error('Auth status unavailable');
    A.required = Boolean(data.auth_required);
    A.authenticated = Boolean(data.authenticated);
    A.mode = data.mode || 'none';
    A.host = data.remote_host_hint || location.host || '';
    return data;
  }

  async function bbAuthBoot(onReady) {
    A.bootCb = onReady;
    try {
      await fetchStatus();
    } catch {
      A.required = false;
      A.authenticated = true;
    }
    syncLogoutButtons();
    if (A.required && !A.authenticated) {
      bbAuthShow('');
      return;
    }
    bbAuthHide();
    if (!A.booted && typeof A.bootCb === 'function') {
      A.booted = true;
      A.bootCb();
    }
  }

  async function bbAuthSubmit(ev) {
    if (ev) ev.preventDefault();
    if (A.pending) return;
    const inp = byId('bb-auth-pw');
    const btn = byId('bb-auth-submit');
    const secret = inp ? inp.value : '';
    if (!secret) { setAuthError('Please enter your password or token.'); if (inp) inp.focus(); return; }
    A.pending = true;
    setAuthError('');
    if (btn) { btn.disabled = true; btn.textContent = 'Signing in…'; }
    try {
      const r = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: secret }),
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data && data.ok) {
        if (inp) inp.value = '';
        A.required = true;
        A.authenticated = true;
        bbAuthHide();
        if (!A.booted && typeof A.bootCb === 'function') {
          A.booted = true;
          A.bootCb();
        } else {
          if (typeof refreshAll === 'function') refreshAll();
          if (typeof startSSE === 'function') startSSE();
        }
        return;
      }
      if (r.status === 429) {
        const retry = Number(r.headers.get('Retry-After') || data.retry_after || 60);
        setAuthError(`Too many sign-in attempts. Try again in ${retry}s.`);
      } else {
        setAuthError((data && data.error) || 'Invalid password or token.');
      }
      if (inp) { inp.focus(); inp.select(); }
    } catch {
      setAuthError('Unable to reach BloodBot server. Check your connection.');
    } finally {
      A.pending = false;
      if (btn) { btn.disabled = false; btn.textContent = 'Sign In'; }
    }
  }

  async function bbAuthLogout() {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
    } catch {}
    if (typeof stopSSE === 'function') stopSSE();
    A.authenticated = false;
    syncLogoutButtons();
    bbAuthShow('Signed out.');
  }

  function bbAuthHandle401() {
    if (bbAuthLocked()) return;
    if (typeof stopSSE === 'function') stopSSE();
    A.required = true;
    A.authenticated = false;
    syncLogoutButtons();
    bbAuthShow('Session expired. Sign in to continue.');
  }

  window.bbAuth = A;
  window.bbAuthBoot = bbAuthBoot;
  window.bbAuthShow = bbAuthShow;
  window.bbAuthHide = bbAuthHide;
  window.bbAuthLocked = bbAuthLocked;
  window.bbAuthToggleReveal = bbAuthToggleReveal;
  window.bbAuthSubmit = bbAuthSubmit;
  window.bbAuthLogout = bbAuthLogout;
  window.bbAuthHandle401 = bbAuthHandle401;
})();
