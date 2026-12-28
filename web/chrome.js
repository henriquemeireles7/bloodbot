// BloodBot OpenBot-parity chrome: slim rail, provider rings, pinned 3-col agent
// grid, collapsible sections, All/Unread filter, search, and top thread tab bar.
'use strict';

const UI = {
  filter: 'all',
  search: '',
  collapsed: new Set(JSON.parse(localStorage.getItem('bb_sec_col') || '[]')),
  pinned: new Set(JSON.parse(localStorage.getItem('bb_ag_pin') || '[]')),
  colors: JSON.parse(localStorage.getItem('bb_ag_col') || '{}'),
  seen: JSON.parse(localStorage.getItem('bb_ag_seen') || '{}'),
  threadsByAgent: {},
  unreadByAgent: {},
  statusByAgent: {},
  statusTs: 0,
  statusEtag: '',
  statusSse: null,
  statusSseOk: false,
  statusSseLastMs: 0,
  turnTickTimer: null,
  usage: null,
  providers: [],
  hist: [],
  histIdx: -1,
  _avSeq: 0,
};

const AV_PALETTES = [
  { id: 'sky', bg: '#3b82f6', dk: '#1d4ed8', hi: '#93c5fd', shape: 'cloud' },
  { id: 'amber', bg: '#eab308', dk: '#a16207', hi: '#fef08a', shape: 'sq' },
  { id: 'emerald', bg: '#22c55e', dk: '#15803d', hi: '#86efac', shape: 'tri' },
  { id: 'bronze', bg: '#785a3c', dk: '#453220', hi: '#c2a07a', shape: 'bolt' },
  { id: 'violet', bg: '#c026d3', dk: '#7e22ce', hi: '#f0abfc', shape: 'blob' },
  { id: 'coral', bg: '#ef4444', dk: '#991b1b', hi: '#fca5a5', shape: 'drop' },
  { id: 'crimson', bg: '#dc2626', dk: '#7f1d1d', hi: '#f87171', shape: 'hex' },
  { id: 'rose', bg: '#ec4899', dk: '#9d174d', hi: '#f9a8d4', shape: 'pill' },
  { id: 'teal', bg: '#14b8a6', dk: '#0f766e', hi: '#5eead4', shape: 'diamond' },
  { id: 'lime', bg: '#84cc16', dk: '#4d7c0f', hi: '#bef264', shape: 'pebble' },
  { id: 'orange', bg: '#f97316', dk: '#c2410c', hi: '#fdba74', shape: 'oval' },
  { id: 'indigo', bg: '#8b5cf6', dk: '#5b21b6', hi: '#c4b5fd', shape: 'cloud' },
];

function uiHash(s) {
  let h = 2166136261;
  const t = String(s || '');
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); }
  return Math.abs(h);
}

function uiPalette(a) {
  if (a && typeof a.avatar_hue === 'number' && a.avatar_hue >= 0 && a.avatar_hue <= 359) {
    const h = Math.round(a.avatar_hue);
    const shape = AV_PALETTES[uiHash(a.id || a.name || 'x') % AV_PALETTES.length].shape;
    return { id: 'hue-' + h, bg: `hsl(${h} 72% 48%)`, dk: `hsl(${h} 76% 30%)`, hi: `hsl(${h} 85% 74%)`, shape };
  }
  const saved = a && UI.colors[a.id];
  if (saved) {
    const hit = AV_PALETTES.find((p) => p.id === saved);
    if (hit) return hit;
  }
  const idx = (S.agents || []).findIndex((x) => x.id === a?.id);
  const secOff = uiIsPinned(a) ? 0 : 7;
  const pick = idx >= 0 ? (idx + secOff) : uiHash(a?.id || a?.name || 'x');
  return AV_PALETTES[pick % AV_PALETTES.length];
}

