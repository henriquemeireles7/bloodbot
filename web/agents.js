// Agents page and sidebar sections: create or edit an agent, pick its model
// from the provider's list, add sections and move agents between them (also
// by dragging a sidebar row onto a section). Same routes the agent MCP tools use.
'use strict';

const AG = { editId: '', sections: null, models: {}, wired: false, secSig: '', formFolders: [], formBackups: [] };

async function agFetchSections() {
  const r = await api('/api/sections');
  AG.sections = Array.isArray(r) ? r : [];
  return AG.sections;
}
// Section names: named sections plus any an agent sits in.
function agSectionNames() {
  const names = new Set((AG.sections || []).map((s) => s.name));
  (S.agents || []).forEach((a) => names.add((a.section || 'general').trim() || 'general'));
  return [...names].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }) || (a < b ? -1 : 1));
}
function agFail(r) { if (r && r.ok === false) { toast(r.error || 'Request failed'); return true; } return false; }

// Sidebar of agents grouped by section (OpenBot's home layout).
function renderAgentList() {
  const box = el('c-agents'); if (!box) return;
  agWireSidebar(box);
  if (AG.sections === null) agFetchSections().then(() => { if (AG.sections.length) renderAgentList(); });
  if (!S.agents.length) { box.innerHTML = '<div class="muted">No agents yet. Click + Agent.</div>'; return; }
  const bySec = {};
  agSectionNames().forEach((n) => { bySec[n] = []; });
  S.agents.forEach((a) => { bySec[(a.section || 'general').trim() || 'general'].push(a); });
  if (typeof uiRenderSidebar === 'function') { uiRenderSidebar(box, bySec); return; }
  box.innerHTML = Object.keys(bySec).map((sec) => `<div class="sec" data-sec="${esc(sec)}">${esc(sec)}</div>` + bySec[sec].map((a) =>
    `<div class="agentrow${a.id === S.curAgent ? ' on' : ''}${a.paused ? ' paused' : ''}" draggable="true" data-ag="${esc(a.id)}"><span class="av">${esc((a.name || '?').slice(0, 1).toUpperCase())}</span><span class="nm"><strong>${esc(a.name)}</strong><small>${esc(a.title || a.provider)}${a.paused ? ' · paused' : ''}</small></span></div>`).join('')).join('');
}
// One set of listeners on the list box, not one per row.
function agWireSidebar(box) {
  if (box._agWired) return; box._agWired = true;
  box.addEventListener('click', (e) => { const r = e.target.closest('[data-ag]'); if (r) pickAgent(r.dataset.ag); });
  box.addEventListener('dragstart', (e) => { const r = e.target.closest('[data-ag]'); if (r) e.dataTransfer.setData('text/x-bb-agent', r.dataset.ag); });
  box.addEventListener('dragover', (e) => { if (e.target.closest('[data-sec]')) e.preventDefault(); });
  box.addEventListener('drop', (e) => {
    const s = e.target.closest('[data-sec]'); const id = e.dataTransfer.getData('text/x-bb-agent');
    if (s && id) { e.preventDefault(); agMove(id, s.dataset.sec); }
  });
}

