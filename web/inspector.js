// BloodBot Right Agent Inspector (OpenBot 1:1 Agent Settings + Knows/Does drill-downs).
'use strict';

const INSP = {
  agentId: '',
  agent: null,
  subTab: '',
  models: {},
  counts: { memories: 0, skills: 0, files: 0, tables: 0, routines: 0 },
  globalTs: 0,
  routines: [],
  saving: false,
};

async function uiSyncInspector() {
  const aid = S.curAgent;
  if (!aid) { uiRenderInspectorEmpty(); return; }
  const lite = (S.agents || []).find((a) => a.id === aid);
  if (lite) uiPaintInspectorFields(lite);
  INSP.agentId = aid;
  const full = await api(`/api/agents/${encodeURIComponent(aid)}`).catch(() => null);
  if (aid !== S.curAgent || !full || full.ok === false) return;
  INSP.agent = full;
  uiPaintInspectorFields(full);
  uiLoadInspectorModels(full.provider, full.model || '');
  clearTimeout(INSP._ct);
  INSP._ct = setTimeout(() => uiLoadInspectorCounts(aid), 100);
  uiRenderInspectorTabs();
  if (INSP.subTab) uiOpenInspSub(INSP.subTab);
}

function uiRenderInspectorEmpty() {
  const b = el('insp-main');
  if (b) b.style.display = 'none';
  const e = el('insp-empty');
  if (e) e.style.display = 'flex';
}

function uiPaintInspectorFields(a) {
  const main = el('insp-main'), empty = el('insp-empty');
  if (main) main.style.display = INSP.subTab ? 'none' : 'flex';
  if (empty) empty.style.display = 'none';
  const setVal = (id, v) => { const n = el(id); if (n && document.activeElement !== n) n.value = v || ''; };
  setVal('in-name', a.name);
  setVal('in-title', a.title);
  setVal('in-desc', a.instructions ? a.instructions.slice(0, 260) : '');
  const prov = el('in-prov');
  if (prov && document.activeElement !== prov) prov.value = a.provider || 'claude';
  const col = el('in-color');
  if (col) col.value = UI.colors[a.id] || '';
  const dot = el('in-color-dot');
  if (dot && typeof uiPalette === 'function') dot.style.background = uiPalette(a).bg;
  const act = el('in-active');
  if (act) act.checked = !a.paused;
  const pin = el('in-pin');
  if (pin) pin.checked = uiIsPinned(a);
  const ws = el('in-ws');
  if (ws) ws.textContent = a.workspace || '.';
}

async function uiLoadInspectorModels(prov, current) {
  const sel = el('in-model');
  if (!sel) return;
  if (!INSP.models[prov]) {
    if (prov === 'mock') INSP.models[prov] = [];
    else {
      const r = await api(`/api/providers/${encodeURIComponent(prov)}/models`).catch(() => []);
      INSP.models[prov] = Array.isArray(r) ? r : (r.models || []);
    }
  }
  const list = INSP.models[prov] || [];
  let opts = `<option value="">Default (${esc(prov)})</option>`;
  for (const m of list) {
    opts += `<option value="${esc(m.id)}">${esc(m.label || m.id)}</option>`;
  }
  if (current && !list.some((m) => m.id === current)) {
    opts += `<option value="${esc(current)}">${esc(current)}</option>`;
  }
  sel.innerHTML = opts;
  sel.value = current || '';
}

async function uiLoadInspectorCounts(aid) {
  const stale = Date.now() - INSP.globalTs > 60000;
  const memP = api(`/api/memories?agent_id=${encodeURIComponent(aid)}`).catch(() => []);
  let skls, lib, tbls, rtns;
  if (stale) {
    [skls, lib, tbls, rtns] = await Promise.all([
      api('/api/skills').catch(() => []),
      api('/api/library?limit=1').catch(() => null),
      api('/api/tables').catch(() => []),
      api('/api/routines').catch(() => []),
    ]);
    INSP.globalTs = Date.now();
    INSP.counts.skills = Array.isArray(skls) ? skls.length : 0;
    INSP.counts.files = lib && typeof lib.total === 'number' ? lib.total : 0;
    INSP.counts.tables = Array.isArray(tbls) ? tbls.length : 0;
    INSP.routines = Array.isArray(rtns) ? rtns : [];
  }
  const mems = await memP;
  if (aid !== S.curAgent) return;
  INSP.counts.memories = Array.isArray(mems) ? mems.length : 0;
  INSP.counts.routines = INSP.routines.filter((r) => r.agent_id === aid).length;
  const setTxt = (id, t) => { const n = el(id); if (n) n.textContent = t; };
  setTxt('in-mem-cnt', `${INSP.counts.memories} saved`);
  setTxt('in-skl-cnt', `${INSP.counts.skills} assigned`);
  setTxt('in-lib-cnt', `${INSP.counts.files} files`);
  setTxt('in-tbl-cnt', `${INSP.counts.tables} tables`);
  setTxt('in-rtn-cnt', `${INSP.counts.routines} configured`);
}

async function uiPatchAgent(patch, quiet) {
  const aid = S.curAgent;
  if (!aid || INSP.saving) return;
  INSP.saving = true;
  try {
    const r = await api(`/api/agents/${encodeURIComponent(aid)}/patch`, { method: 'POST', body: JSON.stringify(patch) });
    if (r && r.ok === false) { toast(r.error || 'Could not save agent'); return; }
    const item = (S.agents || []).find((a) => a.id === aid);
    if (item && r && r.id) Object.assign(item, r);
    if (INSP.agent && r && r.id) Object.assign(INSP.agent, r);
    if (typeof renderAgentList === 'function') renderAgentList();
    uiRenderTopTabs();
    if (!quiet) toast('Saved');
  } finally { INSP.saving = false; }
}

