// BloodBot Chat Extras: Model/Effort Bar, Message Actions & Pins, Slash Palette,
// Thinking Blocks, Live Steps, Run SSE + Steer Queue, and @mention Channels.
'use strict';

const CX = {
  models: {}, pins: [], pinsOpen: false, skills: null,
  slash: { open: false, idx: 0, items: [] },
  mention: { open: false, idx: 0, items: [], start: -1 },
  es: null, esRunId: '', esErrs: 0, thinkTimer: null,
  steps: [], stepsCollapsed: false, steers: [], editingSteerSeq: null,
  chWakeTimer: null, chWakeCid: '', chLastSig: '', chSettingsOpen: false,
};

const _cxEl = (id) => document.getElementById(id);
const _cxEsc = (s) => (typeof esc === 'function' ? esc(s) : String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
const _cxJa = (v) => (typeof ja === 'function' ? ja(v) : _cxEsc(JSON.stringify(String(v ?? ''))));
const _cxToast = (m) => { if (typeof toast === 'function') toast(m); };
const _cxFmtT = (ms) => (typeof uiFmtChatTime === 'function' ? uiFmtChatTime(ms) : (typeof fmtT === 'function' ? fmtT(ms) : ''));
const _cxFmtModel = (id, lbl) => lbl || (typeof uiFmtModelName === 'function' ? uiFmtModelName(id) : (id || 'Default'));
const _cxJson = (v, fb) => { if (v && typeof v === 'object') return v; try { return v ? JSON.parse(v) : fb; } catch { return fb; } };
const _cxCssEsc = (s) => (typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(String(s)) : String(s).replace(/["\\]/g, '\\$&'));
const _cxMk = (tag, id, cls, html) => { const n = document.createElement(tag); if (id) n.id = id; if (cls) n.className = cls; if (html) n.innerHTML = html; return n; };
function _cxCurAgent() {
  const aid = (typeof S !== 'undefined' && (S.curAgent || _cxEl('c-agent')?.value)) || '';
  const list = (typeof S !== 'undefined' && Array.isArray(S.agents)) ? S.agents : [];
  return list.find((a) => a.id === aid) || list[0] || null;
}
function _cxCopyText(text) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
  return new Promise((res, rej) => {
    try {
      const ta = _cxMk('textarea', '', '', ''); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
      document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove();
      ok ? res() : rej(new Error('copy failed'));
    } catch (e) { rej(e); }
  });
}

function _cxEnsureDom() {
  const chatbox = document.querySelector('#v-chat .chatbox'), msgs = _cxEl('c-msgs');
  if (chatbox && msgs && !_cxEl('cx-pins-bar')) chatbox.insertBefore(_cxMk('div', 'cx-pins-bar', 'cx-pins-bar'), msgs);
  const comp = document.querySelector('#v-chat .composer-area'), pill = comp?.querySelector('.composer-pill');
  if (comp && pill) {
    comp.classList.add('cx-comp-host');
    if (!_cxEl('cx-steps-bar')) comp.insertBefore(_cxMk('div', 'cx-steps-bar', 'cx-steps-bar'), comp.firstChild);
    if (!_cxEl('cx-model-bar')) {
      comp.insertBefore(_cxMk('div', 'cx-model-bar', 'cx-model-bar',
        '<span class="cx-prov-pill" id="cx-prov-pill">—</span>'
        + '<select id="cx-model" class="cx-sel" aria-label="Model" onchange="cxSetModel(this.value)"></select>'
        + '<select id="cx-effort" class="cx-sel cx-sel-eff" aria-label="Reasoning effort" onchange="cxSetEffort(this.value)"></select>'
      ), pill);
    }
    if (!_cxEl('cx-slash')) {
      const sl = _cxMk('div', 'cx-slash', 'cx-float-menu');
      sl.setAttribute('role', 'listbox'); sl.setAttribute('aria-label', 'Slash commands');
      comp.appendChild(sl);
    }
  }
  _cxEnsureChannelDom();
}
function _cxEnsureChannelDom() {
  const chBox = _cxEl('ch-msgs')?.closest('.chatbox');
  if (!chBox) return;
  const hdr = chBox.querySelector('.row.sp');
  if (hdr && !_cxEl('cx-ch-settings-btn')) {
    let acts = hdr.querySelector('.cx-ch-hdr-acts');
    const refBtn = hdr.querySelector('button');
    if (!acts) { acts = _cxMk('div', '', 'row cx-ch-hdr-acts'); hdr.appendChild(acts); if (refBtn) acts.appendChild(refBtn); }
    const btn = _cxMk('button', 'cx-ch-settings-btn', 'sm'); btn.type = 'button'; btn.textContent = 'Channel settings';
    btn.onclick = () => cxOpenChannelSettings();
    acts.insertBefore(btn, acts.firstChild);
  }
  const chMsgs = _cxEl('ch-msgs');
  if (chMsgs && !_cxEl('cx-ch-settings')) chBox.insertBefore(_cxMk('div', 'cx-ch-settings', 'cx-ch-settings'), chMsgs);
  const chRow = _cxEl('ch-in')?.closest('.row');
  if (chRow) {
    chRow.classList.add('cx-ch-input-row');
    if (!_cxEl('cx-ch-wakes')) chRow.parentNode.insertBefore(_cxMk('div', 'cx-ch-wakes', 'cx-ch-wakes'), chRow);
    if (!_cxEl('cx-ch-mention')) {
      const m = _cxMk('div', 'cx-ch-mention', 'cx-float-menu cx-mention-menu');
      m.setAttribute('role', 'listbox'); m.setAttribute('aria-label', 'Mention agent');
      chRow.appendChild(m);
    }
  }
}

// Shared floating listbox renderer + keyboard controller (slash & @mention)
function _cxCloseMenu(id, st) {
  st.open = false; st.idx = 0; st.items = [];
  const box = _cxEl(id); if (box) { box.classList.remove('open'); box.innerHTML = ''; }
}
function _cxRenderMenu(id, st, pickFn) {
  const box = _cxEl(id); if (!box) return;
  if (!st.items.length) { _cxCloseMenu(id, st); return; }
  st.open = true;
  st.idx = ((st.idx % st.items.length) + st.items.length) % st.items.length;
  box.innerHTML = st.items.map((it, i) => `<button type="button" role="option" aria-selected="${i === st.idx}" class="cx-menu-item${i === st.idx ? ' on' : ''}" onmousedown="event.preventDefault()" onclick="${pickFn}(${i})"><span class="cx-menu-cmd${it.mono ? ' mono' : ''}">${_cxEsc(it.label)}</span><span class="cx-menu-desc">${_cxEsc(it.desc || '')}</span></button>`).join('');
  box.classList.add('open');
  box.querySelector('.cx-menu-item.on')?.scrollIntoView({ block: 'nearest' });
}
function _cxMenuKey(e, input, id, st, pickFn) {
  if (e.target !== input || !st.open) return;
  if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); st.idx++; _cxRenderMenu(id, st, pickFn); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); st.idx--; _cxRenderMenu(id, st, pickFn); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); _cxCloseMenu(id, st); }
  else if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) { e.preventDefault(); e.stopPropagation(); window[pickFn]?.(st.idx); }
}