async function agMove(id, section) {
  const a = (S.agents || []).find((x) => x.id === id);
  if (!a || (a.section || 'general') === section) return;
  const r = await api(`/api/agents/${encodeURIComponent(id)}/section`, { method: 'POST', body: JSON.stringify({ section }) });
  if (agFail(r)) return;
  Object.assign(a, r); toast(`${a.name} moved to ${section}`);
  renderAgentList(); if (S.tab === 'agents' && !agMoveCard(a)) agRenderGrid();
}
// Move one card to its new section in place; false when a full redraw is needed.
function agMoveCard(a) {
  const grid = el('ag-grid'); if (!grid) return false;
  const card = grid.querySelector(`[data-card="${CSS.escape(a.id)}"]`);
  const to = grid.querySelector(`[data-col="${CSS.escape(a.section || 'general')}"] .grid`);
  if (!card || !to) return false;
  const from = card.closest('[data-col]');
  const t = document.createElement('template'); t.innerHTML = agCard(a); const fresh = t.content.firstElementChild;
  const next = [...to.children].find((c) => { const o = S.agents.find((x) => x.id === c.dataset.card); return o && o.name > a.name; });
  card.remove(); to.insertBefore(fresh, next || null);
  [from, to.closest('[data-col]')].forEach((col) => { col.querySelector('.sec-hdr').innerHTML = agSecHead(col.dataset.col, col.querySelector('.grid').children.length); });
  return true;
}
function agSecHead(sec, n) {
  return `<span>${esc(sec)} (${n})</span>${n ? '' : `<button class="xs bad" data-act="delsec" data-sec="${esc(sec)}">Remove</button>`}`;
}
async function agNewSection() {
  const name = (prompt('New section name:') || '').trim(); if (!name) return;
  const r = await api('/api/sections', { method: 'POST', body: JSON.stringify({ name }) });
  if (agFail(r)) return;
  await agFetchSections(); renderAgentList(); if (S.tab === 'agents') agRenderGrid();
}
async function agDelSection(name) {
  const r = await api('/api/sections/delete', { method: 'POST', body: JSON.stringify({ name }) });
  if (agFail(r)) return;
  await agFetchSections(); renderAgentList(); agRenderGrid();
}

// Model picker: the provider's models fill a datalist; any id may be typed.
async function agLoadModels() {
  const prov = el('af-prov').value; const dl = el('af-models'); if (!dl) return;
  if (!AG.models[prov]) {
    if (prov === 'mock') AG.models[prov] = [];
    else { const r = await api(`/api/providers/${encodeURIComponent(prov)}/models`); AG.models[prov] = Array.isArray(r) ? r : (r.models || []); }
  }
  if (el('af-prov').value !== prov) return;
  dl.innerHTML = AG.models[prov].map((m) => `<option value="${esc(m.id)}">${esc(m.label || m.id)}${m.is_default ? ' (default)' : ''}</option>`).join('');
}