// Expressive 3D-shaded mascot SVG avatar (matches OpenBot's character blobs).
function uiAvatarSvg(a, size) {
  const p = uiPalette(a), sz = size || 36, gid = `g${++UI._avSeq}`;
  const grad = `<defs><radialGradient id="${gid}" cx="35%" cy="28%" r="72%"><stop offset="0%" stop-color="${p.hi}"/><stop offset="48%" stop-color="${p.bg}"/><stop offset="100%" stop-color="${p.dk}"/></radialGradient></defs>`;
  const shapes = {
    tri: `<path d="M24 5 C28.5 5 41 29 41 35 C41 40 35 42.5 24 42.5 C13 42.5 7 40 7 35 C7 29 19.5 5 24 5 Z" fill="url(#${gid})"/>`,
    cloud: `<path d="M13 39 C7 39 5 33 7.5 28 C4.5 23 8 15 15 15 C18 9 30 9 33 15 C40 15 43.5 23 40.5 28 C43 33 41 39 35 39 Z" fill="url(#${gid})"/>`,
    sq: `<rect x="7" y="7" width="34" height="34" rx="11" fill="url(#${gid})"/>`,
    bolt: `<rect x="7" y="7" width="34" height="34" rx="11" fill="url(#${gid})"/><path d="M26 14 L18 25 H24 L22 34 L30 23 H24 Z" fill="none" stroke="#f5d0a9" stroke-width="2" stroke-linejoin="round"/>`,
    drop: `<path d="M24 6 C32 14 41 23 41 31 C41 38 34 42 24 42 C14 42 7 38 7 31 C7 23 16 14 24 6 Z" fill="url(#${gid})"/>`,
    blob: `<path d="M24 7 C35 7 41 14 41 25 C41 35 36 42 24 42 C12 42 7 35 7 25 C7 14 13 7 24 7 Z" fill="url(#${gid})"/>`,
    pill: `<rect x="8" y="6" width="32" height="36" rx="16" fill="url(#${gid})"/>`,
    oval: `<ellipse cx="24" cy="25" rx="17" ry="16" fill="url(#${gid})"/>`,
    hex: `<path d="M24 6 L40 18 C42 20 40 36 36 39 L24 42 L12 39 C8 36 6 20 8 18 Z" fill="url(#${gid})"/>`,
    diamond: `<path d="M24 5 L41 20 C42 22 42 26 41 28 L24 43 L7 28 C6 26 6 22 7 20 Z" fill="url(#${gid})"/>`,
    pebble: `<path d="M12 12 C18 6 33 7 38 14 C43 21 41 36 33 40 C24 44 10 40 8 30 C6 22 8 16 12 12 Z" fill="url(#${gid})"/>`,
  };
  const body = shapes[p.shape] || shapes.blob;
  const eyes = p.shape === 'bolt' ? '' : `<circle cx="19" cy="24" r="2.2" fill="#141414"/><circle cx="29" cy="24" r="2.2" fill="#141414"/><circle cx="18.3" cy="23.2" r="0.85" fill="#fff"/><circle cx="28.3" cy="23.2" r="0.85" fill="#fff"/>`;
  return `<svg viewBox="0 0 48 48" width="${sz}" height="${sz}" aria-hidden="true">${grad}${body}${eyes}</svg>`;
}

function uiSaveSet(key, set) { localStorage.setItem(key, JSON.stringify([...set])); }