// 1. In-Chat Model & Effort Switcher
async function _cxFetchModels(prov) {
  if (!prov || prov === 'mock') return [];
  if (CX.models[prov]) return CX.models[prov];
  try {
    const r = await api(`/api/providers/${encodeURIComponent(prov)}/models`);
    CX.models[prov] = Array.isArray(r) ? r : (Array.isArray(r?.models) ? r.models : []);
    return CX.models[prov];
  } catch { return []; }
}
function _cxRenderEffortSelect(list, modelId, curEffort) {
  const sel = _cxEl('cx-effort'); if (!sel) return;
  const hit = (list || []).find((m) => m.id === modelId);
  const raw = Array.isArray(hit?.efforts) && hit.efforts.length
    ? hit.efforts.filter((x) => typeof x === 'string' && x.trim())
    : ['low', 'medium', 'high', 'max'];
  const levels = ['', ...new Set(raw)];
  sel.innerHTML = levels.map((lv) => `<option value="${_cxEsc(lv)}">${lv ? `Effort: ${_cxEsc(lv)}` : 'Effort: Default'}</option>`).join('');
  sel.value = levels.includes(curEffort || '') ? (curEffort || '') : '';
}
async function cxSyncModelBar() {
  _cxEnsureDom();
  const bar = _cxEl('cx-model-bar'); if (!bar) return;
  const ag = _cxCurAgent();
  if (!ag) { bar.style.display = 'none'; return; }
  bar.style.display = 'flex';
  const aid = ag.id, prov = ag.provider || 'claude';
  const pill = _cxEl('cx-prov-pill');
  if (pill) { pill.textContent = prov; pill.title = `Provider: ${prov}`; }
  const mSel = _cxEl('cx-model'); if (!mSel) return;
  const list = await _cxFetchModels(prov);
  if ((_cxCurAgent()?.id || '') !== aid) return;
  const cur = ag.model || '';
  let opts = `<option value="">Default (${_cxEsc(prov)})</option>`;
  for (const m of list) opts += `<option value="${_cxEsc(m.id)}">${_cxEsc(_cxFmtModel(m.id, m.label))}</option>`;
  if (cur && !list.some((m) => m.id === cur)) opts += `<option value="${_cxEsc(cur)}">${_cxEsc(_cxFmtModel(cur, ''))}</option>`;
  mSel.innerHTML = opts; mSel.value = cur;
  _cxRenderEffortSelect(list, cur, ag.reasoning_effort || '');
}
async function cxSetModel(modelId) {
  const ag = _cxCurAgent(); if (!ag) return;
  const val = String(modelId ?? '').trim();
  const r = await api(`/api/agents/${encodeURIComponent(ag.id)}`, { method: 'PATCH', body: JSON.stringify({ model: val }) });
  if (r && r.ok === false) { _cxToast(r.error || 'Could not update model'); cxSyncModelBar(); return; }
  ag.model = val;
  if (typeof INSP !== 'undefined' && INSP.agent && INSP.agent.id === ag.id) INSP.agent.model = val;
  _cxRenderEffortSelect(CX.models[ag.provider || 'claude'] || [], val, ag.reasoning_effort || '');
  const sub = _cxEl('c-prov');
  if (sub) sub.textContent = `${ag.name} · ${ag.provider}${val ? '/' + val : ''}`;
  if (typeof uiSyncInspector === 'function') uiSyncInspector();
  _cxToast(`Model: ${val || 'provider default'}`);
}
async function cxSetEffort(level) {
  const ag = _cxCurAgent(); if (!ag) return;
  const val = String(level ?? '').trim();
  const r = await api(`/api/agents/${encodeURIComponent(ag.id)}`, { method: 'PATCH', body: JSON.stringify({ reasoning_effort: val }) });
  if (r && r.ok === false) { _cxToast(r.error || 'Could not update reasoning effort'); cxSyncModelBar(); return; }
  ag.reasoning_effort = val;
  if (typeof INSP !== 'undefined' && INSP.agent && INSP.agent.id === ag.id) INSP.agent.reasoning_effort = val;
  if (typeof uiSyncInspector === 'function') uiSyncInspector();
  _cxToast(`Effort: ${val || 'default'}`);
}