async function loadAgents() {
  const [agents, provCards] = await Promise.all([
    api('/api/agents?lite=1'),
    api('/api/providers').catch(() => []),
    agFetchSections(),
    typeof uiRefreshFleetStatus === 'function' ? uiRefreshFleetStatus(true) : Promise.resolve(),
  ]);
  if (Array.isArray(provCards)) agSyncProviderSelect(provCards);
  S.agents = Array.isArray(agents) ? agents : []; el('b-ag').textContent = S.agents.length;
  agWireForm(); agRenderGrid(); agLoadModels(); agSyncHueUI();
}
function agWireForm() {
  if (AG.wired) return; AG.wired = true;
  el('af-prov').addEventListener('change', () => { el('af-model').value = ''; agLoadModels(); });
  el('ag-grid').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const id = b.dataset.id; const act = b.dataset.act;
    if (act === 'edit') agEdit(id); else if (act === 'pause') togglePause(id); else if (act === 'mem') openMemories(id);
    else if (act === 'newchat') { if (typeof uiStartNewChat === 'function') uiStartNewChat(id); }
    else if (act === 'skills') agOpenSkillsModal(id);
    else if (act === 'del') delAgent(id); else if (act === 'delsec') agDelSection(b.dataset.sec);
    else if (act === 'move') { e.stopPropagation(); agMoveMenu(b, id); }
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('#ag-menu')) agCloseMenu(); });
}
function agCloseMenu() { const m = el('ag-menu'); if (m) m.remove(); }
function agMoveMenu(btn, id) {
  agCloseMenu();
  const a = S.agents.find((x) => x.id === id); if (!a) return;
  const m = document.createElement('div'); m.id = 'ag-menu'; m.className = 'ag-menu';
  m.innerHTML = agSectionNames().map((n) => `<button class="xs${n === (a.section || 'general') ? ' on' : ''}" data-sec="${esc(n)}">${esc(n)}</button>`).join('') + '<button class="xs" data-new="1">+ New section</button>';
  m.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    agCloseMenu();
    if (b.dataset.new) { const n = (prompt('New section name:') || '').trim(); if (n) agMove(id, n); } else agMove(id, b.dataset.sec);
  });
  const r = btn.getBoundingClientRect();
  m.style.left = `${Math.round(r.left + scrollX)}px`; m.style.top = `${Math.round(r.bottom + scrollY + 4)}px`;
  document.body.appendChild(m);
}
// One shared move menu instead of a section list inside every card.
function agCard(a) {
  const live = typeof uiAgentLive === 'function' ? uiAgentLive(a) : { status: a.paused ? 'paused' : 'idle', queued: 0, queuedWhy: '', waits: 0, turnStarted: 0, turnElapsed: 0, lastAct: a.updated_ms || 0 };
  const rel = typeof uiFmtRelTime === 'function' ? uiFmtRelTime(live.lastAct) : '';
  const qPill = live.queued > 0 ? `<span class="ag-pill q" title="${esc(live.queuedWhy || `${live.queued} queued`)}">Q${live.queued}</span>` : '';
  const wPill = live.waits > 0 ? `<span class="ag-pill w" title="${live.waits} open event wait${live.waits === 1 ? '' : 's'}">W${live.waits}</span>` : '';
  const safeHue = typeof a.avatar_hue === 'number' && a.avatar_hue >= 0 && a.avatar_hue <= 359 ? Math.round(a.avatar_hue) : -1;
  const hueDot = safeHue >= 0 ? `<span class="hue-swatch" style="width:10px;height:10px;flex:0 0 10px;background:hsl(${safeHue} 72% 48%)" title="Avatar hue ${safeHue}°"></span>` : '';
  const stHtml = live.status === 'working'
    ? `working · <span data-turn-timer="${live.turnStarted}">${esc(typeof uiFmtElapsed === 'function' ? uiFmtElapsed(live.turnStarted, live.turnElapsed) : '')}</span>`
    : esc(a.paused ? 'paused' : a.provider);
  return `<div class="card" data-card="${esc(a.id)}"><div class="row sp"><div class="row" style="gap:6px"><span class="st-inline-dot ${live.status}" title="${esc(live.status)}"></span>${hueDot}<strong>${esc(a.name)}</strong></div><div class="row" style="gap:4px">${qPill}${wPill}<span class="badge ${live.status === 'working' ? 'ok' : a.paused ? 'wr' : 'in'}">${stHtml}</span></div></div><div class="muted">${esc(a.title || 'General Agent')}${rel ? ` · active ${esc(rel)}` : ''}</div><div class="mono muted">model: ${esc(a.model || 'default')}${a.reasoning_effort ? ` (${esc(a.reasoning_effort)})` : ''}<br>access: ${esc(a.access || 'workspace')} · browser: ${esc(a.browser_profile || 'shared')} · CU: ${a.computer_use ? 'on' : 'off'} · notif: ${a.notifications === false ? 'off' : 'on'}<br>ws: ${esc(a.workspace)}${(a.folders || []).length ? ` (+${a.folders.length} folders)` : ''}${(a.backup_models || []).length ? ` · ${a.backup_models.length} backup` : ''}</div><div class="row sp"><button class="sm" data-act="move" data-id="${esc(a.id)}">${esc(a.section || 'general')} ▾</button><button class="sm pri" data-act="newchat" data-id="${esc(a.id)}">+ New chat</button></div><div class="row"><button class="sm" data-act="edit" data-id="${esc(a.id)}">Edit</button><button class="sm" data-act="skills" data-id="${esc(a.id)}">Skills</button><button class="sm" data-act="pause" data-id="${esc(a.id)}">${a.paused ? 'Resume' : 'Pause'}</button><button class="sm" data-act="mem" data-id="${esc(a.id)}">Memories</button><button class="sm bad" data-act="del" data-id="${esc(a.id)}">Delete</button></div></div>`;
}
function agRenderGrid() {
  const grid = el('ag-grid'); if (!grid) return;
  const secs = agSectionNames();
  const dl = el('af-secs'); if (dl) dl.innerHTML = secs.map((n) => `<option value="${esc(n)}">`).join('');
  const head = '<div class="row sp"><span class="muted">Sections group agents in the sidebar. Drag an agent there to move it.</span><button class="sm" onclick="agNewSection()">+ Section</button></div>';
  if (!S.agents.length && !secs.length) { grid.innerHTML = head + '<div class="muted">No agents configured yet. Create one above or apply a Team Template.</div>'; return; }
  const groups = {}; secs.forEach((n) => { groups[n] = []; });
  S.agents.forEach((a) => { groups[(a.section || 'general').trim() || 'general'].push(a); });
  grid.innerHTML = head + secs.map((sec) => `<div class="col" data-col="${esc(sec)}"><div class="sec-hdr row sp">${agSecHead(sec, groups[sec].length)}</div><div class="grid g3">${groups[sec].map((a) => agCard(a)).join('')}</div></div>`).join('');
}