function uiFmtShortTime(ms) {
  if (!ms) return '';
  const d = new Date(ms), now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function uiIsPinned(a) {
  if (UI.pinned.has(a.id)) return true;
  const sec = String(a.section || '').toLowerCase();
  return sec === 'pinned' || sec === 'founders' || sec === 'ceos';
}

function uiTogglePin(id) {
  if (UI.pinned.has(id)) UI.pinned.delete(id); else UI.pinned.add(id);
  uiSaveSet('bb_ag_pin', UI.pinned);
  if (typeof renderAgentList === 'function') renderAgentList();
}

function uiUnreadCount(agentId) { return UI.unreadByAgent[agentId] || 0; }

function uiMarkAgentSeen(agentId) {
  if (!agentId) return;
  UI.seen[agentId] = Date.now();
  UI.unreadByAgent[agentId] = 0;
  localStorage.setItem('bb_ag_seen', JSON.stringify(UI.seen));
}

function uiAgentPreview(a) {
  const ths = UI.threadsByAgent[a.id];
  if (ths && ths.length) return { text: ths[0].title || 'New chat', ms: ths[0].updated_ms || 0 };
  return { text: a.title || `${a.provider}${a.model ? ' · ' + a.model : ''}`, ms: a.updated_ms || a.created_ms || 0 };
}

function uiMatchesSearch(a, q) {
  if (!q) return true;
  const hay = `${a.name || ''} ${a.title || ''} ${a.section || ''} ${a.provider || ''}`.toLowerCase();
  return hay.includes(q);
}

function uiIsAgentBusy(agentId) {
  return (S.runs || []).some((r) => r.agent_id === agentId && (r.status === 'running' || r.status === 'queued'));
}

function uiComputeUnreads() {
  const counts = {};
  for (const a of (S.agents || [])) {
    if (a.id === S.curAgent) {
      counts[a.id] = 0;
      if (!UI.seen[a.id]) UI.seen[a.id] = Date.now();
      continue;
    }
    const seen = Number(UI.seen[a.id] || 0);
    const ths = UI.threadsByAgent[a.id] || [];
    if (!seen) {
      counts[a.id] = UI.unreadByAgent[a.id] || 0;
    } else {
      const fresh = ths.filter((t) => (t.updated_ms || 0) > seen).length;
      counts[a.id] = Math.max(fresh, UI.unreadByAgent[a.id] || 0);
    }
  }
  UI.unreadByAgent = counts;
}

function uiFmtRelTime(ms) {
  if (!ms) return '';
  const diff = Math.max(0, Date.now() - Number(ms));
  if (diff < 60000) return 'now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h`;
  if (diff < 604800000) return `${Math.floor(diff / 86400000)}d`;
  return uiFmtShortTime(ms);
}

function uiFmtElapsed(startedAt, elapsedMs) {
  const s = Number(startedAt || 0);
  const ms = s > 0 ? Math.max(0, Date.now() - s) : Math.max(0, Number(elapsedMs || 0));
  if (ms < 60000) return `${Math.floor(ms / 1000)}s`;
  if (ms < 3600000) return `${Math.floor(ms / 60000)}m`;
  return `${Math.floor(ms / 3600000)}h`;
}

function uiAgentLive(a) {
  const live = (a && UI.statusByAgent[a.id]) || null;
  const busy = live ? live.status === 'working' : uiIsAgentBusy(a.id);
  const st = live ? (live.status || (a.paused ? 'paused' : 'idle')) : (busy ? 'working' : a.paused ? 'paused' : 'idle');
  return {
    status: st,
    busy,
    queued: Number(live?.queued_messages || 0),
    queuedWhy: live?.queued_why || '',
    waits: Number(live?.open_waits || 0),
    turnStarted: Number(live?.turn_started_at || 0),
    turnElapsed: Number(live?.turn_elapsed_ms || 0),
    lastAct: Number(live?.last_activity_at || a.updated_ms || 0),
  };
}

function uiSyncTurnTimer() {
  const anyWorking = Object.values(UI.statusByAgent).some((r) => r && r.status === 'working');
  if (!anyWorking) {
    if (UI.turnTickTimer) { clearInterval(UI.turnTickTimer); UI.turnTickTimer = null; }
    return;
  }
  if (UI.turnTickTimer) return;
  UI.turnTickTimer = setInterval(() => {
    const nodes = document.querySelectorAll('[data-turn-timer]');
    if (!nodes.length) return;
    nodes.forEach((n) => {
      const started = Number(n.dataset.turnTimer || 0);
      if (started > 0) n.textContent = uiFmtElapsed(started, 0);
    });
  }, 1000);
}

function uiApplyFleetStatusRows(rows) {
  if (!Array.isArray(rows)) return;
  const by = {};
  for (const r of rows) {
    by[r.id] = r;
    const hit = (S.agents || []).find((a) => a.id === r.id);
    if (hit) {
      hit.avatar_hue = r.avatar_hue;
      hit.paused = r.paused;
      hit.reasoning_effort = r.reasoning_effort;
      hit.access = r.access;
      hit.computer_use = r.computer_use;
      hit.notifications = r.notifications;
      hit.browser_profile = r.browser_profile;
    }
  }
  UI.statusByAgent = by;
  uiSyncTurnTimer();
  if (typeof renderAgentList === 'function') renderAgentList();
  if (S.tab === 'agents' && typeof agRenderGrid === 'function') agRenderGrid();
}

async function uiRefreshFleetStatus(force) {
  if (typeof bbAuthLocked === 'function' && bbAuthLocked()) return;
  if (!force && Date.now() - UI.statusTs < 4000) return;
  UI.statusTs = Date.now();
  try {
    const headers = UI.statusEtag ? { 'If-None-Match': UI.statusEtag } : {};
    const res = await fetch('/api/agents/status', { credentials: 'same-origin', headers });
    if (res.status === 304) return;
    if (res.status === 401) { if (typeof bbAuthHandle401 === 'function') bbAuthHandle401(); return; }
    if (!res.ok) return;
    const etag = res.headers.get('ETag');
    if (etag) UI.statusEtag = etag;
    const rows = await res.json();
    uiApplyFleetStatusRows(rows);
  } catch {}
}

function uiStopFleetStatusSSE() {
  if (UI.statusSse) { UI.statusSse.close(); UI.statusSse = null; }
  UI.statusSseOk = false;
}

function uiStartFleetStatusSSE() {
  if (typeof bbAuthLocked === 'function' && bbAuthLocked()) return;
  uiStopFleetStatusSSE();
  if (typeof EventSource === 'undefined') { uiRefreshFleetStatus(true); return; }
  const es = UI.statusSse = new EventSource('/api/agents/status/stream');
  window.addEventListener('pagehide', uiStopFleetStatusSSE, { once: true });
  es.addEventListener('fleet_status', (e) => {
    UI.statusSseOk = true;
    UI.statusSseLastMs = Date.now();
    try {
      const data = JSON.parse(e.data);
      if (data && data.digest) UI.statusEtag = data.digest;
      if (data && Array.isArray(data.agents)) uiApplyFleetStatusRows(data.agents);
    } catch {}
  });
  es.onerror = () => {
    if (Date.now() - UI.statusSseLastMs > 6000) {
      UI.statusSseOk = false;
      uiRefreshFleetStatus(false);
    }
  };
}

async function uiStartNewChat(agentId) {
  const aid = agentId || S.curAgent || S.agents[0]?.id;
  if (!aid) { toast('Create an agent first'); return; }
  const r = await api(`/api/agents/${encodeURIComponent(aid)}/new-chat`, { method: 'POST', body: JSON.stringify({ title: 'New chat' }) });
  if (r && r.ok === false) { toast(r.error || 'Could not start new chat'); return; }
  S.curAgent = aid;
  if (el('c-agent')) el('c-agent').value = aid;
  if (r && r.thread && r.thread.id) S.curThread = r.thread.id;
  if (S.tab !== 'chat') go('chat');
  else {
    await loadThreads(true);
    if (typeof uiSyncInspector === 'function') uiSyncInspector();
  }
  el('c-in')?.focus();
  toast('Started fresh chat');
}

function uiApplyTheme(theme) {
  const t = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('bb_theme', t); } catch {}
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t === 'light' ? '#f7f7f9' : '#121212');
  const tip = t === 'light' ? 'Switch to dark theme' : 'Switch to light theme';
  if (el('tb-theme-btn')) el('tb-theme-btn').title = tip;
  if (el('rail-theme-btn')) el('rail-theme-btn').title = tip;
}

