// Agents page and sidebar sections: create or edit an agent, pick its model
// from the provider's list, add sections and move agents between them (also
// by dragging a sidebar row onto a section). Same routes the agent MCP tools use.
'use strict';

const AG = { editId: '', sections: null, models: {}, wired: false, secSig: '' };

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
  const [agents] = await Promise.all([api('/api/agents?lite=1'), agFetchSections()]);
  S.agents = Array.isArray(agents) ? agents : []; el('b-ag').textContent = S.agents.length;
  agWireForm(); agRenderGrid(); agLoadModels();
}
function agWireForm() {
  if (AG.wired) return; AG.wired = true;
  el('af-prov').addEventListener('change', () => { el('af-model').value = ''; agLoadModels(); });
  el('ag-grid').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const id = b.dataset.id; const act = b.dataset.act;
    if (act === 'edit') agEdit(id); else if (act === 'pause') togglePause(id); else if (act === 'mem') openMemories(id);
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
  return `<div class="card" data-card="${esc(a.id)}"><div class="row sp"><strong>${esc(a.name)}</strong><span class="badge ${a.paused ? 'wr' : 'ok'}">${a.paused ? 'paused' : esc(a.provider)}</span></div><div class="muted">${esc(a.title || 'General Agent')}</div><div class="mono muted">id: ${esc(a.id)}<br>model: ${esc(a.model || 'default')}<br>ws: ${esc(a.workspace)}<br>browser: ${a.browser_enabled ? 'on' : 'off'}</div><button class="sm" data-act="move" data-id="${esc(a.id)}">📁 ${esc(a.section || 'general')} ▾</button><div class="row"><button class="sm" data-act="edit" data-id="${esc(a.id)}">Edit</button><button class="sm" data-act="pause" data-id="${esc(a.id)}">${a.paused ? 'Resume' : 'Pause'}</button><button class="sm" data-act="mem" data-id="${esc(a.id)}">Memories</button><button class="sm bad" data-act="del" data-id="${esc(a.id)}">Delete</button></div></div>`;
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

// Edit fills the form; Save then patches only that agent.
async function agEdit(id) {
  const a = await api(`/api/agents/${encodeURIComponent(id)}`); if (agFail(a)) return;
  AG.editId = id; el('ag-form').style.display = 'grid';
  el('af-name').value = a.name; el('af-title').value = a.title || ''; el('af-sec').value = a.section || 'general';
  el('af-prov').value = a.provider; el('af-model').value = a.model || ''; el('af-ws').value = a.workspace || '.';
  el('af-inst').value = a.instructions || ''; el('af-br').checked = !!a.browser_enabled;
  el('af-save').textContent = 'Save changes'; el('af-cancel').style.display = '';
  agLoadModels(); el('af-name').focus();
}
function agResetForm() {
  AG.editId = ''; ['af-name', 'af-title', 'af-inst', 'af-model'].forEach((k) => { el(k).value = ''; });
  el('af-save').textContent = 'Save Agent'; el('af-cancel').style.display = 'none';
}
async function saveAgent() {
  const name = el('af-name').value.trim(); if (!name) { toast('Agent name required'); return; }
  const body = JSON.stringify({ name, title: el('af-title').value, section: el('af-sec').value || 'general', provider: el('af-prov').value, model: el('af-model').value, workspace: el('af-ws').value || '.', instructions: el('af-inst').value, browser_enabled: el('af-br').checked });
  const url = AG.editId ? `/api/agents/${encodeURIComponent(AG.editId)}/patch` : '/api/agents/new';
  const r = await api(url, { method: 'POST', body });
  if (agFail(r)) return;
  toast(AG.editId ? 'Agent updated' : 'Agent created'); agResetForm(); loadAgents();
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