// 2. Message Actions + Pinned Messages Strip
function _cxExtractMsgText(node) {
  if (!node) return '';
  const u = node.querySelector('.utext'); if (u) return u.textContent || '';
  const md = node.querySelector('.md'); if (md) return (md.innerText || md.textContent || '').trim();
  const c = node.cloneNode(true);
  c.querySelectorAll('.meta,.cx-msg-acts,.reacts,.toolcard,.tool-group,.cx-think').forEach((n) => n.remove());
  return (c.innerText || c.textContent || '').trim();
}
const _cxMsgEl = (mid) => _cxEl('c-msgs')?.querySelector(`.msg[data-mid="${_cxCssEsc(mid)}"]`) || null;
function cxDecorateMessages() {
  const box = _cxEl('c-msgs'); if (!box) return;
  const pinSet = new Set((CX.pins || []).map((p) => String(p.id || p.message_id || '')));
  box.querySelectorAll('.msg[data-mid]').forEach((msg) => {
    const mid = msg.dataset.mid; if (!mid) return;
    const isUser = (msg.dataset.role || (msg.classList.contains('user') ? 'user' : 'assistant')) === 'user';
    const pinned = pinSet.has(mid) || msg.dataset.pinned === '1';
    msg.classList.toggle('cx-pinned', pinned);
    const meta = msg.querySelector(':scope > .meta');
    if (meta) {
      let badge = meta.querySelector('.cx-pin-tag');
      if (pinned && !badge) { badge = _cxMk('span', '', 'cx-pin-tag'); badge.textContent = '★ Pinned'; meta.appendChild(badge); }
      else if (!pinned && badge) badge.remove();
    }
    let acts = msg.querySelector(':scope > .cx-msg-acts');
    if (!acts) {
      acts = _cxMk('div', '', 'cx-msg-acts');
      acts.setAttribute('role', 'toolbar'); acts.setAttribute('aria-label', 'Message actions');
      msg.appendChild(acts);
    }
    acts.innerHTML = `<button type="button" class="cx-act" onclick="cxCopyMsg(${_cxJa(mid)},this)" title="Copy message">Copy</button>`
      + `<button type="button" class="cx-act${pinned ? ' on' : ''}" aria-pressed="${pinned}" onclick="cxTogglePin(${_cxJa(mid)})" title="${pinned ? 'Unpin message' : 'Pin message'}">${pinned ? 'Unpin' : 'Pin'}</button>`
      + (isUser
        ? `<button type="button" class="cx-act" onclick="cxEditResend(${_cxJa(mid)})" title="Edit and resend">Edit &amp; Resend</button>`
        : `<button type="button" class="cx-act" onclick="cxRetryMsg(${_cxJa(mid)})" title="Retry preceding prompt">Retry</button>`);
  });
}
function cxCopyMsg(mid, btn) {
  const txt = _cxExtractMsgText(_cxMsgEl(mid));
  if (!txt) { _cxToast('Nothing to copy'); return; }
  _cxCopyText(txt).then(() => {
    if (!btn) { _cxToast('Copied message'); return; }
    const orig = btn.textContent; btn.textContent = '✓ Copied'; btn.classList.add('ok');
    clearTimeout(btn._t); btn._t = setTimeout(() => { btn.textContent = orig; btn.classList.remove('ok'); }, 1400);
  }).catch(() => _cxToast('Copy unavailable'));
}
async function cxTogglePin(mid) {
  const msg = _cxMsgEl(mid), next = !(msg && msg.classList.contains('cx-pinned'));
  const r = await api(`/api/chat/messages/${encodeURIComponent(mid)}/pin`, { method: 'POST', body: JSON.stringify({ pinned: next }) });
  if (r && r.ok === false) { _cxToast(r.error || 'Could not update pin'); return; }
  if (msg) { msg.dataset.pinned = next ? '1' : '0'; msg.classList.toggle('cx-pinned', next); }
  _cxToast(next ? 'Message pinned' : 'Message unpinned');
  await cxLoadPins(typeof S !== 'undefined' ? S.curThread : '');
}
function cxEditResend(mid) {
  const txt = _cxExtractMsgText(_cxMsgEl(mid)), input = _cxEl('c-in');
  if (!input || !txt) return;
  input.value = txt; input.style.height = 'auto'; input.style.height = Math.min(140, input.scrollHeight) + 'px';
  input.focus(); input.setSelectionRange(txt.length, txt.length);
  input.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  _cxToast('Loaded into composer');
}
function cxRetryMsg(mid) {
  if (typeof S !== 'undefined' && S.activeRunId) { _cxToast('Wait for active run to finish or stop it first'); return; }
  let cur = _cxMsgEl(mid)?.previousElementSibling, userMsg = null;
  while (cur) {
    if (cur.classList.contains('msg') && (cur.dataset.role === 'user' || cur.classList.contains('user'))) { userMsg = cur; break; }
    cur = cur.previousElementSibling;
  }
  if (!userMsg) {
    const all = _cxEl('c-msgs')?.querySelectorAll('.msg.user,.msg[data-role="user"]');
    if (all?.length) userMsg = all[all.length - 1];
  }
  const prompt = _cxExtractMsgText(userMsg), input = _cxEl('c-in');
  if (!prompt || !input) { _cxToast('No preceding user prompt to retry'); return; }
  input.value = prompt;
  if (typeof sendOrSteer === 'function') sendOrSteer();
}
function _cxJumpToPin(mid) {
  const target = _cxMsgEl(mid);
  if (!target) { _cxToast('Pinned message is not in current view'); return; }
  target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  target.classList.remove('cx-flash'); void target.offsetWidth; target.classList.add('cx-flash');
  clearTimeout(target._ft); target._ft = setTimeout(() => target.classList.remove('cx-flash'), 1700);
}
function _cxRenderPinsBar() {
  _cxEnsureDom();
  const bar = _cxEl('cx-pins-bar'); if (!bar) return;
  const pins = CX.pins || [];
  if (!pins.length) { bar.classList.remove('show', 'open'); bar.innerHTML = ''; return; }
  bar.classList.add('show'); bar.classList.toggle('open', !!CX.pinsOpen);
  const topSnip = String(pins[0].content || pins[0].preview || '').replace(/\s+/g, ' ').trim().slice(0, 90);
  const listHtml = CX.pinsOpen ? `<div class="cx-pins-list">${pins.map((p) => {
    const pid = p.id || p.message_id || '', snip = String(p.content || p.preview || '').replace(/\s+/g, ' ').trim().slice(0, 120) || '(empty)';
    return `<div class="cx-pin-item" onclick="_cxJumpToPin(${_cxJa(pid)})"><div class="cx-pin-main"><span class="badge">${_cxEsc(p.role || 'msg')}</span><span class="cx-pin-txt">${_cxEsc(snip)}</span></div><div class="row nw" style="gap:4px" onclick="event.stopPropagation()"><span class="muted">${_cxEsc(_cxFmtT(p.created_ms))}</span><button type="button" class="xs" onclick="_cxJumpToPin(${_cxJa(pid)})">Jump</button><button type="button" class="xs" onclick="cxTogglePin(${_cxJa(pid)})" title="Unpin">×</button></div></div>`;
  }).join('')}</div>` : '';
  bar.innerHTML = `<button type="button" class="cx-pins-hdr" aria-expanded="${CX.pinsOpen}" onclick="CX.pinsOpen=!CX.pinsOpen;_cxRenderPinsBar()"><span class="cx-pins-lbl">★ ${pins.length} pinned ${pins.length === 1 ? 'message' : 'messages'}</span><span class="cx-pins-prev">${_cxEsc(topSnip)}</span><span class="cx-pins-chev">${CX.pinsOpen ? '▾' : '▸'}</span></button>${listHtml}`;
}
async function cxLoadPins(threadId) {
  const tid = threadId || (typeof S !== 'undefined' ? S.curThread : '');
  if (!tid) { CX.pins = []; CX.pinsOpen = false; _cxRenderPinsBar(); return; }
  try {
    const r = await api(`/api/chat/threads/${encodeURIComponent(tid)}/pins`);
    if (typeof S !== 'undefined' && tid !== S.curThread) return;
    CX.pins = Array.isArray(r) ? r : (Array.isArray(r?.pins) ? r.pins : (Array.isArray(r?.messages) ? r.messages : []));
  } catch { CX.pins = []; }
  _cxRenderPinsBar(); cxDecorateMessages();
}