function uiToggleTheme() {
  const cur = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
  uiApplyTheme(cur === 'light' ? 'dark' : 'light');
}

function uiPinTileHtml(a) {
  const on = a.id === S.curAgent ? ' on' : '', paused = a.paused ? ' paused' : '';
  const u = uiUnreadCount(a.id);
  const live = uiAgentLive(a);
  const badge = live.busy ? '<span class="av-live" title="Working…"><i></i><i></i><i></i></span>' : u > 0 ? `<span class="av-unread">${u}</span>` : '';
  const dotTip = live.status === 'working' ? 'Working' : live.status === 'paused' ? 'Paused' : 'Idle';
  const whyTip = live.queuedWhy ? ` (${live.queuedWhy})` : '';
  const extra = `${live.queued > 0 ? ` · ${live.queued} queued${whyTip}` : ''}${live.waits > 0 ? ` · ${live.waits} wait${live.waits === 1 ? '' : 's'}` : ''}`;
  const elapsed = live.busy ? `<span class="ag-elapsed" data-turn-timer="${live.turnStarted}">${esc(uiFmtElapsed(live.turnStarted, live.turnElapsed))}</span>` : '';
  const qPill = live.queued > 0 ? `<span class="ag-pill q" title="${esc(live.queuedWhy || `${live.queued} queued`)}">Q${live.queued}</span>` : '';
  const wPill = live.waits > 0 ? `<span class="ag-pill w" title="${live.waits} open event wait${live.waits === 1 ? '' : 's'}">W${live.waits}</span>` : '';
  const subHtml = (elapsed || qPill || wPill)
    ? `<span class="ag-meta-badges" style="justify-content:center">${elapsed}${qPill}${wPill}</span>`
    : esc(a.title || a.provider);
  return `<div class="pin-tile${on}${paused}${live.busy ? ' busy' : ''}" draggable="true" data-ag="${esc(a.id)}" title="${esc(a.name)}${a.title ? ' — ' + a.title : ''} (${dotTip}${extra})"><button class="pin-new-btn" title="New chat with ${esc(a.name)}" onclick="event.stopPropagation();uiStartNewChat(${ja(a.id)})">+</button><div class="pin-av-wrap">${uiAvatarSvg(a, 44)}<span class="st-dot ${live.status}" title="${dotTip}"></span>${badge}</div><div class="pin-name">${esc(a.name)}</div><div class="pin-sub">${subHtml}</div></div>`;
}

function uiAgentRowHtml(a) {
  const on = a.id === S.curAgent ? ' on' : '', paused = a.paused ? ' paused' : '';
  const u = uiUnreadCount(a.id), prev = uiAgentPreview(a);
  const live = uiAgentLive(a);
  const badge = live.busy ? '<span class="av-live" title="Working…"><i></i><i></i><i></i></span>' : u > 0 ? `<span class="av-unread">${u}</span>` : '';
  const role = a.title && !live.queued && !live.waits ? `<span class="ag-row-role">${esc(a.title)}</span>` : '';
  const dotTip = live.status === 'working' ? 'Working' : live.status === 'paused' ? 'Paused' : 'Idle';
  const qBadge = live.queued > 0 ? `<span class="ag-pill q" title="${esc(live.queuedWhy || `${live.queued} queued`)}">Q${live.queued}</span>` : '';
  const wBadge = live.waits > 0 ? `<span class="ag-pill w" title="${live.waits} open event wait${live.waits === 1 ? '' : 's'}">W${live.waits}</span>` : '';
  const relTs = uiFmtRelTime(live.lastAct || prev.ms);
  const subBadges = (qBadge || wBadge) ? `<span class="ag-meta-badges">${qBadge}${wBadge}</span>` : '';
  const prevHtml = live.busy
    ? `Working · <span class="ag-elapsed" data-turn-timer="${live.turnStarted}">${esc(uiFmtElapsed(live.turnStarted, live.turnElapsed))}</span>`
    : esc(prev.text);
  return `<div class="ag-row${on}${paused}${u > 0 ? ' has-unread' : ''}${live.busy ? ' busy' : ''}" draggable="true" data-ag="${esc(a.id)}"><div class="ag-row-av">${uiAvatarSvg(a, 34)}<span class="st-dot ${live.status}" title="${dotTip}"></span>${badge}</div><div class="ag-row-body"><div class="ag-row-top"><div class="ag-row-title"><span class="ag-row-name">${esc(a.name)}</span>${role}</div><div class="ag-meta-badges"><span class="ag-row-time" title="Last activity">${esc(relTs)}</span><button class="ag-new-btn" title="+ New chat" onclick="event.stopPropagation();uiStartNewChat(${ja(a.id)})">+</button></div></div><div class="ag-row-sub"><div class="ag-row-prev">${prevHtml}</div>${subBadges}</div></div></div>`;
}

