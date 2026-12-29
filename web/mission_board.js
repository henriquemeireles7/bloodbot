// BloodBot getzenyOS — 3-Tab Switcher + Real-Time 5-Column SSE Kanban Board
'use strict';

const MB = {
  cards: [],
  stats: null,
  digest: '',
  sse: null,
  sseLive: false,
  drawerId: '',
  filterPillar: '',
  filterModel: '',
  filterQ: '',
  mounted: false,
};

const KB_COLS = [
  { id: 'to-do', label: 'To-Do' },
  { id: 'working', label: 'Working' },
  { id: 'improving', label: 'Improving' },
  { id: 'blocked', label: 'Blocked' },
  { id: 'done', label: 'Done' },
];

const KB_MODELS = ['opus-5.5', 'astra-6.3', 'neon-4', 'sonnet-5.6'];
const KB_PILLARS = ['value', 'margins', 'distribution', 'orchestrator'];
const KB_NODES = ['', 'mac-henry', 'cloud-vps', 'openbot-main'];

function mbFmtTokens(n) {
  const v = Number(n || 0);
  if (v >= 1000000) return `${(v / 1000000).toFixed(1)}M`;
  if (v >= 1000) return `${Math.round(v / 1000)}k`;
  return String(v);
}

function mbFmtCost(cents) {
  const c = Number(cents || 0);
  return `$${(c / 100).toFixed(2)}`;
}

function mbMountTopTabs() {
  const center = document.querySelector('.tb-center');
  if (!center || el('mc-tabs')) return;
  const nav = document.createElement('div');
  nav.className = 'mc-tabs';
  nav.id = 'mc-tabs';
  nav.setAttribute('role', 'tablist');
  nav.setAttribute('aria-label', 'Mission Control Tabs');
  nav.innerHTML = [
    '<button class="mc-tab on" role="tab" data-mc="chat" onclick="go(\'chat\')">Agents</button>',
    '<button class="mc-tab" role="tab" data-mc="board" onclick="go(\'board\')">Board <span class="mc-live-dot" id="mc-board-dot" title="Board SSE"></span><span class="mc-tab-cnt" id="mc-board-cnt">0</span></button>',
    '<button class="mc-tab" role="tab" data-mc="team" onclick="go(\'team\')">Team</button>',
  ].join('');
  center.insertBefore(nav, center.firstChild);

  const rail = el('nav');
  if (rail && !rail.querySelector('[data-tab="board"]')) {
    const bBtn = document.createElement('button');
    bBtn.className = 'rail-btn';
    bBtn.dataset.tab = 'board';
    bBtn.title = 'Board (5-col Kanban)';
    bBtn.onclick = () => go('board');
    bBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="5" height="16" rx="1.2"/><rect x="9.5" y="4" width="5" height="11" rx="1.2"/><rect x="16" y="4" width="5" height="14" rx="1.2"/></svg>';
    const tBtn = document.createElement('button');
    tBtn.className = 'rail-btn';
    tBtn.dataset.tab = 'team';
    tBtn.title = 'Team & Routing';
    tBtn.onclick = () => go('team');
    tBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="18" r="2.5"/><path d="M12 7.5V12M12 12L6.5 16M12 12L17.5 16"/></svg>';
    const afterAgents = rail.children[1] || null;
    rail.insertBefore(bBtn, afterAgents);
    rail.insertBefore(tBtn, afterAgents);
  }
}