// 3. Slash Command Palette
const CX_SLASH_CMDS = [
  { cmd: '/new', usage: '/new', desc: 'Start a fresh chat thread' },
  { cmd: '/compact', usage: '/compact', desc: 'Summarize & compact older messages' },
  { cmd: '/model', usage: '/model <id>', desc: 'Switch active agent model' },
  { cmd: '/effort', usage: '/effort <level>', desc: 'Set reasoning effort (low|medium|high|xhigh|max|default)' },
  { cmd: '/skill', usage: '/skill <name>', desc: 'Pick or invoke an installed skill' },
  { cmd: '/pins', usage: '/pins', desc: 'Toggle pinned messages drawer' },
  { cmd: '/clear', usage: '/clear', desc: 'Clear draft composer input' },
];
const CX_SLASH_RE = /^\/(new|compact|model|effort|skill|pins|clear)(?:\s+([\s\S]*))?$/i;
async function _cxLoadSkills() {
  if (Array.isArray(CX.skills) && CX.skills.length) return CX.skills;
  if (typeof S !== 'undefined' && Array.isArray(S.skills) && S.skills.length) return (CX.skills = S.skills);
  try {
    const r = await api('/api/skills');
    return (CX.skills = Array.isArray(r) ? r : (Array.isArray(r?.skills) ? r.skills : []));
  } catch { return []; }
}
async function _cxUpdateSlash(val) {
  if (!val || !val.startsWith('/') || val.includes('\n') || /^\/btw\s/i.test(val)) { _cxCloseMenu('cx-slash', CX.slash); return; }
  const low = val.toLowerCase();
  if (low.startsWith('/skill ')) {
    const q = low.slice(7).trim(), skills = await _cxLoadSkills();
    const hits = skills.filter((sk) => !q || String(sk.name || sk.id || '').toLowerCase().includes(q)).slice(0, 12);
    CX.slash.items = hits.length
      ? hits.map((sk) => { const nm = sk.name || sk.id; return { label: `/skill ${nm}`, desc: sk.description || sk.scope || 'Installed skill', fill: `Use the "${nm}" skill: `, mono: true }; })
      : [{ label: '/skill', desc: 'No matching skills installed', fill: '/skill ', mono: true }];
  } else if (low.startsWith('/effort ')) {
    const q = low.slice(8).trim();
    CX.slash.items = ['low', 'medium', 'high', 'xhigh', 'max', 'default'].filter((e) => !q || e.startsWith(q))
      .map((e) => ({ label: `/effort ${e}`, desc: `Set reasoning effort to ${e}`, exec: `/effort ${e}`, run: true, mono: true }));
  } else if (low.startsWith('/model ')) {
    const q = low.slice(7).trim(), ag = _cxCurAgent(), list = ag ? await _cxFetchModels(ag.provider || 'claude') : [];
    const hits = list.filter((m) => !q || String(m.id || '').toLowerCase().includes(q) || String(m.label || '').toLowerCase().includes(q)).slice(0, 10);
    CX.slash.items = hits.map((m) => ({ label: `/model ${m.id}`, desc: m.label || ag?.provider || '', exec: `/model ${m.id}`, run: true, mono: true }));
    if (q && !hits.some((m) => m.id.toLowerCase() === q)) CX.slash.items.push({ label: `/model ${q}`, desc: 'Use custom model ID', exec: `/model ${q}`, run: true, mono: true });
  } else {
    CX.slash.items = CX_SLASH_CMDS.filter((c) => c.cmd.startsWith(low.split(/\s+/)[0])).map((c) => {
      const arg = c.cmd === '/model' || c.cmd === '/effort' || c.cmd === '/skill';
      return { label: c.usage, desc: c.desc, fill: arg ? c.cmd + ' ' : c.cmd, exec: arg ? '' : c.cmd, run: !arg, mono: true };
    });
  }
  CX.slash.idx = 0; _cxRenderMenu('cx-slash', CX.slash, '_cxPickSlash');
}
function _cxPickSlash(idx) {
  const it = CX.slash.items[idx], input = _cxEl('c-in');
  if (!it || !input) return;
  _cxCloseMenu('cx-slash', CX.slash);
  if (it.run && it.exec) { cxRunSlash(it.exec); return; }
  input.value = it.fill || ''; input.style.height = 'auto'; input.style.height = Math.min(140, input.scrollHeight) + 'px';
  input.focus();
  if (input.value.startsWith('/')) _cxUpdateSlash(input.value);
}
function cxWireSlash() {
  _cxEnsureDom();
  const input = _cxEl('c-in'), host = input?.closest('.composer-pill') || input?.parentElement;
  if (!input || !host || input._cxSlashWired) return;
  input._cxSlashWired = true;
  input.addEventListener('input', () => _cxUpdateSlash(input.value));
  input.addEventListener('blur', () => setTimeout(() => _cxCloseMenu('cx-slash', CX.slash), 140));
  host.addEventListener('keydown', (e) => _cxMenuKey(e, input, 'cx-slash', CX.slash, '_cxPickSlash'), true);
}
function cxRunSlash(raw) {
  const text = String(raw ?? _cxEl('c-in')?.value ?? '').trim(), m = CX_SLASH_RE.exec(text);
  if (!m) return false;
  const cmd = m[1].toLowerCase(), arg = (m[2] || '').trim(), input = _cxEl('c-in');
  _cxCloseMenu('cx-slash', CX.slash);
  const clearIn = () => { if (input) { input.value = ''; input.style.height = 'auto'; } };
  if (cmd === 'clear') { clearIn(); _cxToast('Composer cleared'); return true; }
  if (cmd === 'new') { clearIn(); if (typeof newThread === 'function') newThread(); return true; }
  if (cmd === 'pins') {
    clearIn();
    if (!CX.pins.length) { _cxToast('No pinned messages in this thread'); return true; }
    CX.pinsOpen = !CX.pinsOpen; _cxRenderPinsBar(); return true;
  }
  if (cmd === 'compact') {
    clearIn();
    const tid = typeof S !== 'undefined' ? S.curThread : '';
    if (!tid) { _cxToast('Open a thread first'); return true; }
    api(`/api/chat/threads/${encodeURIComponent(tid)}/compact`, { method: 'POST', body: '{}' }).then((r) => {
      if (r && r.ok === false) { _cxToast(r.error || 'Compact failed'); return; }
      const n = r?.compacted ?? r?.removed ?? r?.count;
      _cxToast(typeof n === 'number' ? `Compacted ${n} older messages` : 'Thread compacted');
      if (typeof openThread === 'function') openThread(tid);
    }).catch(() => _cxToast('Compact failed'));
    return true;
  }
  if (cmd === 'model') { clearIn(); if (!arg) { _cxEl('cx-model')?.focus(); _cxToast('Usage: /model <model-id>'); } else cxSetModel(arg); return true; }
  if (cmd === 'effort') {
    clearIn(); const lv = arg.toLowerCase();
    if (!lv) { _cxEl('cx-effort')?.focus(); _cxToast('Usage: /effort low|medium|high|xhigh|max|default'); }
    else cxSetEffort(lv === 'default' || lv === 'none' ? '' : lv);
    return true;
  }
  if (cmd === 'skill') {
    if (!arg) { if (input) { input.value = '/skill '; input.focus(); _cxUpdateSlash('/skill '); } return true; }
    const sp = arg.indexOf(' '), name = sp > 0 ? arg.slice(0, sp) : arg, rest = sp > 0 ? arg.slice(sp + 1).trim() : '';
    if (input) {
      input.value = rest ? `Use the "${name}" skill: ${rest}` : `Use the "${name}" skill: `;
      input.style.height = 'auto'; input.style.height = Math.min(140, input.scrollHeight) + 'px'; input.focus();
      if (rest && typeof sendOrSteer === 'function') sendOrSteer();
    }
    return true;
  }
  return false;
}