function uiSaveInspIdentity() {
  const name = (el('in-name')?.value || '').trim();
  if (!name) return;
  const title = el('in-title')?.value || '';
  uiPatchAgent({ name, title }, true);
}

function uiSaveInspDesc() {
  const desc = el('in-desc')?.value;
  if (typeof desc !== 'string') return;
  uiPatchAgent({ instructions: desc }, true);
}

async function uiChangeInspProvider(prov) {
  await uiPatchAgent({ provider: prov, model: '' }, false);
  await uiLoadInspectorModels(prov, '');
}

function uiChangeInspColor(col) {
  const aid = S.curAgent;
  if (!aid) return;
  if (col) UI.colors[aid] = col; else delete UI.colors[aid];
  localStorage.setItem('bb_ag_col', JSON.stringify(UI.colors));
  const cur = (S.agents || []).find((a) => a.id === aid);
  const dot = el('in-color-dot');
  if (dot && cur && typeof uiPalette === 'function') dot.style.background = uiPalette(cur).bg;
  if (typeof renderAgentList === 'function') renderAgentList();
  uiRenderTopTabs();
}

function uiToggleInspActive(on) { uiPatchAgent({ paused: !on }, false); }

function uiToggleInspPin(on) {
  const aid = S.curAgent;
  if (!aid) return;
  if (on) UI.pinned.add(aid); else UI.pinned.delete(aid);
  uiSaveSet('bb_ag_pin', UI.pinned);
  if (typeof renderAgentList === 'function') renderAgentList();
}

// Inspector top tabs + inline sub-views (Instructions, Memories)
function uiRenderInspectorTabs() {
  const bar = el('insp-tabs');
  if (!bar) return;
  let html = `<button class="tb-tab${!INSP.subTab ? ' on' : ''}" onclick="uiCloseInspSub()"><span style="opacity:.7">⚙</span><span class="tb-lbl">Agent settings</span></button>`;
  if (INSP.subTab) {
    const lbl = INSP.subTab === 'instructions' ? 'Instructions' : 'Memories';
    html += `<button class="tb-tab on"><span class="tb-lbl">${lbl}</span><span class="tb-x" onclick="event.stopPropagation();uiCloseInspSub()">×</span></button>`;
  }
  bar.innerHTML = html;
}

function uiCloseInspSub() {
  INSP.subTab = '';
  const sub = el('insp-sub'), main = el('insp-main');
  if (sub) sub.style.display = 'none';
  if (main) main.style.display = 'flex';
  uiRenderInspectorTabs();
}

async function uiOpenInspSub(kind) {
  INSP.subTab = kind;
  const sub = el('insp-sub'), main = el('insp-main');
  if (!sub || !main) return;
  main.style.display = 'none';
  sub.style.display = 'flex';
  uiRenderInspectorTabs();
  if (kind === 'instructions') {
    const full = INSP.agent || await api(`/api/agents/${encodeURIComponent(S.curAgent)}`);
    sub.innerHTML = `<div class="row sp"><strong>Instructions</strong><button class="xs" onclick="uiCloseInspSub()">← Back</button></div>
      <div class="muted">System prompt and standing rules for ${esc(full?.name || 'this agent')}.</div>
      <textarea id="in-inst-full" style="min-height:360px;font-family:var(--mono);font-size:12px">${esc(full?.instructions || '')}</textarea>
      <div class="row sp"><button class="sm" onclick="uiCloseInspSub()">Cancel</button><button class="sm pri" onclick="uiSaveFullInst()">Save instructions</button></div>`;
    return;
  }
  if (kind === 'memories') {
    const aid = S.curAgent;
    const mems = await api(`/api/memories?agent_id=${encodeURIComponent(aid)}`).catch(() => []);
    sub.innerHTML = `<div class="row sp"><strong>Memories (${mems.length})</strong><button class="xs" onclick="uiCloseInspSub()">← Back</button></div>
      <div class="col"><input id="im-lbl" placeholder="Label (optional)"><div class="row nw"><input id="im-txt" placeholder="Add a memory…" onkeydown="if(event.key==='Enter')uiAddInspMem()"><button class="sm pri" onclick="uiAddInspMem()">Add</button></div></div>
      <div class="col">${mems.length ? mems.map((m) => `<div class="item"><div class="row sp"><strong>${esc(m.label || m.scope || 'memory')}</strong><button class="xs bad" onclick="uiDelInspMem(${ja(m.id)})">×</button></div><div style="font-size:12.5px">${esc(m.content)}</div></div>`).join('') : '<div class="muted">No memories saved yet.</div>'}</div>`;
  }
}

async function uiSaveFullInst() {
  const txt = el('in-inst-full')?.value || '';
  await uiPatchAgent({ instructions: txt }, false);
  const d = el('in-desc');
  if (d) d.value = txt.slice(0, 260);
}

async function uiAddInspMem() {
  const content = (el('im-txt')?.value || '').trim();
  if (!content || !S.curAgent) return;
  await api('/api/memories', { method: 'POST', body: JSON.stringify({ agent_id: S.curAgent, label: el('im-lbl')?.value || '', content }) });
  uiOpenInspSub('memories');
  uiLoadInspectorCounts(S.curAgent);
}

async function uiDelInspMem(id) {
  await api(`/api/memories/${encodeURIComponent(id)}`, { method: 'DELETE' });
  uiOpenInspSub('memories');
  uiLoadInspectorCounts(S.curAgent);
}