function agSyncHueUI(fromSlider) {
  const auto = el('af-hue-auto'), sl = el('af-hue'), sw = el('af-hue-swatch');
  if (!auto || !sl || !sw) return;
  if (fromSlider) auto.checked = false;
  sl.disabled = auto.checked;
  sw.style.background = auto.checked ? 'var(--bg-surf2)' : `hsl(${Number(sl.value || 0)} 72% 48%)`;
}
function agSyncProfileInput() {
  const sel = el('af-bp'), inp = el('af-bp-custom');
  if (!sel || !inp) return;
  inp.style.display = sel.value === 'custom' ? '' : 'none';
}
function agRenderFormFolders() {
  const box = el('af-folders'); if (!box) return;
  box.innerHTML = AG.formFolders.map((f) => `<span class="chip"><span>${esc(f)}</span><button type="button" onclick="agDelFormFolder(${ja(f)})">×</button></span>`).join('');
}
function agAddFormFolder() {
  const inp = el('af-folder-in'), v = (inp?.value || '').trim();
  if (!v) return;
  if (!v.startsWith('/')) { toast('Folder must start with /'); return; }
  if (!AG.formFolders.includes(v)) AG.formFolders.push(v);
  if (inp) inp.value = '';
  agRenderFormFolders();
}
function agDelFormFolder(f) { AG.formFolders = AG.formFolders.filter((x) => x !== f); agRenderFormFolders(); }
function agSyncProviderSelect(cards) {
  if (typeof puiSyncAllProviderSelects === 'function') { puiSyncAllProviderSelects(cards); return; }
  const sel = el('af-prov'); if (!sel) return;
  const prev = sel.value;
  const builtins = new Set(['claude', 'codex', 'gemini', 'opencode', 'mock']);
  Array.from(sel.options).forEach((o) => { if (!builtins.has(o.value)) o.remove(); });
  (cards || []).filter((c) => c.is_acp).forEach((c) => {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = `${c.id} (${c.label} · ACP)`;
    sel.appendChild(opt);
  });
  if (prev && Array.from(sel.options).some((o) => o.value === prev)) sel.value = prev;
}
function agFormatBackupChip(m) {
  const known = ['claude', 'codex', 'gemini', 'antigravity', 'opencode', 'mock'];
  if (m.startsWith('acp:')) return `<span class="chip-prov">acp</span><span>${esc(m.slice(4))}</span>`;
  const idx = m.indexOf(':');
  if (idx > 0 && known.includes(m.slice(0, idx).toLowerCase())) {
    const p = m.slice(0, idx), mod = m.slice(idx + 1) || 'default';
    return `<span class="chip-prov">${esc(p)}</span><span>${esc(mod)}</span>`;
  }
  return `<span>${esc(m)}</span>`;
}
function agRenderFormBackups() {
  const box = el('af-bmodels'); if (!box) return;
  box.innerHTML = AG.formBackups.map((m) => `<span class="chip">${agFormatBackupChip(m)}<button type="button" onclick="agDelFormBackup(${ja(m)})">×</button></span>`).join('');
}
function agAddFormBackup() {
  const inp = el('af-bmodel-in'), raw = (inp?.value || '').trim();
  if (!raw) return;
  for (const m of raw.split(',').map((s) => s.trim()).filter(Boolean)) {
    if (!AG.formBackups.includes(m)) AG.formBackups.push(m);
  }
  if (AG.formBackups.length > 5) { AG.formBackups = AG.formBackups.slice(0, 5); toast('Maximum 5 backup models'); }
  if (inp) inp.value = '';
  agRenderFormBackups();
}
function agDelFormBackup(m) { AG.formBackups = AG.formBackups.filter((x) => x !== m); agRenderFormBackups(); }