// 4. Thinking Block + Step Checklist + Run SSE + Editable Steer Queue
const _cxThinkDur = (seg) => (Math.max(100, (seg.endedAt || Date.now()) - (seg.startedAt || Date.now())) / 1000).toFixed(1) + 's';
function _cxStartThinkTicker() {
  if (CX.thinkTimer) return;
  CX.thinkTimer = setInterval(() => {
    const segs = (typeof S !== 'undefined' && Array.isArray(S.activeSegs)) ? S.activeSegs : [];
    if (!segs.some((x) => x.t === 'thinking' && !x.endedAt)) { clearInterval(CX.thinkTimer); CX.thinkTimer = null; return; }
    document.querySelectorAll('#stream-body .cx-think-live .cx-think-dur').forEach((n) => {
      const start = Number(n.dataset.start || 0);
      if (start) n.textContent = `Thinking… ${((Date.now() - start) / 1000).toFixed(1)}s`;
    });
  }, 200);
}
function cxCloseThinking(segs) {
  let changed = false;
  for (const s of (Array.isArray(segs) ? segs : [])) if (s.t === 'thinking' && !s.endedAt) { s.endedAt = Date.now(); changed = true; }
  return changed;
}
function cxFoldEvent(segs, ev) {
  if (!ev) return false;
  if (ev.kind === 'thinking') {
    const last = segs[segs.length - 1];
    if (last && last.t === 'thinking' && !last.endedAt) last.s += ev.text || '';
    else segs.push({ t: 'thinking', s: ev.text || '', startedAt: Date.now(), endedAt: 0 });
    _cxStartThinkTicker();
    return true;
  }
  if (ev.kind === 'steps') {
    const parsed = _cxJson(ev.meta, null) ?? _cxJson(ev.text, []);
    cxRenderSteps(Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.steps) ? parsed.steps : []));
    return true;
  }
  if (ev.kind === 'delta' || ev.kind === 'chunk' || ev.kind === 'reply') cxCloseThinking(segs);
  return false;
}
function cxRenderThinking(nodeOrSeg, maybeSeg) {
  if (!maybeSeg) {
    const seg = nodeOrSeg || {}, live = !seg.endedAt, lbl = live ? `Thinking… ${_cxThinkDur(seg)}` : `Thought for ${_cxThinkDur(seg)}`;
    return `<details class="cx-think${live ? ' cx-think-live' : ''}"${live ? ' open' : ''}><summary><span class="cx-think-chev">›</span><span class="cx-think-dot"></span><span class="cx-think-dur" data-start="${seg.startedAt || Date.now()}">${_cxEsc(lbl)}</span></summary><div class="cx-think-body">${_cxEsc(seg.s || '')}</div></details>`;
  }
  const node = nodeOrSeg, seg = maybeSeg, live = !seg.endedAt, lbl = live ? `Thinking… ${_cxThinkDur(seg)}` : `Thought for ${_cxThinkDur(seg)}`;
  let det = node.querySelector(':scope > details.cx-think');
  if (!det) {
    node.innerHTML = cxRenderThinking(seg);
    det = node.querySelector(':scope > details.cx-think');
    det?.querySelector('summary')?.addEventListener('click', () => { det.dataset.userToggle = '1'; });
    return;
  }
  det.classList.toggle('cx-think-live', live);
  if (!live && det.dataset.userToggle !== '1' && det.open) det.open = false;
  const dur = det.querySelector('.cx-think-dur');
  if (dur) { dur.dataset.start = String(seg.startedAt || Date.now()); dur.textContent = lbl; }
  const body = det.querySelector('.cx-think-body');
  if (body && body.textContent !== (seg.s || '')) body.textContent = seg.s || '';
}
function cxRenderSteps(steps) {
  _cxEnsureDom();
  const bar = _cxEl('cx-steps-bar'); if (!bar) return;
  const list = Array.isArray(steps) ? steps.filter(Boolean) : [];
  CX.steps = list;
  if (!list.length) { bar.classList.remove('show'); bar.innerHTML = ''; return; }
  const norm = (st) => {
    const s = String(st || 'pending').toLowerCase();
    return (s === 'completed' || s === 'done' || s === 'ok') ? 'done' : (s === 'in_progress' || s === 'running' || s === 'active') ? 'active' : (s === 'failed' || s === 'error') ? 'failed' : 'pending';
  };
  const ico = { pending: '○', active: '◉', done: '✓', failed: '✕' };
  const done = list.filter((x) => norm(x.status) === 'done').length, pct = Math.round((done / list.length) * 100);
  bar.classList.add('show');
  bar.innerHTML = `<div class="cx-steps-hdr" onclick="CX.stepsCollapsed=!CX.stepsCollapsed;cxRenderSteps(CX.steps)"><div class="row nw" style="gap:6px"><strong class="cx-steps-title">Plan</strong><span class="badge in">${done}/${list.length}</span></div><div class="row nw" style="gap:8px;flex:1;justify-content:flex-end"><div class="cx-steps-prog"><div class="cx-steps-fill" style="width:${pct}%"></div></div><span class="muted">${CX.stepsCollapsed ? '▸' : '▾'}</span></div></div>`
    + (CX.stepsCollapsed ? '' : `<ul class="cx-steps-list">${list.map((st) => { const k = norm(st.status); return `<li class="cx-step cx-step-${k}"><span class="cx-step-ico" aria-hidden="true">${ico[k]}</span><span class="cx-step-txt">${_cxEsc(st.title || st.label || st.name || 'Step')}</span></li>`; }).join('')}</ul>`);
}
function cxStopRunSSE() {
  if (CX.es) { try { CX.es.close(); } catch {} CX.es = null; }
  CX.esRunId = ''; CX.esErrs = 0;
  if (CX.thinkTimer) { clearInterval(CX.thinkTimer); CX.thinkTimer = null; }
  CX.steps = []; CX.stepsCollapsed = false; CX.steers = []; CX.editingSteerSeq = null;
  cxRenderSteps([]);
}
function _cxApplyRunEvent(runId, kind, rawData) {
  if (typeof S === 'undefined' || runId !== S.activeRunId) return;
  let ev = typeof rawData === 'string' ? _cxJson(rawData, null) : (rawData && typeof rawData === 'object' ? rawData : null);
  if (!ev || typeof ev !== 'object') ev = { kind, text: typeof rawData === 'string' ? rawData : '' };
  if (!ev.kind) ev.kind = kind;
  if (Number(ev.seq || 0) > (S.activeRunSeq || 0)) S.activeRunSeq = Number(ev.seq);
  if (ev.kind === 'done' || ev.kind === 'cancelled') {
    cxCloseThinking(S.activeSegs); cxStopRunSSE();
    if (typeof finishActiveStream === 'function') finishActiveStream();
    if (typeof loadThreads === 'function') loadThreads(true);
    return;
  }
  if (ev.kind === 'steer' || ev.kind === 'steers') { cxRefreshSteers(runId); return; }
  if (ev.kind === 'status') {
    const st = _cxEl('stream-st'); if (st) st.textContent = ev.text || ev.kind;
    if (/steer/i.test(String(ev.text || ''))) cxRefreshSteers(runId);
    return;
  }
  if (!cxFoldEvent(S.activeSegs, ev) && typeof foldStreamEvent === 'function') foldStreamEvent(S.activeSegs, ev);
  if (ev.kind === 'tool_start' && typeof ASK_TOOLS !== 'undefined' && ASK_TOOLS.test(_cxJson(ev.meta, {}).name || ev.text || '')) {
    S.askWatch = Date.now(); if (typeof refreshCards === 'function') setTimeout(refreshCards, 250);
  }
  if (ev.kind === 'tool_done') {
    const tid = _cxJson(ev.meta, {}).id;
    if (typeof reactToolDone === 'function' && reactToolDone(S.activeSegs, tid) && typeof refreshReacts === 'function') refreshReacts();
    if (typeof askToolDone === 'function' && askToolDone(S.activeSegs, tid) && typeof refreshCards === 'function') { S.askWatch = 0; refreshCards(); }
  }
  const body = _cxEl('stream-body'), stick = typeof uiIsNearBottom !== 'function' || uiIsNearBottom();
  if (body && S.activeSegs.length && typeof renderStreamSegs === 'function') renderStreamSegs(body, S.activeSegs);
  const msgs = _cxEl('c-msgs');
  if (msgs) { if (stick) msgs.scrollTop = msgs.scrollHeight; else if (typeof uiUpdateJumpBtn === 'function') uiUpdateJumpBtn(); }
}
function cxStartRunSSE(runId) {
  if (!runId) return;
  cxStopRunSSE();
  if (typeof S !== 'undefined' && S.activeRunTimer) { clearInterval(S.activeRunTimer); S.activeRunTimer = null; }
  if (typeof EventSource === 'undefined') {
    if (typeof S !== 'undefined' && typeof pollActiveRun === 'function') S.activeRunTimer = setInterval(pollActiveRun, 250);
    return;
  }
  const after = (typeof S !== 'undefined' && S.activeRunSeq) ? S.activeRunSeq : 0;
  const es = new EventSource(`/api/chat/runs/${encodeURIComponent(runId)}/sse?after=${encodeURIComponent(after)}`);
  CX.es = es; CX.esRunId = runId; CX.esErrs = 0;
  for (const name of ['delta', 'chunk', 'reply', 'thinking', 'steps', 'tool_start', 'tool_done', 'status', 'error', 'done', 'cancelled', 'steer', 'steers']) {
    es.addEventListener(name, (e) => { if (es !== CX.es) return; CX.esErrs = 0; _cxApplyRunEvent(runId, name, e.data); });
  }
  es.onmessage = (e) => { if (es !== CX.es) return; CX.esErrs = 0; _cxApplyRunEvent(runId, 'delta', e.data); };
  es.onerror = () => {
    if (es !== CX.es) return;
    if (typeof S === 'undefined' || runId !== S.activeRunId) { cxStopRunSSE(); return; }
    if (++CX.esErrs >= 3) {
      if (CX.es) { try { CX.es.close(); } catch {} CX.es = null; }
      CX.esRunId = '';
      if (!S.activeRunTimer && typeof pollActiveRun === 'function') S.activeRunTimer = setInterval(pollActiveRun, 250);
    }
  };
  cxRefreshSteers(runId);
}
function _cxRenderSteers(runId) {
  const box = _cxEl('stream-steers'); if (!box) return;
  const list = CX.steers || [];
  if (!list.length) { box.innerHTML = ''; return; }
  box.innerHTML = list.map((st, idx) => {
    const seq = st.seq ?? st.id ?? idx, status = String(st.status || 'queued').toLowerCase();
    const locked = status === 'applied' || status === 'consumed' || status === 'cancelled';
    if (CX.editingSteerSeq === seq && !locked) {
      return `<div class="cx-steer-card editing" data-seq="${_cxEsc(seq)}"><input class="cx-steer-in" id="cx-steer-ed-${_cxEsc(seq)}" value="${_cxEsc(st.content || '')}" onkeydown="if(event.key==='Enter'){event.preventDefault();cxEditSteer(${_cxJa(runId)},${_cxJa(seq)},this.value)}else if(event.key==='Escape'){CX.editingSteerSeq=null;_cxRenderSteers(${_cxJa(runId)})}"><button type="button" class="xs pri" onclick="cxEditSteer(${_cxJa(runId)},${_cxJa(seq)},_cxEl('cx-steer-ed-'+${_cxJa(seq)})?.value)">Save</button><button type="button" class="xs" onclick="CX.editingSteerSeq=null;_cxRenderSteers(${_cxJa(runId)})">Cancel</button></div>`;
    }
    return `<div class="cx-steer-card${locked ? ' done' : ''}" data-seq="${_cxEsc(seq)}"><span class="badge ${locked ? 'ok' : 'wr'}">${_cxEsc(locked ? status : 'queued steer')}</span><span class="cx-steer-txt">${_cxEsc(st.content || '')}</span>${locked ? '' : `<div class="row nw" style="gap:4px"><button type="button" class="xs" onclick="cxEditSteer(${_cxJa(runId)},${_cxJa(seq)})">Edit</button><button type="button" class="xs bad" onclick="cxDeleteSteer(${_cxJa(runId)},${_cxJa(seq)})">Cancel</button></div>`}</div>`;
  }).join('');
}
async function cxRefreshSteers(runId) {
  const rid = runId || (typeof S !== 'undefined' ? S.activeRunId : '');
  if (!rid) { CX.steers = []; _cxRenderSteers(''); return; }
  try {
    const r = await api(`/api/chat/runs/${encodeURIComponent(rid)}/steers`);
    if (typeof S !== 'undefined' && rid !== S.activeRunId) return;
    CX.steers = Array.isArray(r) ? r : (Array.isArray(r?.steers) ? r.steers : []);
    _cxRenderSteers(rid);
  } catch {}
}
async function cxEditSteer(runId, seq, newContent) {
  if (newContent === undefined) {
    CX.editingSteerSeq = seq; _cxRenderSteers(runId);
    const inp = _cxEl('cx-steer-ed-' + seq);
    if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    return;
  }
  const content = String(newContent || '').trim();
  if (!content) { _cxToast('Steer cannot be empty'); return; }
  const r = await api(`/api/chat/runs/${encodeURIComponent(runId)}/steers/${encodeURIComponent(seq)}`, { method: 'PATCH', body: JSON.stringify({ content }) });
  if (r && r.ok === false) { _cxToast(r.error || 'Could not update steer'); return; }
  CX.editingSteerSeq = null; _cxToast('Steer updated'); await cxRefreshSteers(runId);
}
async function cxDeleteSteer(runId, seq) {
  const r = await api(`/api/chat/runs/${encodeURIComponent(runId)}/steers/${encodeURIComponent(seq)}`, { method: 'DELETE' });
  if (r && r.ok === false) { _cxToast(r.error || 'Could not cancel steer'); return; }
  if (CX.editingSteerSeq === seq) CX.editingSteerSeq = null;
  _cxToast('Steer cancelled'); await cxRefreshSteers(runId);
}

