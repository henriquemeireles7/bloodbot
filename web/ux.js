// BloodBot Daily-Driver UX: Usage cockpit, tool-step grouping, voice dictation,
// jump-to-bottom, resizable panes, Cmd+K command palette, and right-pane previews.
'use strict';

const UX = {
  usageRange: 'all',
  usageData: null,
  usageTs: 0,
  cmdkIdx: 0,
  cmdkItems: [],
  micRec: null,
  micOn: false,
  nearBottom: true,
};

// --- Formatting helpers ---
function uiFmtChatTime(ms) {
  if (!ms) return '';
  const d = new Date(ms), now = new Date();
  const hm = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (d.toDateString() === now.toDateString()) return hm;
  return `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${hm}`;
}

function uiFmtDur(ms) {
  const n = Number(ms || 0);
  if (n <= 0) return '0 ms';
  if (n < 1000) return `${Math.round(n)} ms`;
  if (n < 60000) return `${(n / 1000).toFixed(n < 10000 ? 1 : 0)}s`;
  const m = Math.floor(n / 60000), s = Math.round((n % 60000) / 1000);
  return s ? `${m}m ${s}s` : `${m}m`;
}

function uiFmtModelName(id) {
  const s = String(id || '').trim();
  if (!s) return 'Default';
  const low = s.toLowerCase();
  if (low === 'gemini-neon-high') return 'Gemini Neon · High';
  if (low === 'gemini-neon-medium') return 'Gemini Neon · Medium';
  if (low === 'gemini-neon-low') return 'Gemini Neon · Low';
  if (low === 'gemini-carbon-high') return 'Gemini Carbon · High';
  if (low.startsWith('claude-')) {
    return s.replace(/^claude-/, 'Claude ')
      .replace(/-(\d+)-(\d+)(?:-|$)/, ' $1.$2 ')
      .replace(/-/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase())
      .replace(/\s+/g, ' ').trim();
  }
  if (low.startsWith('gpt-')) return s.replace(/^gpt-/i, 'GPT-').replace(/-/g, ' ');
  if (low.startsWith('o1') || low.startsWith('o3') || low.startsWith('o4')) return s.toUpperCase();
  return s.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

// --- Friendly Tool Step Cards & Multi-Step Grouping ---
function uiToolLabel(name) {
  const raw = String(name || 'tool').trim();
  const clean = raw.replace(/^(mock|openbot|bloodbot|mcp|default_api)[._:/]/i, '');
  const map = {
    echo: 'Echo test',
    run_command: 'Run command',
    bash: 'Run shell',
    shell: 'Run shell',
    read_file: 'Read file',
    write_file: 'Write file',
    edit_file: 'Edit file',
    search_web: 'Web search',
    search_code: 'Search code',
    list_files: 'List files',
    navigate: 'Open page',
    snapshot: 'Inspect page',
    click: 'Click element',
    type: 'Type text',
    screenshot: 'Capture screen',
  };
  if (map[clean.toLowerCase()]) return map[clean.toLowerCase()];
  return clean.replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function uiToolIcon(name) {
  const n = String(name || '').toLowerCase();
  if (/cmd|command|bash|shell|exec|run/.test(n)) {
    return '<svg class="tc-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45"><path d="M3 5l3 3-3 3M8 11h5"/></svg>';
  }
  if (/file|read|write|edit|patch|grep|find/.test(n)) {
    return '<svg class="tc-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45"><path d="M4 2.5h5.5L12.5 5.5v8h-8.5z"/><path d="M9.5 2.5v3h3"/></svg>';
  }
  if (/web|search|http|fetch|browser|nav|url|click|snap/.test(n)) {
    return '<svg class="tc-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45"><circle cx="8" cy="8" r="5.5"/><path d="M2.8 8h10.4M8 2.5c1.6 1.6 1.6 9.4 0 11M8 2.5c-1.6 1.6-1.6 9.4 0 11"/></svg>';
  }
  return '<svg class="tc-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45"><path d="M10.5 3.2a3 3 0 0 0-3.7 3.8L3.2 10.6a1.4 1.4 0 0 0 2 2l3.6-3.6a3 3 0 0 0 3.8-3.7l-1.7 1.7-1.6-1.6z"/></svg>';
}

function uiToolCardHtml(t) {
  const st = t.status === 'error' ? 'error' : t.status === 'running' ? 'running' : 'ok';
  const lbl = uiToolLabel(t.name);
  const rawName = String(t.name || 'tool');
  const io = (label, v) => v ? `<div class="tc-lbl">${label}</div><pre>${esc(v)}</pre>` : '';
  const stTxt = st === 'running' ? 'running…' : st === 'error' ? 'failed' : 'done';
  return `<details class="toolcard tc-${st}"><summary><span class="tc-chev">›</span>${uiToolIcon(rawName)}<span class="tc-dot"></span><strong title="${esc(rawName)}">${esc(lbl)}</strong><span class="tc-in mono">${esc(String(t.input || '').slice(0, 96))}</span><span class="tc-st">${stTxt}</span></summary>${io('Input', t.input)}${io('Output', t.output)}</details>`;
}

function uiRenderToolGroup(calls) {
  if (!Array.isArray(calls) || !calls.length) return '';
  if (calls.length === 1) return uiToolCardHtml(calls[0]);
  const running = calls.filter((c) => c.status === 'running').length;
  const errs = calls.filter((c) => c.status === 'error').length;
  const st = errs ? 'error' : running ? 'running' : 'ok';
  const title = running
    ? `Working on step ${calls.length - running + 1} of ${calls.length}…`
    : `Ran ${calls.length} steps${errs ? ` · ${errs} failed` : ''}`;
  const preview = calls.slice(-2).map((c) => uiToolLabel(c.name)).join(' → ');
  return `<details class="tool-group tc-${st}"${running ? ' open' : ''}><summary><span class="tc-chev">›</span><span class="tc-dot"></span><strong>${esc(title)}</strong><span class="tc-in">${esc(preview)}</span><span class="tc-st">${running ? 'live' : errs ? 'error' : 'done'}</span></summary><div class="tool-group-list">${calls.map(uiToolCardHtml).join('')}</div></details>`;
}

// --- Usage Cockpit (Time Range, Resolved Agent Names, Colored Bars, Sparkline) ---
const USAGE_PROV_COLORS = { claude: '#f97316', codex: '#34d399', gemini: '#60a5fa', opencode: '#c084fc', mock: '#8b93a7' };

function uiSetUsageRange(range) {
  UX.usageRange = range || 'all';
  document.querySelectorAll('#u-range button').forEach((b) => b.classList.toggle('on', b.dataset.range === UX.usageRange));
  if (UX.usageData) uiRenderUsageView(UX.usageData);
}

function uiUsageBars(items, labelFn, valFn, subFn, colorFn) {
  if (!items.length) return '<div class="muted" style="padding:8px 2px">No usage recorded in this window.</div>';
  const total = items.reduce((a, x) => a + Math.max(0, valFn(x)), 0) || 1;
  const max = Math.max(1, ...items.map(valFn));
  return `<div class="u-bars">${items.map((it) => {
    const val = Math.max(0, valFn(it));
    const pct = Math.max(3, Math.round((val / max) * 100));
    const share = Math.round((val / total) * 100);
    const col = colorFn(it) || '#60a5fa';
    return `<div class="u-bar-row"><div class="u-bar-lbl">${labelFn(it)}</div><div class="u-bar-track"><div class="u-bar-fill" style="width:${pct}%;background:${col}"></div></div><div class="u-bar-val mono">${esc(subFn(it))} <span class="u-bar-pct">${share}%</span></div></div>`;
  }).join('')}</div>`;
}

function uiUsageSparkline(events) {
  if (!events.length) return '<div class="muted" style="padding:10px 2px">Activity trend appears once turns are recorded.</div>';
  const sorted = [...events].sort((a, b) => (a.created_ms || 0) - (b.created_ms || 0));
  const buckets = new Map();
  const byDay = UX.usageRange === '30d' || UX.usageRange === 'all';
  for (const e of sorted) {
    const d = new Date(e.created_ms || Date.now());
    const key = byDay
      ? `${d.getMonth() + 1}/${d.getDate()}`
      : `${d.getHours().toString().padStart(2, '0')}:00`;
    const cur = buckets.get(key) || { label: key, tokens: 0, turns: 0 };
    cur.tokens += (e.input_tokens || 0) + (e.output_tokens || 0);
    cur.turns += 1;
    buckets.set(key, cur);
  }
  const pts = [...buckets.values()].slice(-14);
  const maxT = Math.max(1, ...pts.map((p) => p.tokens));
  const W = 960, H = 92, padB = 20, span = H - padB - 10;
  const slot = W / Math.max(1, pts.length), bw = Math.min(34, Math.max(10, slot * 0.42));
  let svg = `<line x1="0" y1="${H - padB}" x2="${W}" y2="${H - padB}" stroke="var(--bd2)" stroke-width="1"/>`;
  pts.forEach((p, i) => {
    const cx = i * slot + slot / 2;
    const h = Math.max(4, Math.round((p.tokens / maxT) * span));
    const y = H - padB - h;
    svg += `<rect x="${(cx - bw / 2).toFixed(1)}" y="${y}" width="${bw.toFixed(1)}" height="${h}" rx="4" fill="#60a5fa" opacity="0.85"><title>${esc(p.label)}: ${fmtN(p.tokens)} tokens · ${p.turns} turns</title></rect>`;
    if (pts.length <= 10 || i % 2 === 0 || i === pts.length - 1) {
      svg += `<text x="${cx.toFixed(1)}" y="${H - 5}" text-anchor="middle" fill="var(--tx3)" font-size="11" font-family="sans-serif">${esc(p.label)}</text>`;
    }
  });
  return `<svg width="100%" viewBox="0 0 ${W} ${H}" style="display:block;max-height:104px">${svg}</svg>`;
}

function uiAgentById(id) {
  return (S.agents || []).find((a) => a.id === id) || null;
}

function uiRenderUsageView(d) {
  UX.usageData = d;
  const agMap = new Map();
  (S.agents || []).forEach((a) => agMap.set(a.id, a));
  const getAg = (id) => agMap.get(id) || null;
  const allEv = Array.isArray(d.events) ? d.events : [];
  const cutMap = { '24h': 86400e3, '7d': 7 * 86400e3, '30d': 30 * 86400e3 };
  const cut = cutMap[UX.usageRange] ? (Date.now() - cutMap[UX.usageRange]) : 0;
  const ev = cut ? allEv.filter((e) => (e.created_ms || 0) >= cut) : allEv;

  const s = UX.usageRange === 'all' && d.summary ? d.summary : (() => {
    const byP = {}, byA = {};
    let turns = 0, inp = 0, cac = 0, out = 0, dur = 0;
    for (const e of ev) {
      turns++; inp += e.input_tokens || 0; cac += e.cached_tokens || 0; out += e.output_tokens || 0; dur += e.duration_ms || 0;
      const p = (byP[e.provider] ||= { provider: e.provider, input_tokens: 0, output_tokens: 0, cached_tokens: 0, turns: 0, duration_ms: 0 });
      p.input_tokens += e.input_tokens || 0; p.output_tokens += e.output_tokens || 0; p.cached_tokens += e.cached_tokens || 0; p.turns++; p.duration_ms += e.duration_ms || 0;
      const ag = getAg(e.agent_id);
      const a = (byA[e.agent_id] ||= { agent_id: e.agent_id, agent_name: ag ? ag.name : e.agent_id, input_tokens: 0, output_tokens: 0, turns: 0 });
      a.input_tokens += e.input_tokens || 0; a.output_tokens += e.output_tokens || 0; a.turns++;
    }
    return { total_turns: turns, total_input_tokens: inp, total_cached_tokens: cac, total_output_tokens: out, total_duration_ms: dur, by_provider: Object.values(byP), by_agent: Object.values(byA) };
  })();

  el('b-usg').textContent = s.total_turns || 0;
  const cacheRate = s.total_input_tokens > 0 ? `${Math.round(((s.total_cached_tokens || 0) / s.total_input_tokens) * 100)}% cache hit` : 'no input yet';
  const avgDur = s.total_turns > 0 ? `avg ${uiFmtDur((s.total_duration_ms || 0) / s.total_turns)} / turn` : 'no turns yet';
  el('u-kpis').innerHTML = [
    ['Turns', fmtN(s.total_turns), UX.usageRange === 'all' ? 'all time' : `last ${UX.usageRange}`],
    ['Input', fmtN(s.total_input_tokens), cacheRate],
    ['Cached', fmtN(s.total_cached_tokens), 'prompt reuse'],
    ['Output', fmtN(s.total_output_tokens), 'generated'],
    ['Total time', uiFmtDur(s.total_duration_ms || 0), avgDur],
  ].map(([l, v, sub]) => `<div class="card kpi"><div class="muted">${l}</div><div class="val">${esc(v)}</div><div class="sub">${esc(sub)}</div></div>`).join('');

  el('u-prov-svg').innerHTML = uiUsageBars(
    s.by_provider || [],
    (x) => `<span class="u-dot" style="background:${USAGE_PROV_COLORS[x.provider] || '#8b93a7'}"></span><span style="text-transform:capitalize">${esc(x.provider)}</span>`,
    (x) => (x.input_tokens || 0) + (x.output_tokens || 0),
    (x) => `${fmtN((x.input_tokens || 0) + (x.output_tokens || 0))} · ${x.turns}t`,
    (x) => USAGE_PROV_COLORS[x.provider] || '#8b93a7',
  );
  el('u-ag-svg').innerHTML = uiUsageBars(
    s.by_agent || [],
    (x) => {
      const ag = getAg(x.agent_id);
      const name = (ag && ag.name) || x.agent_name || x.agent_id;
      const av = ag && typeof uiAvatarSvg === 'function' ? uiAvatarSvg(ag, 18) : '';
      return `${av}<span>${esc(name)}</span>`;
    },
    (x) => (x.input_tokens || 0) + (x.output_tokens || 0),
    (x) => `${fmtN((x.input_tokens || 0) + (x.output_tokens || 0))} · ${x.turns}t`,
    (x) => {
      const ag = getAg(x.agent_id);
      return (ag && typeof uiPalette === 'function') ? uiPalette(ag).bg : '#60a5fa';
    },
  );
  const spark = el('u-spark');
  if (spark) spark.innerHTML = uiUsageSparkline(ev);

  if (typeof uiRenderUsageRingCards === 'function') {
    const byP = {};
    (s.by_provider || []).forEach((p) => { byP[p.provider] = p; });
    const shown = ['claude', 'codex', 'gemini', 'opencode'];
    const maxTok = Math.max(1000, ...Object.values(byP).map((x) => (x.input_tokens || 0) + (x.output_tokens || 0)));
    uiRenderUsageRingCards(shown, byP, maxTok);
  }

  el('u-rows').innerHTML = ev.map((e) => {
    const ag = getAg(e.agent_id);
    const agName = ag ? ag.name : (e.agent_name || e.agent_id);
    const av = ag && typeof uiAvatarSvg === 'function' ? uiAvatarSvg(ag, 18) : '';
    const provCol = USAGE_PROV_COLORS[e.provider] || '#8b93a7';
    return `<tr><td class="mono muted">${esc(uiFmtChatTime(e.created_ms))}</td><td><div class="u-ag-cell">${av}<span>${esc(agName)}</span></div></td><td><span class="badge" style="color:${provCol};background:rgba(255,255,255,0.05)">${esc(e.provider)}</span></td><td class="mono">${esc(uiFmtModelName(e.model || ''))}</td><td class="mono">${fmtN(e.input_tokens)} / ${fmtN(e.cached_tokens)} / ${fmtN(e.output_tokens)}</td><td class="mono">${esc(uiFmtDur(e.duration_ms))}</td><td><span class="badge ${e.status === 'ok' ? 'ok' : 'red'}">${esc(e.status)}</span></td></tr>`;
  }).join('') || '<tr><td colspan="7" class="muted">No usage events in this window.</td></tr>';
}

async function loadUsage(force) {
  if (!force && UX.usageData && (Date.now() - UX.usageTs) < 15000) {
    uiRenderUsageView(UX.usageData);
    return;
  }
  if (!S.agents || !S.agents.length) {
    const ags = await api('/api/agents?lite=1').catch(() => []);
    if (Array.isArray(ags)) S.agents = ags;
  }
  const d = await api('/api/usage').catch(() => ({ summary: {}, events: [] }));
  UX.usageTs = Date.now();
  uiRenderUsageView(d);
}

// --- Voice Dictation (real Web Speech API; hides button cleanly when unavailable) ---
function uiInitMic() {
  const btn = el('c-mic');
  if (!btn) return;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { btn.style.display = 'none'; return; }
  btn.style.display = 'inline-flex';
  btn.onclick = () => uiToggleMic(SR);
}

function uiToggleMic(SR) {
  const btn = el('c-mic'), inp = el('c-in');
  if (UX.micOn && UX.micRec) { UX.micRec.stop(); return; }
  try {
    const rec = new SR();
    rec.continuous = false; rec.interimResults = true; rec.lang = navigator.language || 'en-US';
    const base = inp ? inp.value : '';
    rec.onstart = () => {
      UX.micOn = true; UX.micRec = rec;
      btn?.classList.add('listening');
      if (inp) inp.placeholder = 'Listening…';
    };
    rec.onresult = (ev) => {
      let txt = '';
      for (let i = 0; i < ev.results.length; i++) txt += ev.results[i][0].transcript;
      if (inp) {
        inp.value = base ? `${base.trimEnd()} ${txt.trim()}` : txt.trim();
        inp.style.height = 'auto'; inp.style.height = Math.min(140, inp.scrollHeight) + 'px';
      }
    };
    rec.onerror = () => { toast('Voice input unavailable'); };
    rec.onend = () => {
      UX.micOn = false; UX.micRec = null;
      btn?.classList.remove('listening');
      const ag = (S.agents || []).find((a) => a.id === S.curAgent);
      if (inp) inp.placeholder = ag ? `Message ${ag.name}…` : 'Message…';
    };
    rec.start();
  } catch { toast('Voice input unavailable'); }
}

// --- Jump-to-bottom floating pill ---
function uiIsNearBottom() {
  const box = el('c-msgs');
  if (!box) return true;
  return (box.scrollHeight - box.scrollTop - box.clientHeight) < 140;
}

function uiUpdateJumpBtn() {
  const btn = el('chat-jump-btn');
  if (!btn) return;
  UX.nearBottom = uiIsNearBottom();
  btn.classList.toggle('show', !UX.nearBottom);
}

function uiScrollToBottom(smooth) {
  const box = el('c-msgs');
  if (!box) return;
  box.scrollTo({ top: box.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  UX.nearBottom = true;
  el('chat-jump-btn')?.classList.remove('show');
}

// --- Resizable Pane Dividers ---
function uiApplySavedWidths() {
  const sw = Number(localStorage.getItem('bb_side_w') || 0);
  const iw = Number(localStorage.getItem('bb_insp_w') || 0);
  if (sw >= 210 && sw <= 380) document.documentElement.style.setProperty('--side-w', `${sw}px`);
  if (iw >= 270 && iw <= 480) document.documentElement.style.setProperty('--insp-w', `${iw}px`);
}

function uiWireResizers() {
  uiApplySavedWidths();
  const bind = (id, cssVar, lsKey, minW, maxW, defW, side) => {
    const h = el(id);
    if (!h || h._wired) return;
    h._wired = true;
    h.addEventListener('dblclick', () => {
      document.documentElement.style.setProperty(cssVar, `${defW}px`);
      localStorage.removeItem(lsKey);
    });
    h.addEventListener('mousedown', (e) => {
      if (window.innerWidth <= 980) return;
      e.preventDefault();
      const startX = e.clientX;
      const cur = parseInt(getComputedStyle(document.documentElement).getPropertyValue(cssVar), 10) || defW;
      h.classList.add('dragging');
      document.body.style.cursor = 'col-resize';
      const move = (ev) => {
        const dx = side === 'left' ? (ev.clientX - startX) : (startX - ev.clientX);
        const next = Math.max(minW, Math.min(maxW, cur + dx));
        document.documentElement.style.setProperty(cssVar, `${next}px`);
      };
      const up = () => {
        h.classList.remove('dragging');
        document.body.style.cursor = '';
        const finalW = parseInt(getComputedStyle(document.documentElement).getPropertyValue(cssVar), 10);
        if (finalW) localStorage.setItem(lsKey, String(finalW));
        window.removeEventListener('mousemove', move);
        window.removeEventListener('mouseup', up);
      };
      window.addEventListener('mousemove', move);
      window.addEventListener('mouseup', up);
    });
  };
  bind('res-side', '--side-w', 'bb_side_w', 210, 380, 262, 'left');
  bind('res-insp', '--insp-w', 'bb_insp_w', 270, 480, 336, 'right');
}

// --- Cmd+K / Ctrl+K Command Palette ---
function uiOpenCmdK() {
  const bg = el('cmdk-bg'), inp = el('cmdk-in');
  if (!bg || !inp) return;
  bg.classList.add('on');
  inp.value = '';
  UX.cmdkIdx = 0;
  uiRenderCmdK('');
  setTimeout(() => inp.focus(), 15);
}

function uiCloseCmdK() { el('cmdk-bg')?.classList.remove('on'); }

function uiBuildCmdKItems(q) {
  const needle = (q || '').trim().toLowerCase();
  const agents = (S.agents || []).map((a) => ({
    group: 'Agents',
    label: a.name,
    sub: a.title || a.provider,
    icon: typeof uiAvatarSvg === 'function' ? uiAvatarSvg(a, 20) : '',
    run: () => { if (S.tab !== 'chat') go('chat'); pickAgent(a.id); },
  }));
  const threads = (S.threads || []).slice(0, 8).map((t) => ({
    group: 'Threads',
    label: t.title || 'New thread',
    sub: uiFmtChatTime(t.updated_ms),
    icon: '<span class="cmdk-glyph">⎇</span>',
    run: () => { if (S.tab !== 'chat') go('chat'); openThread(t.id); },
  }));
  const actions = [
    ['New thread', 'Start a fresh chat', '✎', () => { if (S.tab !== 'chat') go('chat'); newThread(); }],
    ['New agent', 'Create an agent', '+', () => uiOpenNewAgentModal()],
    ['Usage', 'Tokens, turns & provider quota', '∿', () => go('usage')],
    ['Dashboards', 'Persistent KPI, chart & status cards', '◫', () => go('dashboards')],
    ['Static Sites', 'Sandboxed hosted static sites', '🌐', () => go('sites')],
    ['Settings', 'API keys, logins, browser profiles & MCP', '⚙', () => go('vault')],
    ['Toggle theme', 'Switch light / dark mode', '◐', () => { if (typeof uiToggleTheme === 'function') uiToggleTheme(); }],
    ['Files', 'Browse library files', '▤', () => go('library')],
    ['Skills', 'Manage reusable skills', '⚡', () => go('skills')],
    ['Tables', 'Query SQLite tables', '▦', () => go('tables')],
    ['Routines', 'Scheduled runs & webhooks', '◷', () => go('routines')],
    ['Toggle inspector', 'Show or hide right panel', '◫', () => uiToggleInspector()],
    ['Toggle sidebar', 'Show or hide left sidebar', '◧', () => uiToggleSidebar()],
  ].map(([label, sub, g, run]) => ({ group: 'Actions', label, sub, icon: `<span class="cmdk-glyph">${g}</span>`, run }));

  if (!needle) return [...agents.slice(0, 5), ...threads.slice(0, 3), ...actions.slice(0, 6)];
  const scored = [];
  for (const it of [...actions, ...agents, ...threads]) {
    const lbl = String(it.label || '').toLowerCase();
    const hay = `${lbl} ${it.sub || ''} ${it.group || ''}`.toLowerCase();
    if (!hay.includes(needle)) continue;
    const rank = lbl === needle ? 0 : lbl.startsWith(needle) ? 1 : lbl.includes(needle) ? 2 : 3;
    scored.push({ it, rank });
  }
  scored.sort((a, b) => a.rank - b.rank);
  return scored.slice(0, 14).map((x) => x.it);
}

function uiRenderCmdK(q) {
  const list = el('cmdk-list');
  if (!list) return;
  UX.cmdkItems = uiBuildCmdKItems(q);
  if (UX.cmdkIdx >= UX.cmdkItems.length) UX.cmdkIdx = 0;
  if (!UX.cmdkItems.length) {
    list.innerHTML = '<div class="muted" style="padding:16px 12px;text-align:center">No matching agents, threads, or actions.</div>';
    return;
  }
  let html = '', lastG = '';
  UX.cmdkItems.forEach((it, i) => {
    if (it.group !== lastG) { html += `<div class="cmdk-grp">${esc(it.group)}</div>`; lastG = it.group; }
    html += `<button class="cmdk-row${i === UX.cmdkIdx ? ' on' : ''}" data-cmdk="${i}" onclick="uiRunCmdK(${i})"><span class="cmdk-ico">${it.icon}</span><span class="cmdk-lbl">${esc(it.label)}</span><span class="cmdk-sub">${esc(it.sub || '')}</span></button>`;
  });
  list.innerHTML = html;
}

function uiRunCmdK(i) {
  const it = UX.cmdkItems[i];
  uiCloseCmdK();
  if (it && typeof it.run === 'function') it.run();
}

function uiCmdKKey(e) {
  if (e.key === 'Escape') { e.preventDefault(); uiCloseCmdK(); return; }
  if (e.key === 'ArrowDown') { e.preventDefault(); UX.cmdkIdx = (UX.cmdkIdx + 1) % Math.max(1, UX.cmdkItems.length); uiRenderCmdK(el('cmdk-in')?.value || ''); return; }
  if (e.key === 'ArrowUp') { e.preventDefault(); UX.cmdkIdx = (UX.cmdkIdx - 1 + Math.max(1, UX.cmdkItems.length)) % Math.max(1, UX.cmdkItems.length); uiRenderCmdK(el('cmdk-in')?.value || ''); return; }
  if (e.key === 'Enter') { e.preventDefault(); uiRunCmdK(UX.cmdkIdx); }
}

function uiWireUX() {
  uiInitMic();
  uiWireResizers();
  el('c-msgs')?.addEventListener('scroll', uiUpdateJumpBtn, { passive: true });
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (el('cmdk-bg')?.classList.contains('on')) uiCloseCmdK(); else uiOpenCmdK();
    } else if (e.key === 'Escape' && el('cmdk-bg')?.classList.contains('on')) {
      uiCloseCmdK();
    }
  });
}

window.addEventListener('DOMContentLoaded', uiWireUX);
