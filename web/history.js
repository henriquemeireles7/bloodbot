// BloodBot Cross-Chat History Search & Paginated Reader (Zero-XSS, Light/Dark)
'use strict';

const HIST = {
  open: false,
  q: '',
  agentId: '',
  items: [],
  total: 0,
  offset: 0,
  loading: false,
  selThreadId: '',
  reader: null,
  readerMsgs: [],
  earlierRemaining: 0,
  loadedOffset: 0,
  readerLoading: false,
  _deb: null,
  _reqSeq: 0,
  _readSeq: 0,
};

function histAgentById(id) {
  return (S.agents || []).find((a) => a.id === id) || null;
}

// Escape every slice before wrapping matched tokens in <mark> (zero XSS).
function histHighlight(raw, query) {
  const txt = String(raw || '');
  const q = String(query || '').trim();
  if (!txt || !q) return esc(txt);
  const toks = q.split(/\s+/).map((t) => t.replace(/^["']+|["']+$/g, '')).filter((t) => t.length >= 2).slice(0, 6);
  if (!toks.length) return esc(txt);
  const re = new RegExp('(' + toks.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'ig');
  const parts = txt.split(re);
  let out = '';
  for (let i = 0; i < parts.length; i++) {
    out += (i % 2 === 1) ? `<mark class="hist-mark">${esc(parts[i])}</mark>` : esc(parts[i]);
  }
  return out;
}

function histPopulateAgents() {
  const sel = el('hist-ag');
  if (!sel) return;
  const cur = HIST.agentId || '';
  sel.innerHTML = '<option value="">All agents</option>' +
    (S.agents || []).map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');
  sel.value = cur;
}

function histOpen(initialQuery) {
  const bg = el('hist-bg');
  if (!bg) return;
  HIST.open = true;
  bg.classList.add('on');
  el('hist-box')?.classList.remove('reading');
  histPopulateAgents();
  const inp = el('hist-q');
  if (typeof initialQuery === 'string') {
    HIST.q = initialQuery;
    if (inp) inp.value = initialQuery;
  } else if (inp) {
    inp.value = HIST.q;
  }
  histSearch(false);
  setTimeout(() => inp?.focus(), 20);
}

function histClose() {
  HIST.open = false;
  el('hist-bg')?.classList.remove('on');
  el('hist-box')?.classList.remove('reading');
}

function histBackToList() {
  el('hist-box')?.classList.remove('reading');
}

function histOnQueryInput(val) {
  HIST.q = val || '';
  clearTimeout(HIST._deb);
  HIST._deb = setTimeout(() => histSearch(false), 180);
}

function histOnAgentChange(val) {
  HIST.agentId = val || '';
  histSearch(false);
}

async function histSearch(append) {
  const seq = ++HIST._reqSeq;
  HIST.loading = true;
  const offset = append ? HIST.items.length : 0;
  const list = el('hist-list');
  if (!append && list) list.innerHTML = '<div class="muted hist-empty">Searching chats…</div>';
  const params = new URLSearchParams();
  params.set('q', HIST.q.trim());
  params.set('limit', '25');
  if (HIST.agentId) params.set('agent_id', HIST.agentId);
  if (offset > 0) params.set('offset', String(offset));
  const res = await api('/api/history/search?' + params.toString()).catch(() => null);
  if (seq !== HIST._reqSeq) return;
  HIST.loading = false;
  if (!res || res.ok === false || !Array.isArray(res.items)) {
    if (list) list.innerHTML = `<div class="muted hist-empty">${esc(res?.error || 'Could not load chat history.')}</div>`;
    return;
  }
  HIST.total = Number(res.total || 0);
  HIST.offset = offset;
  HIST.items = append ? [...HIST.items, ...res.items] : res.items;
  histRenderList();
}

function histRenderList() {
  const list = el('hist-list'), cnt = el('hist-cnt');
  if (cnt) {
    const mode = HIST.q.trim() ? 'match' : 'recent';
    cnt.textContent = `${HIST.total} ${mode}${HIST.total === 1 ? '' : (mode === 'match' ? 'es' : 's')}`;
  }
  if (!list) return;
  if (!HIST.items.length) {
    list.innerHTML = `<div class="muted hist-empty">${HIST.q.trim() ? 'No matching messages or threads.' : 'No chat history yet.'}</div>`;
    return;
  }
  const relFn = typeof uiFmtRelTime === 'function' ? uiFmtRelTime : fmtT;
  let html = HIST.items.map((it) => {
    const ag = histAgentById(it.agent_id);
    const agName = ag ? ag.name : (it.agent_id || 'agent');
    const av = ag && typeof uiAvatarSvg === 'function' ? uiAvatarSvg(ag, 20) : '';
    const on = it.thread_id === HIST.selThreadId ? ' on' : '';
    const countBadge = it.match_count > 0
      ? `<span class="badge in">${it.match_count} match${it.match_count === 1 ? '' : 'es'}</span>`
      : `<span class="badge">${it.message_count || 0} msg${it.message_count === 1 ? '' : 's'}</span>`;
    const taskBadge = it.task_id ? `<span class="badge wr" title="Task ${esc(it.task_id)}">task</span>` : '';
    const snip = it.snippet || it.last_message_preview || '';
    const ts = relFn(it.last_message_ms || it.updated_ms || it.created_ms);
    return `<button type="button" class="hist-item${on}" data-htid="${esc(it.thread_id)}" onclick="histOpenThread(${ja(it.thread_id)},${ja(it.agent_id)})">
      <div class="row sp nw" style="gap:6px;width:100%">
        <span class="hist-ag">${av}<span>${esc(agName)}</span></span>
        <span class="row nw" style="gap:4px">${taskBadge}${countBadge}<span class="muted" style="font-size:11px">${esc(ts)}</span></span>
      </div>
      <div class="hist-title">${histHighlight(it.title || 'Untitled chat', HIST.q)}</div>
      ${snip ? `<div class="hist-snip">${histHighlight(snip, HIST.q)}</div>` : ''}
    </button>`;
  }).join('');
  if (HIST.items.length < HIST.total) {
    html += `<button type="button" class="sm hist-more" onclick="histSearch(true)">Load more (${HIST.total - HIST.items.length} remaining)</button>`;
  }
  list.innerHTML = html;
}

function histFormatMsg(m, ag) {
  const tFn = typeof uiFmtChatTime === 'function' ? uiFmtChatTime : fmtT;
  const who = m.role === 'user' ? 'You' : m.role === 'system' ? 'System' : (ag ? ag.name : (m.role || 'Agent'));
  let body = '';
  if (typeof splitAtts === 'function') {
    const { text, files } = splitAtts(m.content || '');
    const clean = files.length && text === (typeof ATT_DEFAULT_PROMPT !== 'undefined' ? ATT_DEFAULT_PROMPT : '') ? '' : text;
    if (m.role === 'user') {
      body = (clean ? `<div class="utext">${histHighlight(clean, HIST.q)}</div>` : '') + (typeof attChips === 'function' ? attChips(files) : '');
    } else {
      body = (typeof renderMarkdown === 'function' ? renderMarkdown(clean) : `<div class="utext">${esc(clean)}</div>`) + (typeof attChips === 'function' ? attChips(files) : '');
    }
  } else {
    body = `<div class="utext">${esc(m.content || '')}</div>`;
  }
  return `<div class="hist-msg${m.role === 'user' ? ' user' : ''}" data-hmid="${esc(m.id)}">
    <div class="meta"><strong>${esc(who)}</strong><span>${esc(tFn(m.created_ms))}</span></div>
    ${body}
  </div>`;
}

async function histFetchPage(tid, opts) {
  const p = new URLSearchParams();
  p.set('limit', String(opts.limit || 50));
  if (opts.offset > 0) p.set('offset', String(opts.offset));
  if (opts.beforeMs > 0) p.set('before_ms', String(opts.beforeMs));
  return api(`/api/history/${encodeURIComponent(tid)}?${p.toString()}`).catch(() => null);
}

async function histOpenThread(threadId, agentId) {
  if (!threadId) return;
  const seq = ++HIST._readSeq;
  HIST.selThreadId = threadId;
  HIST.readerLoading = true;
  el('hist-box')?.classList.add('reading');
  histRenderList();
  const pane = el('hist-reader');
  if (pane) pane.innerHTML = '<div class="muted hist-empty">Loading messages…</div>';

  let res = await histFetchPage(threadId, { limit: 50, offset: 0, beforeMs: 0 });
  if (seq !== HIST._readSeq) return;
  if (!res || res.ok === false || !res.thread) {
    HIST.readerLoading = false;
    if (pane) pane.innerHTML = `<div class="muted hist-empty">${esc(res?.error || 'Could not load thread.')}</div>`;
    return;
  }
  let loadedOffset = 0;
  const total = Number(res.total || 0);
  if (total > 50) {
    loadedOffset = Math.max(0, total - 50);
    const tail = await histFetchPage(threadId, { limit: 50, offset: loadedOffset, beforeMs: 0 });
    if (seq !== HIST._readSeq) return;
    if (tail && Array.isArray(tail.messages) && tail.messages.length) res = tail;
    else loadedOffset = 0;
  }
  HIST.readerLoading = false;
  HIST.reader = res;
  HIST.readerMsgs = Array.isArray(res.messages) ? res.messages : [];
  HIST.loadedOffset = loadedOffset;
  HIST.earlierRemaining = Math.max(0, total - HIST.readerMsgs.length);
  if (!HIST.reader.thread.agent_id && agentId) HIST.reader.thread.agent_id = agentId;
  histRenderReader(true);
}

async function histLoadEarlier() {
  if (HIST.readerLoading || !HIST.reader || !HIST.reader.thread || HIST.earlierRemaining <= 0) return;
  const tid = HIST.reader.thread.id;
  const seq = ++HIST._readSeq;
  HIST.readerLoading = true;
  const btn = el('hist-earlier-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'Loading earlier…'; }

  const oldest = HIST.readerMsgs[0];
  const beforeMs = Number(oldest?.created_ms || 0);
  let batch = [];
  let nextOffset = HIST.loadedOffset;

  if (beforeMs > 0) {
    let res = await histFetchPage(tid, { limit: 50, offset: 0, beforeMs });
    if (seq !== HIST._readSeq) return;
    if (res && Array.isArray(res.messages)) {
      const remBefore = Number(res.total || 0);
      if (remBefore > 50) {
        const off = Math.max(0, remBefore - 50);
        const tail = await histFetchPage(tid, { limit: 50, offset: off, beforeMs });
        if (seq !== HIST._readSeq) return;
        if (tail && Array.isArray(tail.messages) && tail.messages.length) res = tail;
      }
      batch = res.messages;
      nextOffset = Math.max(0, HIST.loadedOffset - batch.length);
    }
  }
  if (!batch.length && HIST.loadedOffset > 0) {
    const take = Math.min(50, HIST.loadedOffset);
    nextOffset = Math.max(0, HIST.loadedOffset - take);
    const res = await histFetchPage(tid, { limit: take, offset: nextOffset, beforeMs: 0 });
    if (seq !== HIST._readSeq) return;
    if (res && Array.isArray(res.messages)) batch = res.messages;
  }

  HIST.readerLoading = false;
  const seen = new Set(HIST.readerMsgs.map((m) => m.id));
  const fresh = batch.filter((m) => !seen.has(m.id));
  const box = el('hist-msgs');
  const prevHeight = box ? box.scrollHeight : 0;
  HIST.readerMsgs = [...fresh, ...HIST.readerMsgs];
  HIST.loadedOffset = fresh.length ? nextOffset : 0;
  HIST.earlierRemaining = fresh.length ? Math.max(0, Number(HIST.reader.total || 0) - HIST.readerMsgs.length) : 0;
  histRenderReader(false);
  const newBox = el('hist-msgs');
  if (newBox && prevHeight) newBox.scrollTop = Math.max(0, newBox.scrollHeight - prevHeight);
}

function histRenderReader(scrollBottom) {
  const pane = el('hist-reader');
  if (!pane) return;
  const r = HIST.reader;
  if (!r || !r.thread) {
    pane.innerHTML = '<div class="muted hist-empty">Select a conversation on the left to read it here.</div>';
    return;
  }
  const th = r.thread;
  const ag = histAgentById(th.agent_id);
  const agName = ag ? ag.name : (th.agent_id || 'agent');
  const av = ag && typeof uiAvatarSvg === 'function' ? uiAvatarSvg(ag, 20) : '';
  const total = Number(r.total || HIST.readerMsgs.length);
  const earlierBtn = HIST.earlierRemaining > 0
    ? `<button type="button" class="sm hist-earlier" id="hist-earlier-btn" onclick="histLoadEarlier()">↑ Load earlier messages (${HIST.earlierRemaining} more)</button>`
    : '';
  pane.innerHTML = `<div class="hist-rhdr">
      <div class="row nw" style="gap:6px;min-width:0;flex:1">
        <button type="button" class="xs hist-back-btn" onclick="histBackToList()">← Results</button>
        <div class="col" style="gap:2px;min-width:0">
          <div class="row" style="gap:6px"><strong class="hist-rtitle">${esc(th.title || th.id)}</strong>${r.task_id ? `<span class="badge wr">${esc(r.task_id)}</span>` : ''}</div>
          <div class="row muted" style="gap:6px;font-size:11.5px"><span class="hist-ag">${av}<span>${esc(agName)}</span></span><span>· ${HIST.readerMsgs.length} of ${total} messages</span></div>
        </div>
      </div>
      <button type="button" class="sm pri" onclick="histOpenInChat(${ja(th.id)},${ja(th.agent_id)})">Open in Chat →</button>
    </div>
    <div class="hist-msgs" id="hist-msgs">
      ${earlierBtn}
      ${HIST.readerMsgs.length ? HIST.readerMsgs.map((m) => histFormatMsg(m, ag)).join('') : '<div class="muted hist-empty">No messages in this thread yet.</div>'}
    </div>`;
  if (scrollBottom) {
    const mbox = el('hist-msgs');
    if (mbox) mbox.scrollTop = mbox.scrollHeight;
  }
}

function histOpenInChat(tid, aid) {
  histClose();
  if (typeof jumpThread === 'function') jumpThread(tid, aid);
}

// Integrate into Cmd+K command palette (without editing web/ux.js) + Cmd+Shift+F shortcut.
function histWire() {
  if (typeof window.uiBuildCmdKItems === 'function' && !window.uiBuildCmdKItems._histWrapped) {
    const orig = window.uiBuildCmdKItems;
    const wrapped = function (q) {
      const items = orig(q);
      const needle = String(q || '').trim();
      const act = {
        group: 'History',
        label: needle ? `Search chat history for "${needle}"` : 'Search chat history',
        sub: '⌘⇧F · all agents & threads',
        icon: '<span class="cmdk-glyph">⌕</span>',
        run: () => histOpen(needle),
      };
      return needle ? [act, ...items] : [...items, act];
    };
    wrapped._histWrapped = true;
    window.uiBuildCmdKItems = wrapped;
  }
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      if (HIST.open) histClose(); else histOpen();
    } else if (e.key === 'Escape' && HIST.open) {
      e.preventDefault();
      histClose();
    }
  });
}

window.addEventListener('DOMContentLoaded', histWire);