// 5. Live @mention Group Channels UI
function _cxUpdateChMention(input) {
  const pos = input.selectionStart ?? input.value.length, before = input.value.slice(0, pos);
  const m = /(^|\s)@([^\s@]*)$/.exec(before);
  if (!m) { CX.mention.start = -1; _cxCloseMenu('cx-ch-mention', CX.mention); return; }
  const q = (m[2] || '').toLowerCase();
  CX.mention.start = pos - m[2].length - 1;
  const agents = (typeof S !== 'undefined' && Array.isArray(S.agents)) ? S.agents : [];
  const all = [{ id: 'all', name: 'all', title: 'Wake every channel member' }, ...agents];
  CX.mention.items = all.filter((a) => !q || String(a.name || '').toLowerCase().includes(q) || String(a.id || '').toLowerCase().includes(q)).slice(0, 12)
    .map((a) => ({ name: a.name, label: `@${a.name}`, desc: a.title || a.provider || '' }));
  CX.mention.idx = 0; _cxRenderMenu('cx-ch-mention', CX.mention, '_cxPickChMention');
}
function _cxPickChMention(idx) {
  const it = CX.mention.items[idx], input = _cxEl('ch-in');
  if (!it || !input || CX.mention.start < 0) return;
  const pos = input.selectionStart ?? input.value.length, token = `@${it.name} `;
  input.value = input.value.slice(0, CX.mention.start) + token + input.value.slice(pos);
  const next = CX.mention.start + token.length;
  CX.mention.start = -1; _cxCloseMenu('cx-ch-mention', CX.mention);
  input.focus(); input.setSelectionRange(next, next);
}
function cxWireChannelMentions() {
  _cxEnsureChannelDom();
  const input = _cxEl('ch-in'), row = input?.closest('.row');
  if (!input || !row || input._cxMentionWired) return;
  input._cxMentionWired = true;
  input.addEventListener('input', () => _cxUpdateChMention(input));
  input.addEventListener('click', () => _cxUpdateChMention(input));
  input.addEventListener('blur', () => setTimeout(() => { CX.mention.start = -1; _cxCloseMenu('cx-ch-mention', CX.mention); }, 140));
  row.addEventListener('keydown', (e) => _cxMenuKey(e, input, 'cx-ch-mention', CX.mention, '_cxPickChMention'), true);
}
function _cxStopChannelWakes() {
  if (CX.chWakeTimer) { clearInterval(CX.chWakeTimer); CX.chWakeTimer = null; }
  CX.chWakeCid = '';
  const bar = _cxEl('cx-ch-wakes'); if (bar) { bar.classList.remove('show'); bar.innerHTML = ''; }
}
function _cxRenderWakes(wakes) {
  _cxEnsureChannelDom();
  const bar = _cxEl('cx-ch-wakes'); if (!bar) return;
  const running = (wakes || []).filter((w) => ['running', 'queued'].includes(String(w?.status || 'running').toLowerCase()));
  if (!running.length) { bar.classList.remove('show'); bar.innerHTML = ''; return; }
  const agents = (typeof S !== 'undefined' && Array.isArray(S.agents)) ? S.agents : [];
  const names = [...new Set(running.map((w) => (typeof w === 'string'
    ? (agents.find((a) => a.id === w)?.name || w)
    : (w.agent_name || agents.find((a) => a.id === w.agent_id)?.name || w.agent_id || 'Agent'))))];
  const label = names.length === 1 ? `${names[0]} is replying…` : names.length === 2 ? `${names[0]} and ${names[1]} are replying…` : `${names.slice(0, 2).join(', ')} +${names.length - 2} are replying…`;
  bar.classList.add('show');
  bar.innerHTML = `<span class="cx-wake-dots" aria-hidden="true"><span></span><span></span><span></span></span><span>${_cxEsc(label)}</span>`;
}
function cxPollChannelWakes(channelId, initialWoken) {
  const cid = channelId || (typeof S !== 'undefined' ? S.curChannel : '');
  if (!cid) { _cxStopChannelWakes(); return; }
  if (CX.chWakeTimer && CX.chWakeCid !== cid) _cxStopChannelWakes();
  CX.chWakeCid = cid;
  if (Array.isArray(initialWoken) && initialWoken.length) {
    _cxRenderWakes(initialWoken.map((w) => (typeof w === 'string' ? { agent_id: w, status: 'running' } : { ...w, status: w.status || 'running' })));
  }
  const tick = async () => {
    if (typeof S !== 'undefined' && S.curChannel !== cid) { _cxStopChannelWakes(); return; }
    if (document.hidden) return;
    try {
      const [wRes, msgs] = await Promise.all([api(`/api/channels/${encodeURIComponent(cid)}/wakes`), api(`/api/channels/${encodeURIComponent(cid)}/messages`)]);
      if (typeof S !== 'undefined' && S.curChannel !== cid) return;
      const wakes = Array.isArray(wRes) ? wRes : (Array.isArray(wRes?.wakes) ? wRes.wakes : []);
      const running = wakes.filter((w) => ['running', 'queued'].includes(String(w?.status || '').toLowerCase()));
      if (Array.isArray(msgs)) {
        const last = msgs[msgs.length - 1], sig = `${msgs.length}:${last?.id || ''}:${String(last?.body || '').length}`;
        if (sig !== CX.chLastSig) {
          CX.chLastSig = sig;
          const box = _cxEl('ch-msgs');
          if (box) {
            const stick = box.scrollHeight - box.scrollTop - box.clientHeight < 90;
            const md = (t) => (typeof renderMarkdown === 'function' ? renderMarkdown(t) : `<div class="utext">${_cxEsc(t)}</div>`);
            box.innerHTML = msgs.length
              ? msgs.map((m) => `<div class="msg ${m.author === 'founder' ? 'user' : ''}"><div class="meta"><strong>${_cxEsc(m.author)}</strong><span>${_cxEsc(_cxFmtT(m.created_ms))}</span></div>${md(m.body)}</div>`).join('')
              : '<div class="muted">No messages in this channel yet.</div>';
            if (stick) box.scrollTop = box.scrollHeight;
          }
        }
      }
      _cxRenderWakes(running);
      if (!running.length) _cxStopChannelWakes();
    } catch { _cxStopChannelWakes(); }
  };
  if (CX.chWakeTimer) clearInterval(CX.chWakeTimer);
  CX.chWakeTimer = setInterval(tick, 1200);
  if (!Array.isArray(initialWoken) || !initialWoken.length) tick();
}
async function cxOpenChannelSettings(forceClose) {
  _cxEnsureChannelDom();
  const panel = _cxEl('cx-ch-settings'), cid = typeof S !== 'undefined' ? S.curChannel : '';
  if (!panel) return;
  if (forceClose === false || (CX.chSettingsOpen && forceClose !== true) || !cid) {
    CX.chSettingsOpen = false; panel.classList.remove('open'); panel.innerHTML = ''; return;
  }
  CX.chSettingsOpen = true; panel.classList.add('open'); panel.innerHTML = '<div class="muted">Loading channel settings…</div>';
  const ch = (typeof S !== 'undefined' ? S.channels || [] : []).find((c) => c.id === cid) || {};
  let meta = {};
  try { const r = await api(`/api/channels/${encodeURIComponent(cid)}/meta`); if (r && r.ok !== false) meta = r; } catch {}
  if (!CX.chSettingsOpen || (typeof S !== 'undefined' && S.curChannel !== cid)) return;
  const membersCsv = Array.isArray(meta.members) ? meta.members.join(', ') : (meta.members_csv ?? ch.members_csv ?? '');
  const curSet = new Set(String(membersCsv).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
  const agents = (typeof S !== 'undefined' && Array.isArray(S.agents)) ? S.agents : [];
  const chips = agents.map((a) => {
    const on = curSet.has(String(a.id).toLowerCase()) || curSet.has(String(a.name).toLowerCase());
    return `<button type="button" class="xs cx-mem-chip${on ? ' on' : ''}" onclick="_cxToggleChMember(this,${_cxJa(a.name)})">${on ? '✓ ' : '+ '}${_cxEsc(a.name)}</button>`;
  }).join('');
  panel.innerHTML = `<div class="col" style="gap:8px"><div class="row sp"><strong>Channel settings</strong><button type="button" class="xs" onclick="cxOpenChannelSettings(false)">Close</button></div><label class="cx-fld"><span>Members (CSV)</span><input id="cx-ch-mem" value="${_cxEsc(membersCsv)}" placeholder="founder, builder, ops"></label>${chips ? `<div class="row" style="gap:5px">${chips}</div>` : ''}<label class="cx-fld"><span>Channel instructions</span><textarea id="cx-ch-inst" rows="3" placeholder="Shared guidance for agents replying in this channel…">${_cxEsc(meta.instructions || ch.instructions || '')}</textarea></label><div class="row sp"><span class="muted">Use @AgentName or @all in messages to wake agents.</span><button type="button" class="sm pri" onclick="cxSaveChannelSettings(${_cxJa(cid)})">Save settings</button></div></div>`;
}
function _cxToggleChMember(btn, name) {
  const inp = _cxEl('cx-ch-mem'); if (!inp) return;
  const list = inp.value.split(',').map((s) => s.trim()).filter(Boolean);
  const idx = list.findIndex((x) => x.toLowerCase() === name.toLowerCase());
  if (idx >= 0) { list.splice(idx, 1); btn.classList.remove('on'); btn.textContent = '+ ' + name; }
  else { list.push(name); btn.classList.add('on'); btn.textContent = '✓ ' + name; }
  inp.value = list.join(', ');
}
async function cxSaveChannelSettings(cid) {
  const members = (_cxEl('cx-ch-mem')?.value || '').split(',').map((s) => s.trim()).filter(Boolean);
  const members_csv = members.join(', '), instructions = _cxEl('cx-ch-inst')?.value || '';
  const r = await api(`/api/channels/${encodeURIComponent(cid)}`, { method: 'PATCH', body: JSON.stringify({ members, members_csv, instructions }) });
  if (r && r.ok === false) { _cxToast(r.error || 'Could not save channel settings'); return; }
  const ch = (typeof S !== 'undefined' ? S.channels || [] : []).find((c) => c.id === cid);
  if (ch) { ch.members_csv = members_csv; ch.instructions = instructions; }
  const lbl = _cxEl('ch-members'); if (lbl) lbl.textContent = members_csv ? 'members: ' + members_csv : '';
  cxOpenChannelSettings(false); _cxToast('Channel settings saved');
}

// Safe self-initialization & cleanup
function cxBoot() {
  _cxEnsureDom(); cxWireSlash(); cxWireChannelMentions();
  window.addEventListener('pagehide', () => { cxStopRunSSE(); _cxStopChannelWakes(); });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', cxBoot); else cxBoot();