const FOLDER_SVG = '<svg class="sec-folder" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35"><path d="M2 4.5C2 3.7 2.7 3 3.5 3H6.2L7.5 4.4H12.5C13.3 4.4 14 5.1 14 5.9V11.5C14 12.3 13.3 13 12.5 13H3.5C2.7 13 2 12.3 2 11.5V4.5Z"/></svg>';

function uiRenderSidebar(box, bySec) {
  uiComputeUnreads();
  const q = UI.search.trim().toLowerCase();
  const all = (S.agents || []).filter((a) => uiMatchesSearch(a, q));
  const totalUnread = (S.agents || []).reduce((n, a) => n + uiUnreadCount(a.id), 0);
  const uc = el('ag-unread-cnt');
  if (uc) { uc.textContent = totalUnread; uc.style.display = totalUnread > 0 ? 'inline-flex' : 'none'; }
  const rb = el('rail-ag-badge');
  if (rb) { rb.textContent = totalUnread > 99 ? '99+' : String(totalUnread); rb.classList.toggle('show', totalUnread > 0); }

  const busyIds = (S.runs || []).filter((r) => r.status === 'running' || r.status === 'queued').map((r) => r.agent_id).join(',');
  const sig = `${S.curAgent}|${UI.filter}|${q}|${totalUnread}|${busyIds}|${[...UI.collapsed].join(',')}|${[...UI.pinned].join(',')}|${all.map((a) => {
    const lv = uiAgentLive(a);
    return `${a.id}:${a.name}:${a.section}:${a.paused}:${a.avatar_hue ?? -1}:${lv.status}:${lv.turnStarted}:${lv.queued}:${lv.queuedWhy}:${lv.waits}:${lv.lastAct}:${UI.colors[a.id] || ''}:${uiUnreadCount(a.id)}:${uiAgentPreview(a).ms}`;
  }).join(',')}`;
  if (box._uiSig === sig) return;
  box._uiSig = sig;
  const list = UI.filter === 'unread' ? all.filter((a) => uiUnreadCount(a.id) > 0) : all;
  if (!list.length) {
    box.innerHTML = `<div class="muted" style="padding:14px 10px">${UI.filter === 'unread' ? 'No unread agents.' : q ? 'No agents match your search.' : 'No agents yet. Click + to create one.'}</div>`;
    return;
  }

  // Pinned top 3-column grid: explicit pinned/founders agents, or first 3 when > 5 agents exist.
  let pinned = list.filter(uiIsPinned);
  if (!pinned.length && list.length >= 6 && !q && UI.filter === 'all') pinned = list.slice(0, 6);
  const pinIds = new Set(pinned.map((a) => a.id));

  let html = '';
  if (pinned.length) html += `<div class="pin-grid">${pinned.map(uiPinTileHtml).join('')}</div>`;

  const secNames = Object.keys(bySec);
  for (const sec of secNames) {
    const rawItems = bySec[sec] || [];
    const items = rawItems.filter((a) => !pinIds.has(a.id) && uiMatchesSearch(a, q) && (UI.filter !== 'unread' || uiUnreadCount(a.id) > 0));
    if (!items.length && (q || UI.filter === 'unread' || rawItems.length > 0 || sec.toLowerCase() === 'pinned')) continue;
    const isCol = UI.collapsed.has(sec);
    const secUnread = items.reduce((n, a) => n + uiUnreadCount(a.id), 0);
    html += `<div class="sec-row" data-sec="${esc(sec)}" data-sec-toggle="${esc(sec)}"><div class="sec-left"><span>${esc(sec)}</span>${isCol ? `<span class="sec-cnt">(${items.length})</span>` : ''}</div><div class="sec-right">${secUnread > 0 ? `<span class="sec-unread">${secUnread}</span>` : ''}${FOLDER_SVG}</div></div>`;
    if (!isCol) html += items.map(uiAgentRowHtml).join('');
  }
  box.innerHTML = html;
}