function mbSyncTabs(tab) {
  const active = tab === 'board' ? 'board' : tab === 'team' ? 'team' : tab === 'chat' ? 'chat' : '';
  document.querySelectorAll('#mc-tabs .mc-tab').forEach((b) => {
    const on = b.dataset.mc === active;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  const sh = el('shell');
  if (sh) sh.classList.toggle('mc-primary-tab', tab === 'board' || tab === 'team');
  if (tab === 'board') mbStartSSE();
  else mbStopSSE();
}

function mbEnsureViewMarkup() {
  const host = el('v-board');
  if (!host || MB.mounted) return;
  MB.mounted = true;
  host.innerHTML = `
    <div class="kb-hdr">
      <div class="kb-title-wrap">
        <h2>Board</h2>
        <span class="kb-live-pill" id="kb-live-pill"><span class="mc-live-dot ok"></span><span id="kb-live-txt">Live SSE</span></span>
        <div class="kb-stats-bar" id="kb-stats-bar"></div>
      </div>
      <div class="row">
        <button class="sm" onclick="mbLoadBoard(true)">↻ Refresh</button>
        <button class="sm pri" onclick="mbOpenNewCardModal()">+ New Card</button>
      </div>
    </div>
    <div class="kb-toolbar">
      <div class="kb-filters">
        <input id="kb-q" placeholder="Filter cards, repo, node…" oninput="MB.filterQ=this.value;mbRenderColumns()">
        <select id="kb-f-pillar" onchange="MB.filterPillar=this.value;mbRenderColumns()">
          <option value="">All pillars</option>
          ${KB_PILLARS.map((p) => `<option value="${p}">${p}</option>`).join('')}
        </select>
        <select id="kb-f-model" onchange="MB.filterModel=this.value;mbRenderColumns()">
          <option value="">All models</option>
          ${KB_MODELS.map((m) => `<option value="${m}">${m}</option>`).join('')}
        </select>
      </div>
      <span class="muted mono" id="kb-digest-lbl"></span>
    </div>
    <div class="kb-board" id="kb-columns"></div>
  `;
  if (!el('kb-drawer-bg')) {
    const bg = document.createElement('div');
    bg.className = 'kb-drawer-bg';
    bg.id = 'kb-drawer-bg';
    bg.onclick = (e) => { if (e.target === bg) mbCloseDrawer(); };
    bg.innerHTML = '<div class="kb-drawer" id="kb-drawer" role="dialog" aria-modal="true" aria-label="Card details"></div>';
    document.body.appendChild(bg);
  }
}

function mbUpdateCounters(stats) {
  if (!stats) return;
  MB.stats = stats;
  const active = Number(stats.todo || 0) + Number(stats.working || 0) + Number(stats.improving || 0) + Number(stats.blocked || 0);
  const cnt = el('mc-board-cnt');
  if (cnt) cnt.textContent = String(active);
  const bBrd = el('b-brd');
  if (bBrd) bBrd.textContent = String(active);
  const bar = el('kb-stats-bar');
  if (!bar) return;
  const chips = [
    `<span class="kb-stat-chip">Total <strong>${stats.total || 0}</strong></span>`,
    `<span class="kb-stat-chip">Active <strong>${(stats.working || 0) + (stats.improving || 0)}</strong></span>`,
    `<span class="kb-stat-chip">Est <strong>${mbFmtTokens(stats.est_tokens_total)} tok</strong></span>`,
    `<span class="kb-stat-chip">Cost <strong>${mbFmtCost(stats.est_cost_cents_total)}</strong></span>`,
  ];
  if (stats.split_warnings > 0) {
    chips.push(`<span class="kb-stat-chip" style="border-color:var(--wr-bd);color:var(--wr-tx)">⚠ ${stats.split_warnings} split</span>`);
  }
  bar.innerHTML = chips.join('');
}

function mbFilteredCards() {
  const q = MB.filterQ.trim().toLowerCase();
  return (MB.cards || []).filter((c) => {
    if (MB.filterPillar && c.pillar !== MB.filterPillar) return false;
    if (MB.filterModel && c.model !== MB.filterModel) return false;
    if (!q) return true;
    return `${c.id} ${c.title} ${c.repo} ${c.worker_node} ${c.task_kind} ${c.description}`.toLowerCase().includes(q);
  });
}

function mbCardActionsHtml(c) {
  const id = ja(c.id);
  if (c.status === 'to-do') {
    return `<button class="xs pri" onclick="event.stopPropagation();mbClaimCard(${id})">Claim</button><button class="xs" onclick="event.stopPropagation();mbMoveCard(${id},'working')">Start →</button>`;
  }
  if (c.status === 'working') {
    return `<button class="xs wr" onclick="event.stopPropagation();mbMoveCard(${id},'improving')">Improving →</button><button class="xs ok" onclick="event.stopPropagation();mbMoveCard(${id},'done')">✓ Done</button><button class="xs bad" onclick="event.stopPropagation();mbMoveCard(${id},'blocked')">Block</button>`;
  }
  if (c.status === 'improving') {
    return `<button class="xs ok" onclick="event.stopPropagation();mbMoveCard(${id},'done')">✓ Done</button><button class="xs bad" onclick="event.stopPropagation();mbMoveCard(${id},'blocked')">Block</button>`;
  }
  if (c.status === 'blocked') {
    return `<button class="xs pri" onclick="event.stopPropagation();mbMoveCard(${id},'to-do')">↻ Retry</button><button class="xs" onclick="event.stopPropagation();mbMoveCard(${id},'working')">Resume</button>`;
  }
  return `<button class="xs" onclick="event.stopPropagation();mbMoveCard(${id},'to-do')">Reopen</button>`;
}

function mbCardHtml(c) {
  const splitPill = c.needs_split ? `<span class="kb-pill split" title="${esc(c.split_warning)}">⚠ split ×${c.suggested_chunks || 2}</span>` : '';
  const repoPill = c.repo ? `<span class="kb-pill">${esc(c.repo)}</span>` : '';
  const nodePill = c.worker_node ? `<span class="kb-pill n-node">${esc(c.worker_node)}</span>` : '';
  const actTok = c.actual_tokens > 0 ? ` · act ${mbFmtTokens(c.actual_tokens)}` : '';
  const actLoc = c.actual_loc > 0 ? `/${c.actual_loc}` : '';
  return `<article class="kb-card${c.needs_split ? ' warn-split' : ''}" onclick="mbOpenDrawer(${ja(c.id)})">
    <div class="kb-card-top">
      <div class="kb-card-title">${esc(c.title)}</div>
      <span class="kb-pill">P${Number(c.priority || 50)}</span>
    </div>
    <div class="kb-pills">
      <span class="kb-pill p-${esc(c.pillar)}">${esc(c.pillar)}</span>
      ${repoPill}
      <span class="kb-pill m-model">${esc(c.model)}</span>
      ${nodePill}
      ${splitPill}
    </div>
    <div class="kb-metrics">
      <span>${mbFmtTokens(c.est_tokens)} tok${actTok}</span>
      <span>·</span>
      <span>${mbFmtCost(c.est_cost_cents)}</span>
      <span>·</span>
      <span>${Number(c.est_loc || 0)}${actLoc} LOC</span>
    </div>
    <div class="kb-card-acts">
      <span class="mono muted" style="font-size:10.5px">${esc(c.id)}</span>
      <div class="row">${mbCardActionsHtml(c)}</div>
    </div>
  </article>`;
}

function mbRenderColumns() {
  const grid = el('kb-columns');
  if (!grid) return;
  const list = mbFilteredCards();
  const byCol = { 'to-do': [], working: [], improving: [], blocked: [], done: [] };
  for (const c of list) (byCol[c.status] || byCol['to-do']).push(c);
  grid.innerHTML = KB_COLS.map((col) => {
    const items = byCol[col.id] || [];
    return `<section class="kb-col" data-col="${col.id}">
      <header class="kb-col-hdr">
        <span class="kb-col-name"><span class="kb-col-dot"></span>${col.label}</span>
        <span class="badge">${items.length}</span>
      </header>
      <div class="kb-col-list">${items.length ? items.map(mbCardHtml).join('') : '<div class="kb-empty">No cards</div>'}</div>
    </section>`;
  }).join('');
  if (MB.drawerId) mbRenderDrawer(MB.drawerId);
}

function mbFlashLive(label) {
  const pill = el('kb-live-pill'), txt = el('kb-live-txt'), dot = el('mc-board-dot');
  if (dot) dot.classList.add('ok');
  if (txt && label) txt.textContent = label;
  if (pill) {
    pill.classList.remove('warn', 'flash');
    void pill.offsetWidth;
    pill.classList.add('flash');
  }
}

async function mbLoadBoard(silent) {
  mbEnsureViewMarkup();
  const [cards, stats] = await Promise.all([
    api('/api/board/cards'),
    api('/api/board/stats'),
  ]);
  if (Array.isArray(cards)) MB.cards = cards;
  if (stats && typeof stats === 'object') {
    MB.digest = stats.digest || MB.digest;
    mbUpdateCounters(stats);
    const dl = el('kb-digest-lbl');
    if (dl && stats.digest) dl.textContent = stats.digest.replace(/"/g, '');
  }
  mbRenderColumns();
  if (!silent) mbFlashLive('Live SSE');
}

function mbStopSSE() {
  if (MB.sse) { MB.sse.close(); MB.sse = null; }
  MB.sseLive = false;
}

function mbStartSSE() {
  if (typeof bbAuthLocked === 'function' && bbAuthLocked()) return;
  if (MB.sse) return;
  if (typeof EventSource === 'undefined') return;
  const es = MB.sse = new EventSource('/api/board/stream');
  es.addEventListener('board_updated', (e) => {
    MB.sseLive = true;
    try {
      const data = JSON.parse(e.data);
      if (data.digest && data.digest === MB.digest && MB.cards.length) return;
      if (data.digest) MB.digest = data.digest;
      if (Array.isArray(data.cards)) MB.cards = data.cards;
      if (data.stats) mbUpdateCounters(data.stats);
      mbRenderColumns();
      mbFlashLive(data.action ? `Live · ${data.action}` : 'Live SSE');
    } catch {}
  });
  es.onerror = () => {
    MB.sseLive = false;
    const pill = el('kb-live-pill'), txt = el('kb-live-txt');
    if (pill) pill.classList.add('warn');
    if (txt) txt.textContent = 'Reconnecting…';
  };
}

function mbCheckSplitPreview() {
  const tok = Number(el('nc-tok')?.value || 0);
  const loc = Number(el('nc-loc')?.value || 0);
  const warn = el('nc-split-warn');
  if (!warn) return;
  if (tok > 120000 || loc > 500) {
    const chunks = Math.max(Math.ceil(tok / 120000) || 1, Math.ceil(loc / 500) || 1);
    warn.style.display = 'block';
    warn.textContent = `⚠ Auto-split warning: exceeds 120k tokens or 500 LOC budget. Recommend splitting into ~${chunks} child cards via parent_id.`;
  } else {
    warn.style.display = 'none';
  }
}

function mbOpenNewCardModal() {
  showModal(`
    <h3>New Kanban Card</h3>
    <div class="col">
      <input id="nc-title" placeholder="Card title * (atomic deliverable)">
      <textarea id="nc-desc" placeholder="Scope, acceptance criteria, and verification command…"></textarea>
      <div class="grid g3">
        <select id="nc-pillar">${KB_PILLARS.map((p) => `<option value="${p}">pillar: ${p}</option>`).join('')}</select>
        <input id="nc-repo" placeholder="Repo (e.g. bloodbot, getzeny)">
        <input id="nc-kind" placeholder="Task kind (feature/bug/ops)" value="feature">
      </div>
      <div class="grid g3">
        <select id="nc-model">${KB_MODELS.map((m) => `<option value="${m}">${m}</option>`).join('')}</select>
        <select id="nc-node"><option value="">node: auto</option><option value="mac-henry">mac-henry</option><option value="cloud-vps">cloud-vps</option><option value="openbot-main">openbot-main</option></select>
        <input id="nc-prio" type="number" value="50" placeholder="Priority">
      </div>
      <div class="grid g3">
        <input id="nc-tok" type="number" value="40000" placeholder="Est tokens" oninput="mbCheckSplitPreview()">
        <input id="nc-cost" type="number" value="45" placeholder="Est cost (cents)">
        <input id="nc-loc" type="number" value="180" placeholder="Est LOC" oninput="mbCheckSplitPreview()">
      </div>
      <div class="kb-warn-box" id="nc-split-warn" style="display:none"></div>
      <div class="grid g2">
        <input id="nc-parent" placeholder="Parent card ID (optional)">
        <input id="nc-pack" placeholder="Context pack (files / links)">
      </div>
    </div>
    <div class="row sp">
      <button onclick="closeModal()">Cancel</button>
      <button class="pri" onclick="mbSubmitNewCard()">Create Card</button>
    </div>
  `);
  setTimeout(() => el('nc-title')?.focus(), 30);
}

async function mbSubmitNewCard() {
  const title = el('nc-title').value.trim();
  if (!title) { toast('Title is required'); return; }
  const r = await api('/api/board/cards', {
    method: 'POST',
    body: JSON.stringify({
      title,
      description: el('nc-desc').value,
      pillar: el('nc-pillar').value,
      repo: el('nc-repo').value,
      task_kind: el('nc-kind').value || 'feature',
      model: el('nc-model').value,
      worker_node: el('nc-node').value,
      priority: Number(el('nc-prio').value || 50),
      est_tokens: Number(el('nc-tok').value || 0),
      est_cost_cents: Number(el('nc-cost').value || 0),
      est_loc: Number(el('nc-loc').value || 0),
      parent_id: el('nc-parent').value,
      context_pack: el('nc-pack').value,
    }),
  });
  if (r.ok === false) { toast(r.error || 'Could not create card'); return; }
  closeModal();
  toast(r.needs_split ? 'Card created (auto-split warning attached)' : `Created ${r.id}`);
  mbLoadBoard(true);
}

async function mbClaimCard(id) {
  const r = await api(`/api/board/cards/${encodeURIComponent(id)}/claim`, {
    method: 'POST',
    body: JSON.stringify({ worker_node: 'cloud-vps', worker_id: 'stateless-worker' }),
  });
  if (!r.claimed) { toast(r.error || 'Already claimed'); mbLoadBoard(true); return; }
  toast(`Claimed ${id} → working`);
  mbLoadBoard(true);
}

async function mbMoveCard(id, status) {
  const r = await api(`/api/board/cards/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
  if (r.ok === false) { toast(r.error || 'Update failed'); return; }
  toast(`${id} → ${status}`);
  mbLoadBoard(true);
}

function mbOpenDrawer(id) {
  MB.drawerId = id;
  mbRenderDrawer(id);
  el('kb-drawer-bg')?.classList.add('on');
}

function mbCloseDrawer() {
  MB.drawerId = '';
  el('kb-drawer-bg')?.classList.remove('on');
}

function mbRenderDrawer(id) {
  const box = el('kb-drawer');
  const c = (MB.cards || []).find((x) => x.id === id);
  if (!box || !c) { if (box) mbCloseDrawer(); return; }
  box.innerHTML = `
    <div class="kb-drawer-hdr">
      <div class="col" style="gap:2px">
        <span class="mono muted">${esc(c.id)}${c.parent_id ? ` · parent ${esc(c.parent_id)}` : ''}</span>
        <strong>${esc(c.title)}</strong>
      </div>
      <button class="icon-btn" onclick="mbCloseDrawer()" title="Close">×</button>
    </div>
    <div class="kb-drawer-body">
      ${c.needs_split ? `<div class="kb-warn-box">${esc(c.split_warning)}</div>` : ''}
      <div class="grid g2">
        <label class="col"><span class="muted">Column</span>
          <select id="dr-status" onchange="mbPatchDrawer(${ja(c.id)},{status:this.value})">
            ${KB_COLS.map((k) => `<option value="${k.id}"${c.status === k.id ? ' selected' : ''}>${k.label}</option>`).join('')}
          </select>
        </label>
        <label class="col"><span class="muted">Pillar</span>
          <select id="dr-pillar" onchange="mbPatchDrawer(${ja(c.id)},{pillar:this.value})">
            ${KB_PILLARS.map((p) => `<option value="${p}"${c.pillar === p ? ' selected' : ''}>${p}</option>`).join('')}
          </select>
        </label>
        <label class="col"><span class="muted">Model</span>
          <select id="dr-model" onchange="mbPatchDrawer(${ja(c.id)},{model:this.value})">
            ${KB_MODELS.map((m) => `<option value="${m}"${c.model === m ? ' selected' : ''}>${m}</option>`).join('')}
          </select>
        </label>
        <label class="col"><span class="muted">Worker Node</span>
          <select id="dr-node" onchange="mbPatchDrawer(${ja(c.id)},{worker_node:this.value})">
            ${KB_NODES.map((n) => `<option value="${n}"${c.worker_node === n ? ' selected' : ''}>${n || 'unassigned'}</option>`).join('')}
          </select>
        </label>
      </div>
      <div class="grid g2">
        <label class="col"><span class="muted">Actual Tokens (est ${mbFmtTokens(c.est_tokens)})</span><input id="dr-atok" type="number" value="${Number(c.actual_tokens || 0)}"></label>
        <label class="col"><span class="muted">Actual LOC (est ${Number(c.est_loc || 0)})</span><input id="dr-aloc" type="number" value="${Number(c.actual_loc || 0)}"></label>
      </div>
      <label class="col"><span class="muted">Context Pack</span><textarea id="dr-pack" rows="2">${esc(c.context_pack || '')}</textarea></label>
      <div class="row sp">
        <div class="row">${mbCardActionsHtml(c)}</div>
        <button class="sm pri" onclick="mbSaveDrawerFields(${ja(c.id)})">Save Actuals</button>
      </div>
      <div class="col">
        <span class="muted">Execution Log</span>
        <div class="kb-log-box">${esc(c.log_text || 'No log entries yet.')}</div>
        <div class="row nw">
          <input id="dr-log-in" placeholder="Append progress note…" onkeydown="if(event.key==='Enter'){event.preventDefault();mbAppendLog(${ja(c.id)})}">
          <button class="sm" onclick="mbAppendLog(${ja(c.id)})">Add</button>
        </div>
      </div>
      <div class="row sp" style="padding-top:8px;border-top:1px solid var(--bd)">
        <span class="mono muted">repo: ${esc(c.repo || '—')} · ${esc(c.task_kind)} · ${mbFmtCost(c.est_cost_cents)}</span>
        <button class="xs bad" onclick="mbDeleteCard(${ja(c.id)})">Delete Card</button>
      </div>
    </div>
  `;
}

async function mbPatchDrawer(id, patch) {
  const r = await api(`/api/board/cards/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) });
  if (r.ok === false) { toast(r.error || 'Save failed'); return; }
  toast('Updated');
  mbLoadBoard(true);
}

async function mbSaveDrawerFields(id) {
  await mbPatchDrawer(id, {
    actual_tokens: Number(el('dr-atok').value || 0),
    actual_loc: Number(el('dr-aloc').value || 0),
    context_pack: el('dr-pack').value,
  });
}

async function mbAppendLog(id) {
  const inp = el('dr-log-in');
  const txt = inp?.value.trim();
  if (!txt) return;
  inp.value = '';
  await mbPatchDrawer(id, { append_log: `[${new Date().toLocaleTimeString()}] ${txt}` });
}

async function mbDeleteCard(id) {
  if (!confirm(`Delete card ${id}?`)) return;
  await api(`/api/board/cards/${encodeURIComponent(id)}`, { method: 'DELETE' });
  mbCloseDrawer();
  toast('Card deleted');
  mbLoadBoard(true);
}

function mbHookEvents() {
  if (typeof TITLES !== 'undefined') { TITLES.board = 'Board'; TITLES.team = 'Team'; }
  mbMountTopTabs();
  const origSync = window.uiSyncShellMode;
  if (typeof origSync === 'function') {
    window.uiSyncShellMode = function wrappedSync(tab) {
      origSync(tab);
      mbSyncTabs(tab);
    };
  }
  const origStartSSE = window.startSSE;
  if (typeof origStartSSE === 'function') {
    window.startSSE = function wrappedStartSSE() {
      origStartSSE();
      if (_sse) {
        _sse.addEventListener('board_updated', (e) => {
          try {
            const d = JSON.parse(e.data);
            if (d && d.stats) mbUpdateCounters(d.stats);
            const dot = el('mc-board-dot');
            if (dot) dot.classList.add('ok');
            if (S.tab === 'board' && d.digest && d.digest !== MB.digest) mbLoadBoard(true);
          } catch {}
        });
      }
    };
  }
  api('/api/board/stats').then((st) => { if (st && typeof st === 'object') mbUpdateCounters(st); }).catch(() => {});
  mbSyncTabs(S.tab || 'chat');
}

window.mbLoadBoard = mbLoadBoard;
window.addEventListener('DOMContentLoaded', mbHookEvents);
