// BloodBot Rakazo-Inspired Calm UX:
// - Side Chats (/btw) drawer with server-persisted drafts
// - Single Chats / Activity view toggle (replaces chat list cleanly)
// - Enhanced Cmd+K palette (chats, agents, living pages, routines, settings)
// - Table-Backed Living Pages viewer, revisions, comments, private notes & live refresh
// - Calm Composer default (tucked model picker with persisted per-device toggle)
'use strict';

const RK = {
  sideMode: 'chats',
  actKind: '',
  actItems: [],
  scOpen: false,
  scAnchor: '',
  scList: [],
  scActiveId: '',
  scMsgs: [],
  scEpoch: 0, scThread: '', scSaving: Promise.resolve(), scSending: false,
  pages: [],
  routines: [],
  curPage: null,
  pageRevs: [],
  pageComments: [],
  pageNotes: { notes_text: '', checks: {} },
  pageRefresh: null,
  pageTab: 'records',
  pageTimer: null,
  pageFormOpen: false,
  showComposerModel: localStorage.getItem('bb_show_composer_model') === '1',
};

const _rkEl = (id) => document.getElementById(id);
const _rkEsc = (s) => (typeof esc === 'function' ? esc(s) : String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
const _rkJa = (v) => (typeof ja === 'function' ? ja(v) : _rkEsc(JSON.stringify(String(v ?? ''))));
const _rkToast = (m) => { if (typeof toast === 'function') toast(m); };
const _rkTime = (ms) => (typeof uiFmtRelTime === 'function' ? uiFmtRelTime(ms) : (ms ? new Date(ms).toLocaleTimeString() : ''));
const _rkJson = (raw, fb) => { if (raw && typeof raw === 'object') return raw; try { return raw ? JSON.parse(raw) : fb; } catch { return fb; } };

// ---------------------------------------------------------------------------
// 1. Calm Composer Default (Persisted Per-Device Opt-In Toggle)
// ---------------------------------------------------------------------------

function rkApplyComposerMode() {
  document.body.classList.toggle('rk-calm-composer', !RK.showComposerModel);
  const cb = _rkEl('rk-opt-model-bar');
  if (cb) cb.checked = !!RK.showComposerModel;
}

function rkToggleComposerModelBar(on) {
  RK.showComposerModel = !!on;
  try { localStorage.setItem('bb_show_composer_model', RK.showComposerModel ? '1' : '0'); } catch {}
  rkApplyComposerMode();
  _rkToast(RK.showComposerModel ? 'Model picker shown in composer' : 'Calm composer enabled');
}

function rkMountInspectorToggle() {
  const host = _rkEl('in-effort')?.closest('.insp-group');
  if (!host || _rkEl('rk-opt-model-bar')) return;
  const row = document.createElement('div');
  row.className = 'insp-row';
  row.innerHTML = '<span class="insp-row-l"><span>Show model picker in composer</span></span>'
    + `<label class="switch"><input type="checkbox" id="rk-opt-model-bar"${RK.showComposerModel ? ' checked' : ''} onchange="rkToggleComposerModelBar(this.checked)"><span class="switch-track"></span></label>`;
  host.appendChild(row);
}

// ---------------------------------------------------------------------------
// 2. Single Chats / Activity View Toggle (Replaces Chat List Cleanly)
// ---------------------------------------------------------------------------

function rkMountActivityToggle() {
  const bar = document.querySelector('#side .ag-filter-bar');
  const side = _rkEl('side');
  if (!bar || !side || _rkEl('rk-seg')) return;
  const seg = document.createElement('div');
  seg.id = 'rk-seg';
  seg.className = 'rk-seg';
  seg.setAttribute('role', 'tablist');
  seg.innerHTML = '<button type="button" role="tab" id="rk-tab-chats" class="on" aria-selected="true" onclick="rkSetSideMode(\'chats\')">Chats</button>'
    + '<button type="button" role="tab" id="rk-tab-act" aria-selected="false" onclick="rkSetSideMode(\'activity\')">Activity</button>';
  const tabs = bar.querySelector('.ag-tabs');
  if (tabs) tabs.parentNode.insertBefore(seg, tabs); else bar.prepend(seg);

  const pane = document.createElement('div');
  pane.id = 'rk-act-pane';
  pane.className = 'rk-act-pane';
  pane.innerHTML = '<div class="rk-act-filters" id="rk-act-filters">'
    + '<button type="button" class="on" data-k="" onclick="rkSetActKind(\'\')">All</button>'
    + '<button type="button" data-k="run" onclick="rkSetActKind(\'run\')">Runs</button>'
    + '<button type="button" data-k="approval" onclick="rkSetActKind(\'approval\')">Needs you</button>'
    + '<button type="button" data-k="routine" onclick="rkSetActKind(\'routine\')">Routines</button>'
    + '<button type="button" data-k="thread" onclick="rkSetActKind(\'thread\')">Chats</button>'
    + '</div><div class="rk-act-list" id="rk-act-list"><div class="muted" style="padding:12px">Loading activity…</div></div>';
  side.appendChild(pane);
}

function rkSetSideMode(mode) {
  RK.sideMode = mode === 'activity' ? 'activity' : 'chats';
  const isAct = RK.sideMode === 'activity';
  _rkEl('rk-tab-chats')?.classList.toggle('on', !isAct);
  _rkEl('rk-tab-chats')?.setAttribute('aria-selected', String(!isAct));
  _rkEl('rk-tab-act')?.classList.toggle('on', isAct);
  _rkEl('rk-tab-act')?.setAttribute('aria-selected', String(isAct));
  const agList = _rkEl('c-agents');
  const agTabs = document.querySelector('#side .ag-tabs');
  if (agList) agList.style.display = isAct ? 'none' : '';
  if (agTabs) agTabs.style.display = isAct ? 'none' : '';
  _rkEl('rk-act-pane')?.classList.toggle('on', isAct);
  if (isAct) rkLoadActivity();
}

function rkSetActKind(kind) {
  RK.actKind = kind || '';
  document.querySelectorAll('#rk-act-filters button').forEach((b) => b.classList.toggle('on', b.dataset.k === RK.actKind));
  rkLoadActivity();
}

async function rkLoadActivity() {
  const box = _rkEl('rk-act-list');
  if (!box) return;
  const q = RK.actKind ? `?limit=50&kind=${encodeURIComponent(RK.actKind)}` : '?limit=50';
  const rows = await api(`/api/activity${q}`).catch(() => []);
  RK.actItems = Array.isArray(rows) ? rows : [];
  if (!RK.actItems.length) {
    box.innerHTML = '<div class="muted" style="padding:14px 8px;text-align:center">No recent activity yet.</div>';
    return;
  }
  const kindLbl = { run: 'Run', approval: 'Needs you', routine: 'Routine', thread: 'Chat' };
  box.innerHTML = RK.actItems.map((it, idx) => {
    const cls = it.status === 'pending' ? 'wr' : (it.status === 'failed' || it.status === 'error') ? 'red' : (it.status === 'completed' || it.status === 'ok') ? 'ok' : '';
    return `<button type="button" class="rk-act-item" onclick="rkOpenActivity(${idx})">`
      + `<div class="rk-act-top"><span class="rk-act-title">${_rkEsc(it.title || 'Update')}</span><span class="badge ${cls}">${_rkEsc(kindLbl[it.kind] || it.kind)}</span></div>`
      + `<div class="rk-act-sub">${_rkEsc(it.subtitle || '')}</div>`
      + `<div class="rk-act-meta"><span>${_rkEsc(it.agent_name || 'Workspace')}</span><span>${_rkEsc(_rkTime(it.ts_ms))}</span></div>`
      + '</button>';
  }).join('');
}

function rkOpenActivity(idx) {
  const it = RK.actItems[idx];
  if (!it) return;
  if (it.kind === 'routine') { go('routines'); return; }
  if (it.thread_id && typeof jumpThread === 'function') { jumpThread(it.thread_id, it.agent_id || ''); return; }
  if (it.agent_id && typeof pickAgent === 'function') { go('chat'); pickAgent(it.agent_id); return; }
  if (it.kind === 'approval') go('mission');
}

// ---------------------------------------------------------------------------
// 3. Side Chats (/btw) Slide-Over Drawer + Persisted Draft Recovery
// ---------------------------------------------------------------------------

function rkMountSideDrawer() {
  if (_rkEl('rk-drawer-bg')) return;
  const bg = document.createElement('div');
  bg.id = 'rk-drawer-bg';
  bg.className = 'rk-drawer-bg';
  bg.setAttribute('role', 'dialog');
  bg.setAttribute('aria-modal', 'true');
  bg.setAttribute('aria-label', 'Side chat');
  bg.onclick = (e) => { if (e.target === bg) rkCloseSideChat(); };
  bg.innerHTML = '<div class="rk-drawer">'
    + '<div class="rk-drawer-hdr">'
    + '<div class="rk-drawer-title"><strong id="rk-sc-title">Side chat</strong><span class="muted" id="rk-sc-sub">Keep tangents out of your main thread</span></div>'
    + '<div class="row nw"><button type="button" class="xs" onclick="rkStartNewSideChat()">+ New</button><button type="button" class="xs bad" id="rk-sc-del" style="display:none" onclick="rkDeleteActiveSideChat()">Delete</button><button type="button" class="icon-btn" onclick="rkCloseSideChat()" aria-label="Close side chat">×</button></div>'
    + '</div>'
    + '<div class="rk-drawer-tabs" id="rk-sc-tabs"></div>'
    + '<div class="rk-drawer-msgs" id="rk-sc-msgs"></div>'
    + '<div class="rk-drawer-comp">'
    + '<div class="row nw"><textarea id="rk-sc-in" rows="2" placeholder="Ask a quick side question (/btw)…" oninput="rkOnSideDraftInput()" onkeydown="if(event.key===\'Enter\'&&!event.shiftKey){event.preventDefault();rkSendSideMessage()}"></textarea><button type="button" class="pri sm" onclick="rkSendSideMessage()">Send</button></div>'
    + '<div class="rk-draft-hint" id="rk-sc-draft-hint"></div>'
    + '</div></div>';
  document.body.appendChild(bg);
}

async function rkOpenSideChat(anchorMsgId, initialQuestion) {
  rkMountSideDrawer();
  const tid = typeof S !== 'undefined' ? S.curThread : '';
  if (!tid) { _rkToast('Open or start a chat thread first'); return; }
  const epoch = ++RK.scEpoch;
  RK.scStream?.close();
  RK.scStream = null;
  RK.scThread = tid;
  RK.scOpen = true;
  RK.scActiveId = '';
  RK.scList = [];
  RK.scMsgs = [];
  rkRenderSideDrawer();
  const inp = _rkEl('rk-sc-in');
  inp.value = '';
  inp.disabled = true;
  _rkEl('rk-sc-draft-hint').textContent = 'Loading…';
  await RK.scSaving;
  if (epoch !== RK.scEpoch) return;
  RK.scAnchor = String(anchorMsgId || '');
  _rkEl('rk-drawer-bg')?.classList.add('on');
  _rkEl('rk-sc-sub').textContent = RK.scAnchor ? 'Anchored to selected message' : 'Thread side chat (/btw)';

  const q = RK.scAnchor ? `?anchor_message_id=${encodeURIComponent(RK.scAnchor)}` : '';
  const [list, draft] = await Promise.all([
    api(`/api/threads/${encodeURIComponent(tid)}/side-chats${q}`).catch(() => []),
    api(`/api/threads/${encodeURIComponent(tid)}/side-chat-draft${q}`).catch(() => ({ content: '' })),
  ]);
  if (epoch !== RK.scEpoch) return;
  RK.scList = (Array.isArray(list) ? list : []).filter(sc => sc.anchor_message_id === RK.scAnchor);
  inp.disabled = false;
  inp.value = initialQuestion || draft?.content || '';
  _rkEl('rk-sc-draft-hint').textContent = !initialQuestion && inp.value ? 'Recovered unsent draft' : '';
  inp.focus();
  if (initialQuestion) return rkSendSideMessage();
  if (RK.scList.length) await rkLoadSideMessages(RK.scList[0].id);
  else rkRenderSideDrawer();
}

function rkCloseSideChat() {
  ++RK.scEpoch;
  RK.scStream?.close();
  RK.scOpen = false;
  _rkEl('rk-drawer-bg')?.classList.remove('on');
}

function rkStartNewSideChat() {
  if (RK.scSending) return;
  RK.scStream?.close();
  _rkEl('rk-sc-in').disabled = false;
  _rkEl('rk-sc-draft-hint').textContent = '';
  RK.scActiveId = '';
  RK.scMsgs = [];
  rkRenderSideDrawer();
  _rkEl('rk-sc-in')?.focus();
}

async function rkLoadSideMessages(scId) {
  if (RK.scSending || !RK.scList.some(sc => sc.id === scId)) return;
  if (scId !== RK.scActiveId) RK.scMsgs = [];
  RK.scStream?.close();
  RK.scActiveId = scId;
  rkRenderSideDrawer();
  const epoch = RK.scEpoch;
  const base = `/api/side-chats/${encodeURIComponent(scId)}`;
  const input = _rkEl('rk-sc-in');
  input.disabled = true;
  const run = await api(base + '/reply').catch(() => null);
  const msgs = await api(base + '/messages').catch(() => null);
  if (epoch !== RK.scEpoch || scId !== RK.scActiveId) return;
  input.disabled = !!run?.id;
  if (!run?.ok || !Array.isArray(msgs)) {
    input.disabled = true;
    _rkEl('rk-sc-draft-hint').textContent = 'Could not load messages. Reopen this chat to retry.';
    return;
  }
  _rkEl('rk-sc-draft-hint').textContent = '';
  RK.scMsgs = msgs;
  rkRenderSideDrawer();
  if (run.id) rkWatchSideReply(scId, run.id);
  else input.focus();
}

function rkWatchSideReply(sid, runId) {
  RK.scStream?.close();
  _rkEl('rk-sc-in').disabled = true;
  _rkEl('rk-sc-draft-hint').textContent = 'Waiting for the agent…';
  if (typeof EventSource === 'undefined') {
    const epoch = RK.scEpoch;
    setTimeout(() => { if (epoch === RK.scEpoch && sid === RK.scActiveId) rkLoadSideMessages(sid); }, 1500);
    return;
  }
  const stream = new EventSource(`/api/chat/runs/${encodeURIComponent(runId)}/sse`);
  RK.scStream = stream;
  const finish = () => {
    stream.close();
    if (stream !== RK.scStream || !RK.scOpen || sid !== RK.scActiveId) return;
    RK.scStream = null;
    _rkEl('rk-sc-draft-hint').textContent = '';
    rkLoadSideMessages(sid);
  };
  stream.addEventListener('done', finish);
  stream.addEventListener('cancelled', finish);
  stream.onerror = () => { stream.close(); setTimeout(finish, 1500); };
}

function rkRenderSideDrawer() {
  const active = RK.scList.find((x) => x.id === RK.scActiveId) || null;
  _rkEl('rk-sc-title').textContent = active ? active.title : 'New side chat';
  const delBtn = _rkEl('rk-sc-del');
  if (delBtn) delBtn.style.display = active ? 'inline-flex' : 'none';

  const tabs = _rkEl('rk-sc-tabs');
  if (tabs) {
    tabs.innerHTML = RK.scList.length
      ? RK.scList.map((sc) => `<button type="button" class="rk-sc-chip${sc.id === RK.scActiveId ? ' on' : ''}" onclick="rkLoadSideMessages(${_rkJa(sc.id)})">${_rkEsc(sc.title || 'Side chat')}</button>`).join('')
      : '<span class="muted" style="font-size:11.5px">No side chats yet — ask anything below.</span>';
  }

  const box = _rkEl('rk-sc-msgs');
  if (!box) return;
  if (!RK.scMsgs.length) {
    box.innerHTML = '<div class="muted" style="padding:18px 8px;text-align:center">Type a question below to start a focused side conversation. Drafts auto-save if you close this drawer.</div>';
    return;
  }
  box.innerHTML = RK.scMsgs.map((m) => {
    const body = m.role === 'user' ? `<div>${_rkEsc(m.content)}</div>` : (typeof renderMarkdown === 'function' ? renderMarkdown(m.content) : `<div>${_rkEsc(m.content)}</div>`);
    return `<div class="rk-sc-msg ${m.role === 'user' ? 'user' : ''}"><div class="rk-sc-meta"><strong>${m.role === 'user' ? 'You' : 'Assistant'}</strong><span>${_rkEsc(_rkTime(m.created_ms))}</span></div>${body}</div>`;
  }).join('');
  box.scrollTop = box.scrollHeight;
}

function rkOnSideDraftInput() {
  const { scThread: tid, scAnchor: anchor, scEpoch: epoch } = RK;
  const val = _rkEl('rk-sc-in').value;
  const hint = _rkEl('rk-sc-draft-hint');
  hint.textContent = val.trim() ? 'Saving draft…' : '';
  const token = RK.scDraftToken = {};
  RK.scSaving = Promise.all([RK.scSaving, new Promise(resolve => setTimeout(resolve, 260))]).then(async () => {
    if (token !== RK.scDraftToken) return;
    const r = await api(`/api/threads/${encodeURIComponent(tid)}/side-chat-draft`, {
      method: 'PUT', body: JSON.stringify({ anchor_message_id: anchor, content: val }),
    }).catch(() => null);
    if (epoch === RK.scEpoch && token === RK.scDraftToken) hint.textContent =
      r?.content === val ? (val.trim() ? 'Draft saved' : '') : 'Draft not saved';
  });
}

async function rkSendSideMessage() {
  const { scThread: tid, scAnchor: anchor, scActiveId: sid, scEpoch: epoch } = RK;
  const inp = _rkEl('rk-sc-in'), txt = inp.value.trim();
  if (!tid || !txt || inp.disabled || RK.scSending) return;
  RK.scSending = inp.disabled = true;
  RK.scDraftToken = null;
  try {
    await RK.scSaving;
    const path = sid ? `/api/side-chats/${encodeURIComponent(sid)}/messages` : `/api/threads/${encodeURIComponent(tid)}/side-chats`;
    const r = await api(path, { method: 'POST', body: JSON.stringify({ anchor_message_id: anchor, prompt: txt }) });
    const m = sid ? r : r.messages?.[0];
    if (!m?.id) throw new Error(r?.error || 'Could not save side question');
    if (epoch === RK.scEpoch) {
      inp.value = '';
      if (!sid) RK.scList.unshift(r.side_chat);
      RK.scActiveId = m.side_chat_id;
      RK.scMsgs.push(m);
      rkRenderSideDrawer();
    }
    const run = await api(`/api/side-chats/${encodeURIComponent(m.side_chat_id)}/reply`, {
      method: 'POST', body: JSON.stringify({ message_id: m.id }),
    });
    if (!run?.id) throw new Error(run?.error || 'Could not start reply');
    if (epoch === RK.scEpoch) rkWatchSideReply(m.side_chat_id, run.id);
  } catch (e) {
    if (epoch === RK.scEpoch) { inp.disabled = false; _rkEl('rk-sc-draft-hint').textContent = e.message; }
  } finally { RK.scSending = false; }
}

async function rkDeleteActiveSideChat() {
  const sid = RK.scActiveId;
  if (!sid || RK.scSending || !confirm('Delete this side chat and its reply thread?')) return;
  const result = await api(`/api/side-chats/${encodeURIComponent(sid)}`, { method: 'DELETE' }).catch(() => null);
  if (!result?.deleted) { _rkToast(result?.error || 'Could not delete side chat'); return; }
  if (RK.scActiveId !== sid) return;
  RK.scList = RK.scList.filter(x => x.id !== sid);
  if (RK.scList.length) await rkLoadSideMessages(RK.scList[0].id);
  else rkStartNewSideChat();
  _rkToast('Side chat deleted');
}

function rkAddMessageSideChatButtons() {
  const box = _rkEl('c-msgs');
  if (!box) return;
  box.querySelectorAll('.msg[data-mid]').forEach((msg) => {
    const mid = msg.dataset.mid;
    if (!mid) return;
    let acts = msg.querySelector(':scope > .cx-msg-acts');
    if (!acts) {
      acts = document.createElement('div');
      acts.className = 'cx-msg-acts';
      acts.setAttribute('role', 'toolbar');
      msg.appendChild(acts);
    }
    if (acts.querySelector('[data-rk-sc]')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cx-act';
    btn.dataset.rkSc = '1';
    btn.textContent = 'Side chat';
    btn.title = 'Open side chat (/btw) on this message';
    btn.onclick = () => rkOpenSideChat(mid, '');
    acts.appendChild(btn);
  });
}

// ---------------------------------------------------------------------------
// 4. Table-Backed Living Pages Viewer & Mini-App Panel
// ---------------------------------------------------------------------------

function rkMountLivingPagesView() {
  const nav = _rkEl('nav');
  if (nav && !nav.querySelector('[data-tab="pages"]')) {
    const btn = document.createElement('button');
    btn.className = 'rail-btn';
    btn.dataset.tab = 'pages';
    btn.title = 'Living Pages';
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h9l5 5v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/><path d="M14 4v5h5M8 13h8M8 17h5"/></svg>';
    btn.onclick = () => rkGoPages();
    const sitesBtn = nav.querySelector('[data-tab="sites"]');
    if (sitesBtn) sitesBtn.after(btn); else nav.appendChild(btn);
  }
  const stage = document.querySelector('main.stage');
  if (stage && !_rkEl('v-pages')) {
    const sec = document.createElement('section');
    sec.className = 'view';
    sec.id = 'v-pages';
    sec.innerHTML = '<div class="view-hdr"><div class="row"><h2>Living Pages</h2><span class="badge" id="rk-pg-cnt">0 pages</span></div>'
      + '<div class="row"><button type="button" class="sm pri" onclick="rkTogglePageForm()">+ New Page</button><button type="button" class="sm" onclick="rkLoadPages()">↻ Refresh</button><button type="button" class="sm" onclick="go(\'chat\')">← Back to Chats</button></div></div>'
      + '<div class="card" id="rk-pg-form" style="display:none">'
      + '<h3>Create or Update Living Page</h3>'
      + '<div class="grid g3"><input id="rk-pf-slug" placeholder="Slug (e.g. sprint-tracker)"><input id="rk-pf-title" placeholder="Title *"><select id="rk-pf-fmt"><option value="markdown">Markdown</option><option value="html">Sanitized HTML</option></select></div>'
      + '<textarea id="rk-pf-body" placeholder="Snapshot content (markdown or HTML)…"></textarea>'
      + '<div class="grid g2"><textarea id="rk-pf-tables" placeholder=\'Bound tables JSON (optional), e.g. [{"table":"tasks","ops":["read","create"],"columns":["id","title"]}]\'></textarea><textarea id="rk-pf-sources" placeholder=\'Live sources JSON (optional), e.g. [{"id":"s1","kind":"table","table":"tasks","refresh_secs":30}]\'></textarea></div>'
      + '<div class="row sp"><input id="rk-pf-note" placeholder="Revision note (optional)" style="max-width:300px"><div class="row"><button type="button" class="sm" onclick="rkTogglePageForm(false)">Cancel</button><button type="button" class="sm pri" onclick="rkSavePageForm()">Save Page</button></div></div>'
      + '</div>'
      + '<div class="rk-pages-grid"><div class="rk-page-nav" id="rk-pg-list"></div><div class="rk-page-main" id="rk-pg-detail"><div class="muted" style="padding:20px">Select or create a Living Page.</div></div></div>';
    stage.appendChild(sec);
  }
}

function rkGoPages(pageIdOrSlug) {
  rkMountLivingPagesView();
  if (typeof TITLES === 'object') TITLES.pages = 'Living Pages';
  go('pages');
  rkLoadPages(pageIdOrSlug);
}

function rkTogglePageForm(force) {
  RK.pageFormOpen = typeof force === 'boolean' ? force : !RK.pageFormOpen;
  const f = _rkEl('rk-pg-form');
  if (f) f.style.display = RK.pageFormOpen ? 'flex' : 'none';
}

async function rkSavePageForm() {
  const title = (_rkEl('rk-pf-title')?.value || '').trim();
  if (!title) { _rkToast('Title is required'); return; }
  const payload = {
    slug: (_rkEl('rk-pf-slug')?.value || '').trim(),
    title,
    content_format: _rkEl('rk-pf-fmt')?.value || 'markdown',
    snapshot_body: _rkEl('rk-pf-body')?.value || '',
    bound_tables_json: (_rkEl('rk-pf-tables')?.value || '').trim() || '[]',
    live_sources_json: (_rkEl('rk-pf-sources')?.value || '').trim() || '[]',
    change_note: (_rkEl('rk-pf-note')?.value || '').trim(),
  };
  const r = await api('/api/pages', { method: 'POST', body: JSON.stringify(payload) });
  if (!r || r.ok === false || !r.id) { _rkToast(r?.error || 'Could not save page'); return; }
  rkTogglePageForm(false);
  _rkToast(`Saved "${r.title}" (rev ${r.rev_num})`);
  await rkLoadPages(r.id);
}

async function rkLoadPages(selectKey) {
  const list = await api('/api/pages').catch(() => []);
  RK.pages = Array.isArray(list) ? list : [];
  const cnt = _rkEl('rk-pg-cnt');
  if (cnt) cnt.textContent = `${RK.pages.length} ${RK.pages.length === 1 ? 'page' : 'pages'}`;
  const nav = _rkEl('rk-pg-list');
  if (nav) {
    nav.innerHTML = RK.pages.length
      ? RK.pages.map((p) => `<button type="button" class="rk-page-item${RK.curPage?.id === p.id ? ' on' : ''}" onclick="rkOpenPage(${_rkJa(p.id)})">`
        + `<div class="row sp"><strong>${_rkEsc(p.title)}</strong><span class="badge">v${Number(p.rev_num || 1)}</span></div>`
        + `<div class="muted" style="font-size:11.5px">${_rkEsc(p.slug)} · ${_rkEsc(_rkTime(p.updated_ms))}</div>`
        + '</button>').join('')
      : '<div class="muted" style="padding:10px">No living pages yet.</div>';
  }
  const want = selectKey || RK.curPage?.id || RK.pages[0]?.id || '';
  if (want) await rkOpenPage(want);
}

function rkStopPageAutoRefresh() {
  if (RK.pageTimer) { clearInterval(RK.pageTimer); RK.pageTimer = null; }
}

function rkSchedulePageAutoRefresh(page) {
  rkStopPageAutoRefresh();
  const sources = _rkJson(page?.live_sources_json, []);
  if (!Array.isArray(sources) || !sources.length) return;
  const minSecs = Math.max(15, Math.min(...sources.map((s) => Number(s.refresh_secs || 60))));
  RK.pageTimer = setInterval(() => {
    if (document.hidden || S.tab !== 'pages' || !RK.curPage || RK.curPage.id !== page.id) return;
    rkRefreshPageLive(true);
  }, minSecs * 1000);
}

async function rkOpenPage(idOrSlug) {
  const p = await api(`/api/pages/${encodeURIComponent(idOrSlug)}`).catch(() => null);
  if (!p || !p.id) { _rkToast('Could not load page'); return; }
  RK.curPage = p;
  RK.pageRefresh = null;
  const [revs, cmts, notes] = await Promise.all([
    api(`/api/pages/${encodeURIComponent(p.id)}/revisions`).catch(() => []),
    api(`/api/pages/${encodeURIComponent(p.id)}/comments`).catch(() => []),
    api(`/api/pages/${encodeURIComponent(p.id)}/notes`).catch(() => ({ notes_text: '', checks_json: '{}' })),
  ]);
  RK.pageRevs = Array.isArray(revs) ? revs : [];
  RK.pageComments = Array.isArray(cmts) ? cmts : [];
  RK.pageNotes = { notes_text: notes?.notes_text || '', checks: _rkJson(notes?.checks_json, {}) };
  document.querySelectorAll('#rk-pg-list .rk-page-item').forEach((n, i) => n.classList.toggle('on', RK.pages[i]?.id === p.id));
  rkRenderPageDetail();
  rkSchedulePageAutoRefresh(p);
  const sources = _rkJson(p.live_sources_json, []);
  if (Array.isArray(sources) && sources.length) rkRefreshPageLive(true);
}

async function rkRefreshPageLive(silent) {
  if (!RK.curPage) return;
  const r = await api(`/api/pages/${encodeURIComponent(RK.curPage.id)}/refresh`).catch(() => null);
  if (!r || !r.ok) { if (!silent) _rkToast('Refresh failed — showing saved snapshot'); return; }
  RK.pageRefresh = r;
  rkRenderPageDetail();
  if (!silent) _rkToast(r.used_fallback ? 'Refreshed with fallback to saved snapshot' : 'Live sources refreshed');
}

function rkRenderPageBody(fmt, body) {
  if (fmt === 'html') return `<pre class="mono" style="white-space:pre-wrap;margin:0">${_rkEsc(body || '')}</pre>`;
  return typeof renderMarkdown === 'function' ? renderMarkdown(body || '') : `<div>${_rkEsc(body || '')}</div>`;
}

function rkRenderLiveSources() {
  const ref = RK.pageRefresh;
  if (!ref || !Array.isArray(ref.sources) || !ref.sources.length) return '';
  const warn = ref.used_fallback ? '<div class="rk-page-banner">One or more live sources could not refresh; displaying saved snapshot alongside available data.</div>' : '';
  const cards = ref.sources.map((s) => {
    if (!s.ok) return `<div class="card"><div class="row sp"><strong>${_rkEsc(s.label || s.id)}</strong><span class="badge wr">fallback</span></div><div class="muted">${_rkEsc(s.error || 'Unavailable')}</div></div>`;
    const head = (s.columns || []).map((c) => `<th>${_rkEsc(c)}</th>`).join('');
    const rows = (s.rows || []).map((r) => `<tr>${r.map((v) => `<td>${_rkEsc(v)}</td>`).join('')}</tr>`).join('');
    return `<div class="card"><div class="row sp"><strong>${_rkEsc(s.label || s.id)}</strong><span class="badge ok">${(s.rows || []).length} rows${s.truncated ? ' (capped)' : ''}</span></div>`
      + `<div class="tblwrap"><table class="rk-mini-tbl"><thead><tr>${head}</tr></thead><tbody>${rows || '<tr><td class="muted">No rows</td></tr>'}</tbody></table></div></div>`;
  }).join('');
  return `${warn}<div class="col">${cards}</div>`;
}

function rkRenderPageDetail(viewRevNum) {
  const box = _rkEl('rk-pg-detail');
  const p = RK.curPage;
  if (!box || !p) return;
  const chosenRev = viewRevNum ? RK.pageRevs.find((r) => r.rev_num === Number(viewRevNum)) : null;
  const shownBody = chosenRev ? chosenRev.snapshot_body : p.snapshot_body;
  const shownFmt = chosenRev ? chosenRev.content_format : p.content_format;
  const revOpts = RK.pageRevs.map((r) => `<option value="${r.rev_num}"${(viewRevNum ? Number(viewRevNum) : p.rev_num) === r.rev_num ? ' selected' : ''}>Rev ${r.rev_num}${r.change_note ? ' · ' + _rkEsc(r.change_note) : ''}</option>`).join('');

  box.innerHTML = `<div class="card"><div class="row sp"><div><strong>${_rkEsc(p.title)}</strong> <span class="badge">${_rkEsc(p.slug)}</span></div>`
    + `<div class="row"><select style="width:auto;padding:3px 8px;font-size:12px" onchange="rkRenderPageDetail(this.value)">${revOpts}</select>`
    + '<button type="button" class="sm" onclick="rkRefreshPageLive(false)">↻ Refresh live</button></div></div>'
    + `<div class="rk-page-body">${rkRenderPageBody(shownFmt, shownBody)}</div></div>`
    + rkRenderLiveSources()
    + '<div class="card"><div class="rk-sub-tabs">'
    + `<button type="button" class="${RK.pageTab === 'records' ? 'on' : ''}" onclick="rkSetPageTab('records')">Table Records</button>`
    + `<button type="button" class="${RK.pageTab === 'comments' ? 'on' : ''}" onclick="rkSetPageTab('comments')">Comments (${RK.pageComments.length})</button>`
    + `<button type="button" class="${RK.pageTab === 'notes' ? 'on' : ''}" onclick="rkSetPageTab('notes')">Private Notes</button>`
    + '</div><div id="rk-pg-sub"></div></div>';
  rkRenderPageSubPanel();
}

function rkSetPageTab(tab) {
  RK.pageTab = tab;
  rkRenderPageDetail();
}

async function rkRenderPageSubPanel() {
  const sub = _rkEl('rk-pg-sub');
  const p = RK.curPage;
  if (!sub || !p) return;
  if (RK.pageTab === 'comments') {
    const list = RK.pageComments.map((c) => `<div class="rk-cmt-card ${c.status === 'resolved' ? 'resolved' : ''}">`
      + `<div class="row sp"><div><strong>${_rkEsc(c.author)}</strong> <span class="badge">${_rkEsc(c.section_id)}</span> <span class="badge">v${Number(c.rev_num)}</span></div>`
      + `<div class="row"><button type="button" class="xs" onclick="rkReviseFromComment(${_rkJa(c.id)})">Ask bot to revise</button>`
      + `<button type="button" class="xs" onclick="rkToggleCommentStatus(${_rkJa(c.id)},${_rkJa(c.status === 'resolved' ? 'open' : 'resolved')})">${c.status === 'resolved' ? 'Reopen' : 'Resolve'}</button></div></div>`
      + `<div>${_rkEsc(c.body)}</div></div>`).join('');
    sub.innerHTML = `<div class="col">${list || '<div class="muted">No section comments yet.</div>'}`
      + '<div class="row nw"><input id="rk-cmt-sec" placeholder="Section (e.g. summary)" style="max-width:160px"><input id="rk-cmt-body" placeholder="Add a section comment…"><button type="button" class="sm pri" onclick="rkPostPageComment()">Comment</button></div></div>';
    return;
  }
  if (RK.pageTab === 'notes') {
    const entries = Object.entries(RK.pageNotes.checks || {});
    const checksHtml = entries.map(([k, v]) => `<label class="rk-check-row ${v ? 'done' : ''}"><input type="checkbox"${v ? ' checked' : ''} onchange="rkTogglePrivateCheck(${_rkJa(k)},this.checked)"><span>${_rkEsc(k)}</span></label>`).join('');
    sub.innerHTML = '<div class="col"><div class="muted">Stored privately for you — never modifies shared page content.</div>'
      + `<div class="col">${checksHtml}</div>`
      + '<div class="row nw"><input id="rk-chk-new" placeholder="Add private checkbox item…"><button type="button" class="sm" onclick="rkAddPrivateCheck()">+ Check</button></div>'
      + `<textarea id="rk-priv-notes" placeholder="Your private scratchpad notes…">${_rkEsc(RK.pageNotes.notes_text || '')}</textarea>`
      + '<div class="row"><button type="button" class="sm pri" onclick="rkSavePrivateNotes()">Save private notes</button></div></div>';
    return;
  }
  const bindings = _rkJson(p.bound_tables_json, []);
  if (!Array.isArray(bindings) || !bindings.length) {
    sub.innerHTML = '<div class="muted">No bound tables declared on this page.</div>';
    return;
  }
  sub.innerHTML = '<div class="muted">Loading bound table records…</div>';
  const blocks = await Promise.all(bindings.map(async (b) => {
    const canCreate = (b.ops || []).includes('create');
    const canDel = (b.ops || []).includes('delete');
    const data = await api(`/api/pages/${encodeURIComponent(p.id)}/records?table=${encodeURIComponent(b.table)}`).catch(() => ({ ok: false, error: 'Failed to load' }));
    if (!data.ok) return `<div class="col"><strong>${_rkEsc(b.table)}</strong><div class="muted">${_rkEsc(data.error || 'Unavailable')}</div></div>`;
    const cols = data.columns || b.columns || [];
    const pkIdx = Math.max(0, cols.indexOf(b.primary_key || 'id'));
    const head = cols.map((c) => `<th>${_rkEsc(c)}</th>`).join('') + (canDel ? '<th></th>' : '');
    const rows = (data.rows || []).map((r) => `<tr>${r.map((v) => `<td>${_rkEsc(v)}</td>`).join('')}${canDel ? `<td><button type="button" class="xs bad" onclick="rkDeleteBoundRecord(${_rkJa(b.table)},${_rkJa(r[pkIdx] || '')})">×</button></td>` : ''}</tr>`).join('');
    const form = canCreate ? `<div class="row" data-rk-create="${_rkEsc(b.table)}">${cols.map((c) => `<input data-col="${_rkEsc(c)}" placeholder="${_rkEsc(c)}" style="max-width:150px">`).join('')}<button type="button" class="sm pri" onclick="rkCreateBoundRecord(${_rkJa(b.table)},this)">+ Add</button></div>` : '';
    return `<div class="col"><div class="row sp"><strong>${_rkEsc(b.table)}</strong><span class="badge">${_rkEsc((b.ops || []).join(', '))}</span></div>`
      + `<div class="tblwrap"><table class="rk-mini-tbl"><thead><tr>${head}</tr></thead><tbody>${rows || '<tr><td class="muted">No rows yet</td></tr>'}</tbody></table></div>${form}</div>`;
  }));
  sub.innerHTML = `<div class="col" style="gap:14px">${blocks.join('')}</div>`;
}

async function rkCreateBoundRecord(table, btn) {
  if (!RK.curPage) return;
  const row = btn.closest('[data-rk-create]');
  const values = {};
  row?.querySelectorAll('input[data-col]').forEach((i) => { if (i.value.trim() !== '') values[i.dataset.col] = i.value.trim(); });
  const r = await api(`/api/pages/${encodeURIComponent(RK.curPage.id)}/records`, {
    method: 'POST', body: JSON.stringify({ table, op: 'create', values }),
  });
  if (!r || !r.ok) { _rkToast(r?.error || 'Could not add record'); return; }
  _rkToast('Record added');
  rkRenderPageSubPanel();
}

async function rkDeleteBoundRecord(table, pkVal) {
  if (!RK.curPage || !pkVal) return;
  const r = await api(`/api/pages/${encodeURIComponent(RK.curPage.id)}/records`, {
    method: 'POST', body: JSON.stringify({ table, op: 'delete', pk_value: pkVal }),
  });
  if (!r || !r.ok) { _rkToast(r?.error || 'Delete blocked'); return; }
  _rkToast('Record deleted');
  rkRenderPageSubPanel();
}

async function rkPostPageComment() {
  if (!RK.curPage) return;
  const body = (_rkEl('rk-cmt-body')?.value || '').trim();
  const sec = (_rkEl('rk-cmt-sec')?.value || '').trim() || 'general';
  if (!body) return;
  const c = await api(`/api/pages/${encodeURIComponent(RK.curPage.id)}/comments`, {
    method: 'POST', body: JSON.stringify({ section_id: sec, body }),
  });
  if (!c || !c.id) { _rkToast(c?.error || 'Could not post comment'); return; }
  RK.pageComments.push(c);
  rkRenderPageDetail();
}

async function rkToggleCommentStatus(cid, status) {
  if (!RK.curPage) return;
  const c = await api(`/api/pages/${encodeURIComponent(RK.curPage.id)}/comments/${encodeURIComponent(cid)}/status`, {
    method: 'POST', body: JSON.stringify({ status }),
  });
  if (!c || !c.id) return;
  RK.pageComments = RK.pageComments.map((x) => (x.id === cid ? c : x));
  rkRenderPageDetail();
}

async function rkReviseFromComment(cid) {
  if (!RK.curPage) return;
  const r = await api(`/api/pages/${encodeURIComponent(RK.curPage.id)}/comments/${encodeURIComponent(cid)}/revise`, {
    method: 'POST', body: '{}',
  });
  if (!r || !r.ok || !r.prompt) { _rkToast(r?.error || 'Could not prepare revision'); return; }
  go('chat');
  const inp = _rkEl('c-in');
  if (inp) { inp.value = r.prompt; inp.focus(); }
  _rkToast('Loaded revision request into chat composer');
}

function rkAddPrivateCheck() {
  const inp = _rkEl('rk-chk-new');
  const label = (inp?.value || '').trim();
  if (!label) return;
  RK.pageNotes.checks[label] = false;
  inp.value = '';
  rkSavePrivateNotes(true);
  rkRenderPageSubPanel();
}

function rkTogglePrivateCheck(key, checked) {
  RK.pageNotes.checks[key] = !!checked;
  rkSavePrivateNotes(true);
  rkRenderPageSubPanel();
}

async function rkSavePrivateNotes(silent) {
  if (!RK.curPage) return;
  const ta = _rkEl('rk-priv-notes');
  if (ta) RK.pageNotes.notes_text = ta.value;
  await api(`/api/pages/${encodeURIComponent(RK.curPage.id)}/notes`, {
    method: 'PUT',
    body: JSON.stringify({ user_key: 'local', notes_text: RK.pageNotes.notes_text, checks_json: JSON.stringify(RK.pageNotes.checks || {}) }),
  }).catch(() => {});
  if (!silent) _rkToast('Private notes saved');
}

// ---------------------------------------------------------------------------
// 5. Hook Into Cmd+K Palette, /btw Composer, and Message Decoration
// ---------------------------------------------------------------------------

function rkWireHooks() {
  if (typeof CX_SLASH_CMDS !== 'undefined' && Array.isArray(CX_SLASH_CMDS) && !CX_SLASH_CMDS.some((c) => c.cmd === '/btw')) {
    CX_SLASH_CMDS.unshift({ cmd: '/btw', usage: '/btw <question>', desc: 'Ask a side question without cluttering main chat' });
  }
  if (typeof cxRunSlash === 'function' && !cxRunSlash._rkWrapped) {
    const origSlash = cxRunSlash;
    window.cxRunSlash = function rkSlash(raw) {
      const text = String(raw ?? _rkEl('c-in')?.value ?? '').trim();
      const m = /^\/btw(?:\s+([\s\S]*))?$/i.exec(text);
      if (m) {
        if (RK.scSending) { _rkToast('Please wait for the previous question to send'); return true; }
        if (!S.curThread) { _rkToast('Open a chat thread first'); return true; }
        const inp = _rkEl('c-in');
        if (inp) { inp.value = ''; inp.style.height = 'auto'; }
        rkOpenSideChat('', (m[1] || '').trim());
        return true;
      }
      return origSlash(raw);
    };
    window.cxRunSlash._rkWrapped = true;
  }
  if (typeof cxDecorateMessages === 'function' && !cxDecorateMessages._rkWrapped) {
    const origDec = cxDecorateMessages;
    window.cxDecorateMessages = function rkDec() {
      origDec();
      rkAddMessageSideChatButtons();
    };
    window.cxDecorateMessages._rkWrapped = true;
  }
  if (typeof uiOpenCmdK === 'function' && !uiOpenCmdK._rkWrapped) {
    const origOpen = uiOpenCmdK;
    window.uiOpenCmdK = function rkOpenCmdK() {
      origOpen();
      Promise.all([
        api('/api/pages').catch(() => []),
        api('/api/routines').catch(() => []),
      ]).then(([pgs, rtns]) => {
        RK.pages = Array.isArray(pgs) ? pgs : [];
        RK.routines = Array.isArray(rtns) ? rtns : [];
        if (_rkEl('cmdk-bg')?.classList.contains('on') && typeof uiRenderCmdK === 'function') {
          uiRenderCmdK(_rkEl('cmdk-in')?.value || '');
        }
      });
    };
    window.uiOpenCmdK._rkWrapped = true;
  }
  if (typeof uiBuildCmdKItems === 'function' && !uiBuildCmdKItems._rkWrapped) {
    const origBuild = uiBuildCmdKItems;
    window.uiBuildCmdKItems = function rkBuildCmdK(q) {
      const base = origBuild(q) || [];
      const needle = (q || '').trim().toLowerCase();
      const extra = [
        { group: 'Actions', label: 'Living Pages', sub: 'Table-backed pages & live snapshots', icon: '<span class="cmdk-glyph">▤</span>', run: () => rkGoPages() },
        { group: 'Actions', label: 'Open Side Chat (/btw)', sub: 'Ask a tangent without cluttering chat', icon: '<span class="cmdk-glyph">↳</span>', run: () => rkOpenSideChat('', '') },
        { group: 'Actions', label: RK.sideMode === 'activity' ? 'Switch to Chats list' : 'Switch to Activity view', sub: 'Toggle sidebar feed', icon: '<span class="cmdk-glyph">⚡</span>', run: () => rkSetSideMode(RK.sideMode === 'activity' ? 'chats' : 'activity') },
        { group: 'Settings', label: RK.showComposerModel ? 'Hide model picker in composer' : 'Show model picker in composer', sub: 'Calm composer preference', icon: '<span class="cmdk-glyph">⚙</span>', run: () => rkToggleComposerModelBar(!RK.showComposerModel) },
        ...RK.pages.slice(0, 8).map((p) => ({ group: 'Living Pages', label: p.title, sub: `${p.slug} · v${Number(p.rev_num || 1)}`, icon: '<span class="cmdk-glyph">▤</span>', run: () => rkGoPages(p.id) })),
        ...RK.routines.slice(0, 6).map((r) => ({ group: 'Routines', label: r.name || 'Routine', sub: r.schedule || '', icon: '<span class="cmdk-glyph">◷</span>', run: () => go('routines') })),
      ].filter((it) => !needle || `${it.label} ${it.sub} ${it.group}`.toLowerCase().includes(needle));
      const seen = new Set(base.map((x) => `${x.group}:${x.label}`));
      return [...base, ...extra.filter((x) => !seen.has(`${x.group}:${x.label}`))].slice(0, 18);
    };
    window.uiBuildCmdKItems._rkWrapped = true;
  }
  const msgs = _rkEl('c-msgs');
  if (msgs && typeof MutationObserver !== 'undefined') {
    new MutationObserver(() => rkAddMessageSideChatButtons()).observe(msgs, { childList: true });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && RK.scOpen) rkCloseSideChat();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && S.tab === 'pages' && RK.curPage) rkRefreshPageLive(true);
  });
}

function rkBoot() {
  rkApplyComposerMode();
  rkMountInspectorToggle();
  rkMountActivityToggle();
  rkMountLivingPagesView();
  rkMountSideDrawer();
  rkWireHooks();
  rkAddMessageSideChatButtons();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', rkBoot); else rkBoot();