// Top browser-style multi-thread tab strip
function uiRenderTopTabs() {
  const bar = el('top-tabs');
  if (!bar) return;
  if (S.tab !== 'chat') {
    const label = (typeof TITLES !== 'undefined' && TITLES[S.tab]) || S.tab;
    bar.innerHTML = `<button class="tb-tab" onclick="go('chat')">← Agents</button><span class="tb-tab on" style="cursor:default">${esc(label)}</span>`;
    return;
  }
  const ag = (S.agents || []).find((a) => a.id === S.curAgent);
  const ths = S.threads || [];
  let html = '';
  if (ag) {
    html += `<button class="tb-tab${!S.curThread ? ' on' : ''}" onclick="go('chat')" title="${esc(ag.name)}"><span class="tb-tab-av">${uiAvatarSvg(ag, 16)}</span><span class="tb-lbl">${esc(ag.name)}</span></button>`;
  }
  const maxTabs = window.innerWidth < 640 ? 1 : window.innerWidth < 1360 ? 2 : 3;
  const shown = ths.slice(0, maxTabs);
  if (S.curThread && !shown.some((t) => t.id === S.curThread)) {
    const active = ths.find((t) => t.id === S.curThread);
    if (active) shown[shown.length - 1] = active;
  }
  let activeIsNew = false;
  for (const t of shown) {
    const on = t.id === S.curThread ? ' on' : '';
    const title = t.title || 'New thread';
    if (on && /^new (thread|chat)$/i.test(title.trim())) activeIsNew = true;
    const ico = t.pinned
      ? '<svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M5 3h6l-1 4 2 2H4l2-2-1-4zM8 9v4.5"/></svg>'
      : '⎇';
    html += `<button class="tb-tab${on}" onclick="openThread(${ja(t.id)})" title="${esc(title)}"><span style="opacity:.55;font-size:11px">${ico}</span><span class="tb-lbl">${esc(title)}</span><span class="tb-x" title="Delete thread" onclick="event.stopPropagation();deleteThreadUI(${ja(t.id)})">×</span></button>`;
  }
  html += '<span class="tb-sep" aria-hidden="true"></span>';
  if (!activeIsNew) {
    html += `<button class="tb-tab tb-pin tb-new-btn" onclick="newThread()" title="New thread"><span style="opacity:.65">✎</span><span class="tb-lbl">New thread</span></button>`;
  }
  html += `<button class="icon-btn" onclick="newThread()" title="New thread">+</button>`;
  if (ths.length) {
    html += `<button class="tb-tab tb-pin" id="tb-more-btn" onclick="uiToggleThreadsMenu(this)" title="All threads"><span>▾ ${ths.length}<span class="tb-more-word"> thread${ths.length === 1 ? '' : 's'}</span></span></button>`;
  }
  bar.innerHTML = html;
  const sub = el('chat-subbar');
  if (sub) sub.classList.toggle('show', !!S.activeRunId);
  const trBtn = el('tb-trace-btn');
  if (trBtn) trBtn.style.display = S.lastTrace ? 'inline-flex' : 'none';
  uiSyncNavArrows();
}

function uiSyncNavArrows() {
  const back = el('tb-back'), fwd = el('tb-fwd');
  if (back) back.disabled = UI.histIdx <= 0;
  if (fwd) fwd.disabled = UI.histIdx < 0 || UI.histIdx >= UI.hist.length - 1;
}

function uiToggleThreadsMenu(btn) {
  const pop = el('threads-pop');
  if (!pop) return;
  if (pop.classList.contains('on')) { pop.classList.remove('on'); return; }
  const r = btn.getBoundingClientRect();
  pop.style.left = `${Math.min(window.innerWidth - 310, Math.max(8, Math.round(r.left)))}px`;
  pop.style.top = `${Math.round(r.bottom + 6)}px`;
  pop.classList.add('on');
}

// Provider Usage Rings in Far-Left Slim Rail + Usage Workspace Header
const RING_COLORS = { claude: '#f97316', codex: '#34d399', gemini: '#60a5fa', opencode: '#c084fc', mock: '#8b93a7' };
const RING_MARKS = {
  claude: '<g stroke="var(--ring-mark)" stroke-width="1.35" stroke-linecap="round"><path d="M14 8.8v10.4M8.8 14h10.4M10.3 10.3l7.4 7.4M17.7 10.3l-7.4 7.4"/></g>',
  codex: '<g fill="none" stroke="var(--ring-mark)" stroke-width="1.25"><circle cx="14" cy="14" r="4.1"/><path d="M14 9.9c2 0 3.4 1.6 3.1 3.7M17.5 16c-1 1.7-3.1 2.2-4.8 1.2M10.5 16c-1-1.7-.4-3.8 1.3-4.8"/></g>',
  gemini: '<path d="M14 8.2L15.6 12.4L19.8 14L15.6 15.6L14 19.8L12.4 15.6L8.2 14L12.4 12.4Z" fill="var(--ring-mark)"/>',
  opencode: '<g fill="none" stroke="var(--ring-mark)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M10.4 11.4l2.7 2.6-2.7 2.6M14.4 16.6h3.2"/></g>',
  mock: '<circle cx="14" cy="14" r="3.2" fill="none" stroke="var(--ring-mark)" stroke-width="1.4"/>',
};