async function agOpenSkillsModal(aid) {
  const ag = S.agents.find((x) => x.id === aid);
  const rows = await api(`/api/agents/${encodeURIComponent(aid)}/skills`).catch(() => []);
  const list = Array.isArray(rows) ? rows : [];
  showModal(`<h3>Skills — ${esc(ag ? ag.name : aid)}</h3>
    <div class="col">${list.length ? list.map((sk) => `<div class="sk-ag-row">
      <div class="sk-ag-info">
        <div class="sk-ag-top"><strong>${esc(sk.name || sk.id)}</strong><span class="badge ok">v${esc(sk.version || '1.0.0')}</span><span class="badge">${esc(sk.scope || 'global')}</span></div>
        ${sk.description ? `<div class="muted" style="font-size:11.5px">${esc(sk.description)}</div>` : ''}
      </div>
      <div class="row nw" style="gap:6px">
        ${sk.installed ? `<button class="xs bad" onclick="agDelAgentSkill(${ja(aid)},${ja(sk.id)})">×</button>` : `<button class="xs" onclick="agInstallAgentSkill(${ja(aid)},${ja(sk.id)})">Install</button>`}
        <label class="switch"><input type="checkbox"${sk.enabled ? ' checked' : ''} onchange="agToggleAgentSkill(${ja(aid)},${ja(sk.id)},this.checked)"><span class="switch-track"></span></label>
      </div>
    </div>`).join('') : '<div class="muted">No skills discovered yet.</div>'}</div>
    <div class="row sp"><button onclick="closeModal()">Close</button></div>`);
}
async function agToggleAgentSkill(aid, sid, enabled) {
  const r = await api(`/api/agents/${encodeURIComponent(aid)}/skills/toggle`, { method: 'POST', body: JSON.stringify({ skill_id: sid, enabled }) });
  if (!agFail(r)) toast(`${sid}: ${enabled ? 'enabled' : 'disabled'}`);
}
async function agInstallAgentSkill(aid, sid) {
  const r = await api(`/api/agents/${encodeURIComponent(aid)}/skills/install`, { method: 'POST', body: JSON.stringify({ skill_id: sid, enabled: true }) });
  if (!agFail(r)) { toast(`Installed ${sid}`); agOpenSkillsModal(aid); }
}
async function agDelAgentSkill(aid, sid) {
  const r = await api(`/api/agents/${encodeURIComponent(aid)}/skills/${encodeURIComponent(sid)}`, { method: 'DELETE' });
  if (!agFail(r)) { toast(`Removed override for ${sid}`); agOpenSkillsModal(aid); }
}