function uiRingSvg(color, pct, id, sz) {
  const c = 2 * Math.PI * 11.2, clamped = Math.max(0, Math.min(1, pct));
  const arc = clamped > 0
    ? `<circle cx="14" cy="14" r="11.2" fill="none" stroke="${color}" stroke-width="2.1" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - Math.max(0.06, clamped))).toFixed(1)}" transform="rotate(-90 14 14)"/>`
    : '';
  const mark = RING_MARKS[id] || `<text x="14" y="17.5" text-anchor="middle" fill="var(--ring-mark)" font-size="9" font-weight="700" font-family="sans-serif">${esc(String(id || '?').slice(0, 1).toUpperCase())}</text>`;
  const wh = sz ? ` width="${sz}" height="${sz}"` : '';
  return `<svg viewBox="0 0 28 28"${wh} aria-hidden="true"><circle cx="14" cy="14" r="11.2" fill="var(--ring-fill)" stroke="var(--ring-track)" stroke-width="2.1"/>${arc}${mark}</svg>`;
}

async function uiRefreshRings() {
  const u = await api('/api/usage').catch(() => null);
  if (u) {
    if (u.summary) UI.usage = u.summary;
    if (typeof UX !== 'undefined') { UX.usageData = u; UX.usageTs = Date.now(); }
  }
  const box = el('rail-rings');
  if (!box) return;
  const byP = {};
  ((UI.usage && UI.usage.by_provider) || []).forEach((p) => { byP[p.provider] = p; });
  const seen = new Set(['claude', 'codex', 'gemini', 'opencode']);
  Object.keys(byP).forEach((k) => { if (k !== 'mock') seen.add(k); });
  const shown = [...seen].slice(0, 4);
  const totTok = ((UI.usage && UI.usage.total_input_tokens) || 0) + ((UI.usage && UI.usage.total_output_tokens) || 0);
  const maxTok = Math.max(1000, ...Object.values(byP).map((x) => (x.input_tokens || 0) + (x.output_tokens || 0)));
  let html = '';
  for (const id of shown) {
    const row = byP[id] || { input_tokens: 0, output_tokens: 0, turns: 0 };
    const tok = (row.input_tokens || 0) + (row.output_tokens || 0);
    const pct = tok > 0 ? Math.min(0.96, Math.max(0.12, tok / maxTok)) : 0;
    const share = totTok > 0 && tok > 0 ? ` (${Math.round((tok / totTok) * 100)}%)` : '';
    const tip = `${id[0].toUpperCase() + id.slice(1)}: ${fmtN(tok)} tokens${share} · ${row.turns || 0} turns`;
    html += `<button class="ring-btn" onclick="go('usage')" title="${esc(tip)}">${uiRingSvg(RING_COLORS[id] || '#8b93a7', pct, id)}</button>`;
  }
  const turns = (UI.usage && UI.usage.total_turns) || 0;
  const pillLbl = totTok >= 1000000 ? (totTok / 1000000).toFixed(1) + 'M' : totTok >= 1000 ? (totTok / 1000).toFixed(1) + 'k' : String(turns);
  html += `<button class="ring-pill" onclick="go('usage')" title="Total: ${fmtN(totTok)} tokens · ${turns} turns">${esc(pillLbl)}</button>`;
  box.innerHTML = html;
  uiRenderUsageRingCards(shown, byP, maxTok);
}

function uiRenderUsageRingCards(shown, byP, maxTok) {
  const host = el('u-rings');
  if (!host) return;
  const sumTok = Object.values(byP).reduce((a, x) => a + (x.input_tokens || 0) + (x.output_tokens || 0), 0) || 0;
  host.innerHTML = shown.map((id) => {
    const row = byP[id] || { input_tokens: 0, output_tokens: 0, cached_tokens: 0, turns: 0 };
    const tok = (row.input_tokens || 0) + (row.output_tokens || 0);
    const pct = tok > 0 ? Math.min(0.96, Math.max(0.10, tok / maxTok)) : 0;
    const share = sumTok > 0 && tok > 0 ? `${Math.round((tok / sumTok) * 100)}% of total` : 'idle';
    const sub = row.turns > 0 ? `${row.turns} turn${row.turns === 1 ? '' : 's'} · ${share}` : 'No usage yet';
    return `<div class="usage-ring-card"><div style="width:40px;height:40px;flex:0 0 40px">${uiRingSvg(RING_COLORS[id] || '#8b93a7', pct, id, 40)}</div><div class="col" style="gap:2px"><strong style="text-transform:capitalize">${esc(id)}</strong><span class="mono" style="font-size:12.5px">${fmtN(tok)} <span class="muted">tokens</span></span><span class="muted" style="font-size:11.5px">${esc(sub)}</span></div></div>`;
  }).join('');
}

async function uiRefreshAllThreads() {
  const all = await api('/api/threads').catch(() => []);
  if (!Array.isArray(all)) return;
  const by = {};
  for (const t of all) {
    if (t.archived) continue;
    (by[t.agent_id] ||= []).push(t);
  }
  for (const k of Object.keys(by)) by[k].sort((a, b) => (b.updated_ms || 0) - (a.updated_ms || 0));
  UI.threadsByAgent = by;
  if (typeof renderAgentList === 'function') renderAgentList();
}

function uiToggleSidebar() {
  if (window.innerWidth <= 820) { toggleSide(); return; }
  el('shell').classList.toggle('side-collapsed');
}