// Edit fills the form; Save then patches only that agent.
async function agEdit(id) {
  const a = await api(`/api/agents/${encodeURIComponent(id)}`); if (agFail(a)) return;
  AG.editId = id; el('ag-form').style.display = 'grid';
  el('af-name').value = a.name; el('af-title').value = a.title || ''; el('af-sec').value = a.section || 'general';
  el('af-prov').value = a.provider; el('af-model').value = a.model || ''; el('af-ws').value = a.workspace || '.';
  el('af-inst').value = a.instructions || ''; el('af-br').checked = !!a.browser_enabled;
  if (el('af-eff')) el('af-eff').value = a.reasoning_effort || '';
  if (el('af-acc')) el('af-acc').value = a.access === 'full' ? 'full' : 'workspace';
  if (el('af-cu')) el('af-cu').checked = !!a.computer_use;
  if (el('af-nt')) el('af-nt').checked = a.notifications !== false;
  const hue = typeof a.avatar_hue === 'number' ? a.avatar_hue : -1;
  if (el('af-hue-auto')) el('af-hue-auto').checked = hue < 0;
  if (el('af-hue') && hue >= 0) el('af-hue').value = String(hue);
  agSyncHueUI();
  const bp = (a.browser_profile || 'shared').trim() || 'shared';
  if (el('af-bp')) {
    if (bp === 'shared' || bp === 'own') { el('af-bp').value = bp; if (el('af-bp-custom')) el('af-bp-custom').value = ''; }
    else { el('af-bp').value = 'custom'; if (el('af-bp-custom')) el('af-bp-custom').value = bp; }
    agSyncProfileInput();
  }
  AG.formFolders = Array.isArray(a.folders) ? [...a.folders] : [];
  AG.formBackups = Array.isArray(a.backup_models) ? [...a.backup_models] : [];
  agRenderFormFolders(); agRenderFormBackups();
  el('af-save').textContent = 'Save changes'; el('af-cancel').style.display = '';
  agLoadModels(); el('af-name').focus();
}
function agResetForm() {
  AG.editId = ''; ['af-name', 'af-title', 'af-inst', 'af-model', 'af-bp-custom', 'af-folder-in', 'af-bmodel-in'].forEach((k) => { if (el(k)) el(k).value = ''; });
  if (el('af-eff')) el('af-eff').value = '';
  if (el('af-acc')) el('af-acc').value = 'workspace';
  if (el('af-cu')) el('af-cu').checked = false;
  if (el('af-nt')) el('af-nt').checked = true;
  if (typeof puiSyncAllProviderSelects === 'function') puiSyncAllProviderSelects();
  if (el('af-hue-auto')) el('af-hue-auto').checked = true;
  if (el('af-bp')) el('af-bp').value = 'shared';
  AG.formFolders = []; AG.formBackups = [];
  agSyncHueUI(); agSyncProfileInput(); agRenderFormFolders(); agRenderFormBackups();
  el('af-save').textContent = 'Save Agent'; el('af-cancel').style.display = 'none';
}
async function saveAgent() {
  const name = el('af-name').value.trim(); if (!name) { toast('Agent name required'); return; }
  const bpSel = el('af-bp')?.value || 'shared';
  const browser_profile = bpSel === 'custom' ? ((el('af-bp-custom')?.value || '').trim() || 'shared') : bpSel;
  const avatar_hue = el('af-hue-auto')?.checked ? -1 : Number(el('af-hue')?.value || 0);
  const body = JSON.stringify({
    name, title: el('af-title').value, section: el('af-sec').value || 'general',
    provider: el('af-prov').value, model: el('af-model').value, workspace: el('af-ws').value || '.',
    instructions: el('af-inst').value, browser_enabled: el('af-br').checked,
    reasoning_effort: el('af-eff')?.value || '', access: el('af-acc')?.value || 'workspace',
    computer_use: !!el('af-cu')?.checked, notifications: el('af-nt') ? el('af-nt').checked : true,
    avatar_hue, folders: AG.formFolders, backup_models: AG.formBackups, browser_profile,
  });
  const url = AG.editId ? `/api/agents/${encodeURIComponent(AG.editId)}/patch` : '/api/agents/new';
  const r = await api(url, { method: 'POST', body });
  if (agFail(r)) return;
  const wasEdit = AG.editId;
  toast(wasEdit ? 'Agent updated' : 'Agent created'); agResetForm(); await loadAgents();
  if (wasEdit && S.curAgent === wasEdit && typeof uiSyncInspector === 'function') uiSyncInspector();
}
async function togglePause(id) {
  const a = S.agents.find((x) => x.id === id); if (!a) return;
  const r = await api(`/api/agents/${encodeURIComponent(id)}/patch`, { method: 'POST', body: JSON.stringify({ paused: !a.paused }) });
  if (agFail(r)) return;
  toast(r.paused ? 'Agent paused' : 'Agent resumed'); loadAgents();
}
async function delAgent(id) {
  const a = S.agents.find((x) => x.id === id);
  if (!confirm(`Delete agent ${a ? a.name : id}? Its chats stay.`)) return;
  await api(`/api/agents/${encodeURIComponent(id)}`, { method: 'DELETE' }); toast('Agent deleted'); loadAgents();
}