function uiToggleInspector() {
  const sh = el('shell');
  if (window.innerWidth <= 980) {
    const on = sh.classList.toggle('insp-mob-open');
    el('backdrop').classList.toggle('on', on);
    return;
  }
  sh.classList.toggle('insp-closed');
}

function uiSetFilter(mode) {
  UI.filter = mode;
  el('ag-f-all')?.classList.toggle('on', mode === 'all');
  el('ag-f-unread')?.classList.toggle('on', mode === 'unread');
  if (typeof renderAgentList === 'function') renderAgentList();
}

function uiSearchAgents(v) {
  UI.search = v || '';
  if (typeof renderAgentList === 'function') renderAgentList();
}

function uiOpenNewAgentModal() {
  showModal(`<h3>New agent</h3>
    <div class="col">
      <input id="na-name" placeholder="Name (e.g. Research Assistant)">
      <input id="na-title" placeholder="Title / role">
      <div class="row nw">
        <select id="na-prov"><option value="claude">claude</option><option value="codex">codex</option><option value="gemini">gemini</option><option value="opencode">opencode</option><option value="mock">mock</option></select>
        <input id="na-sec" placeholder="Section" value="general">
      </div>
      <textarea id="na-inst" placeholder="Instructions (optional)"></textarea>
    </div>
    <div class="row sp"><button onclick="closeModal()">Cancel</button><button class="pri" onclick="uiCreateAgentModal()">Create agent</button></div>`);
  setTimeout(() => el('na-name')?.focus(), 40);
}

async function uiCreateAgentModal() {
  const name = el('na-name').value.trim();
  if (!name) { toast('Agent name required'); return; }
  const r = await api('/api/agents/new', { method: 'POST', body: JSON.stringify({ name, title: el('na-title').value, section: el('na-sec').value || 'general', provider: el('na-prov').value, workspace: '.', instructions: el('na-inst').value, browser_enabled: true }) });
  if (r && r.ok === false) { toast(r.error || 'Could not create agent'); return; }
  closeModal(); toast(`${name} created`);
  S.curAgent = r.id || S.curAgent;
  await loadChatTab();
}

function uiPushHist(entry) {
  const cur = UI.hist[UI.histIdx];
  if (cur && cur.tab === entry.tab && cur.agent === entry.agent) { uiSyncNavArrows(); return; }
  UI.hist = UI.hist.slice(0, UI.histIdx + 1);
  UI.hist.push(entry);
  UI.histIdx = UI.hist.length - 1;
  uiSyncNavArrows();
}

function uiNavHist(delta) {
  const next = UI.histIdx + delta;
  if (next < 0 || next >= UI.hist.length) return;
  UI.histIdx = next;
  const h = UI.hist[next];
  if (h.agent) S.curAgent = h.agent;
  go(h.tab);
  uiSyncNavArrows();
}

function uiSyncShellMode(tab) {
  const sh = el('shell');
  if (!sh) return;
  sh.classList.toggle('non-chat', tab !== 'chat');
  document.querySelectorAll('.rail-nav button[data-tab], .rail-bot button[data-tab]').forEach((b) => {
    b.classList.toggle('on', b.dataset.tab === tab);
  });
  uiRenderTopTabs();
  if (tab === 'chat' && typeof uiSyncInspector === 'function') uiSyncInspector();
  uiPushHist({ tab, agent: S.curAgent });
}

function uiWireChrome() {
  document.addEventListener('click', (e) => {
    const sec = e.target.closest('[data-sec-toggle]');
    if (sec) {
      const name = sec.dataset.secToggle;
      if (UI.collapsed.has(name)) UI.collapsed.delete(name); else UI.collapsed.add(name);
      uiSaveSet('bb_sec_col', UI.collapsed);
      if (typeof renderAgentList === 'function') renderAgentList();
      return;
    }
    const pop = el('threads-pop');
    if (pop && pop.classList.contains('on') && !e.target.closest('#threads-pop') && !e.target.closest('#tb-more-btn')) {
      pop.classList.remove('on');
    }
  });
  const agBox = el('c-agents');
  if (agBox) {
    agBox.addEventListener('contextmenu', (e) => {
      const row = e.target.closest('[data-ag]');
      if (!row) return;
      e.preventDefault();
      uiTogglePin(row.dataset.ag);
      toast(UI.pinned.has(row.dataset.ag) ? 'Pinned to top grid' : 'Unpinned from top grid');
    });
  }
  setTimeout(() => { uiRefreshFleetStatus(true); uiStartFleetStatusSSE(); }, 60);
  setTimeout(() => { uiRefreshRings(); uiRefreshAllThreads(); }, 180);
  setInterval(uiRefreshRings, 45000);
  setInterval(() => {
    if (!UI.statusSseOk || (Date.now() - UI.statusSseLastMs > 8000)) uiRefreshFleetStatus(false);
  }, 10000);
  uiApplyTheme(document.documentElement.dataset.theme || 'dark');
}

window.addEventListener('DOMContentLoaded', uiWireChrome);
