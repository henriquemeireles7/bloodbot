// BloodBot Right Agent Inspector (OpenBot 1:1 Agent Settings + Knows/Does drill-downs).
'use strict';

const INSP = {
  agentId: '',
  agent: null,
  skills: [],
  subTab: '',
  previews: [],
  activePreviewId: '',
  models: {},
  counts: { memories: 0, skills: 0, files: 0, tables: 0, routines: 0 },
  globalTs: 0,
  routines: [],
  saving: false,
  patchChain: Promise.resolve(),
};

async function uiSyncInspector() {
  const aid = S.curAgent;
  if (!aid) { uiRenderInspectorEmpty(); return; }
  const lite = (S.agents || []).find((a) => a.id === aid);
  if (lite) uiPaintInspectorFields(lite);
  INSP.agentId = aid;
  const full = await api(`/api/agents/${encodeURIComponent(aid)}?include_skills=1`).catch(() => null);
  if (aid !== S.curAgent || !full || full.ok === false) return;
  INSP.agent = full;
  INSP.skills = Array.isArray(full.skills) ? full.skills : [];
  uiPaintInspectorFields(full);
  uiPaintInspSkillsInline();
  uiLoadInspectorModels(full.provider, full.model || '');
  clearTimeout(INSP._ct);
  INSP._ct = setTimeout(() => uiLoadInspectorCounts(aid), 40);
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
  const eff = el('in-effort');
  if (eff && document.activeElement !== eff) eff.value = a.reasoning_effort || '';
  const acc = el('in-access');
  const accVal = a.access === 'full' ? 'full' : 'workspace';
  if (acc && document.activeElement !== acc) acc.value = accVal;
  const cap = el('in-access-cap');
  if (cap) cap.textContent = accVal === 'full' ? 'Full machine access: skips workspace edit restrictions.' : 'Edits limited to workspace & granted folders.';
  if (el('in-cu')) el('in-cu').checked = !!a.computer_use;
  if (el('in-notif')) el('in-notif').checked = a.notifications !== false;
  const hue = typeof a.avatar_hue === 'number' ? a.avatar_hue : -1;
  const isAuto = hue < 0;
  if (el('in-hue-auto')) el('in-hue-auto').checked = isAuto;
  const slider = el('in-hue');
  if (slider) { slider.disabled = isAuto; if (!isAuto) slider.value = String(hue); }
  const dot = el('in-color-dot');
  if (dot && typeof uiPalette === 'function') dot.style.background = uiPalette(a).bg;
  if (el('in-hue-val')) el('in-hue-val').textContent = isAuto ? 'Auto' : `${hue}°`;
  uiPaintInspFolders(Array.isArray(a.folders) ? a.folders : []);
  uiPaintInspBackups(Array.isArray(a.backup_models) ? a.backup_models : []);
  const bp = (a.browser_profile || 'shared').trim() || 'shared';
  const bpSel = el('in-bp'), bpRow = el('in-bp-custom-row'), bpIn = el('in-bp-custom');
  if (bpSel && document.activeElement !== bpSel) {
    if (bp === 'shared' || bp === 'own') {
      bpSel.value = bp;
      if (bpRow) bpRow.style.display = 'none';
    } else {
      bpSel.value = 'custom';
      if (bpRow) bpRow.style.display = 'flex';
      if (bpIn && document.activeElement !== bpIn) bpIn.value = bp;
    }
  }
  const act = el('in-active');
  if (act) act.checked = !a.paused;
  const pin = el('in-pin');
  if (pin) pin.checked = uiIsPinned(a);
  const ws = el('in-ws');
  if (ws) {
    const raw = (a.workspace || '.').trim();
    ws.textContent = raw === '.' ? 'Current folder' : raw.split('/').filter(Boolean).pop() || raw;
    ws.title = raw;
  }
}

function uiPaintInspFolders(folders) {
  const box = el('in-folders');
  if (el('in-fld-cnt')) el('in-fld-cnt').textContent = String(folders.length);
  if (!box) return;
  box.innerHTML = folders.length
    ? folders.map((f) => `<span class="chip" title="${esc(f)}"><span>${esc(f)}</span><button type="button" title="Remove folder" onclick="uiRemoveInspFolder(${ja(f)})">×</button></span>`).join('')
    : '<span class="insp-cap">No extra folders granted.</span>';
}

function uiPaintInspBackups(models) {
  const box = el('in-bmodels');
  if (el('in-bm-cnt')) el('in-bm-cnt').textContent = `${models.length}/5`;
  if (!box) return;
  box.innerHTML = models.length
    ? models.map((m) => `<span class="chip" title="${esc(m)}"><span>${esc(m)}</span><button type="button" title="Remove backup model" onclick="uiRemoveInspBackupModel(${ja(m)})">×</button></span>`).join('')
    : '<span class="insp-cap">No fallback models set.</span>';
}

function uiPaintInspSkillsInline() {
  const box = el('in-skills-inline');
  const skills = INSP.skills || [];
  const enabledCount = skills.filter((s) => s.enabled).length;
  if (el('in-skl-cnt')) el('in-skl-cnt').textContent = `${enabledCount} / ${skills.length} on`;
  if (!box) return;
  if (!skills.length) {
    box.innerHTML = '<span class="insp-cap">No skills discovered yet.</span>';
    return;
  }
  const html = skills.slice(0, 4).map((sk) => `<div class="sk-ag-row">
    <div class="sk-ag-info">
      <div class="sk-ag-top"><strong style="font-size:12px">${esc(sk.name || sk.id)}</strong><span class="badge ok">v${esc(sk.version || '1.0.0')}</span><span class="badge">${esc(sk.scope || 'global')}</span></div>
    </div>
    <label class="switch"><input type="checkbox"${sk.enabled ? ' checked' : ''} onchange="uiToggleInspSkill(${ja(sk.id)},this.checked)"><span class="switch-track"></span></label>
  </div>`).join('') + (skills.length > 4 ? `<button class="xs" style="align-self:flex-start" onclick="uiOpenInspSub('skills')">View all ${skills.length} skills →</button>` : '');
  if (typeof setHtml === 'function') setHtml(box, html); else box.innerHTML = html;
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
  const fmtM = (id, lbl) => lbl || (typeof uiFmtModelName === 'function' ? uiFmtModelName(id) : id);
  const list = INSP.models[prov] || [];
  let opts = `<option value="">Default (${esc(prov[0].toUpperCase() + prov.slice(1))})</option>`;
  for (const m of list) {
    opts += `<option value="${esc(m.id)}">${esc(fmtM(m.id, m.label))}</option>`;
  }
  if (current && !list.some((m) => m.id === current)) {
    opts += `<option value="${esc(current)}">${esc(fmtM(current, ''))}</option>`;
  }
  sel.innerHTML = opts;
  sel.value = current || '';
}

async function uiLoadInspectorCounts(aid) {
  const stale = Date.now() - INSP.globalTs > 120000;
  const memP = api(`/api/memories?agent_id=${encodeURIComponent(aid)}`).catch(() => []);
  let lib, tbls, rtns;
  if (stale) {
    [lib, tbls, rtns] = await Promise.all([
      api('/api/library?limit=1').catch(() => null),
      api('/api/tables').catch(() => []),
      api('/api/routines').catch(() => []),
    ]);
    INSP.globalTs = Date.now();
    INSP.counts.files = lib && typeof lib.total === 'number' ? lib.total : 0;
    INSP.counts.tables = Array.isArray(tbls) ? tbls.length : 0;
    INSP.routines = Array.isArray(rtns) ? rtns : [];
  }
  const mems = await memP;
  if (aid !== S.curAgent) return;
  INSP.counts.memories = Array.isArray(mems) ? mems.length : 0;
  INSP.counts.skills = INSP.skills.length;
  INSP.counts.routines = INSP.routines.filter((r) => r.agent_id === aid).length;
  const setTxt = (id, t) => { const n = el(id); if (n) n.textContent = t; };
  setTxt('in-mem-cnt', `${INSP.counts.memories} saved`);
  if (!INSP.skills.length) setTxt('in-skl-cnt', `${INSP.counts.skills} assigned`);
  setTxt('in-lib-cnt', `${INSP.counts.files} files`);
  setTxt('in-tbl-cnt', `${INSP.counts.tables} tables`);
  setTxt('in-rtn-cnt', `${INSP.counts.routines} configured`);
}

function uiPatchAgent(patch, quiet) {
  const aid = S.curAgent;
  if (!aid) return Promise.resolve();
  INSP.patchChain = (INSP.patchChain || Promise.resolve()).then(async () => {
    INSP.saving = true;
    try {
      const r = await api(`/api/agents/${encodeURIComponent(aid)}/patch`, { method: 'POST', body: JSON.stringify(patch) });
      if (r && r.ok === false) {
        toast(r.error || 'Could not save agent');
        if (INSP.agent && INSP.agent.id === aid) uiPaintInspectorFields(INSP.agent);
        return;
      }
      const item = (S.agents || []).find((a) => a.id === aid);
      if (item && r && r.id) Object.assign(item, r);
      if (INSP.agent && INSP.agent.id === aid && r && r.id) Object.assign(INSP.agent, r);
      if (typeof renderAgentList === 'function') renderAgentList();
      uiRenderTopTabs();
      if (!quiet) toast('Saved');
    } finally { INSP.saving = false; }
  });
  return INSP.patchChain;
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

function uiChangeInspAccess(val) {
  const cap = el('in-access-cap');
  if (cap) cap.textContent = val === 'full' ? 'Full machine access: skips workspace edit restrictions.' : 'Edits limited to workspace & granted folders.';
  uiPatchAgent({ access: val }, false);
}

function uiApplyLocalHue(hue) {
  const aid = S.curAgent;
  if (!aid) return;
  const item = (S.agents || []).find((a) => a.id === aid);
  if (item) item.avatar_hue = hue;
  if (INSP.agent && INSP.agent.id === aid) INSP.agent.avatar_hue = hue;
  const dot = el('in-color-dot');
  if (dot && item && typeof uiPalette === 'function') dot.style.background = uiPalette(item).bg;
  if (el('in-hue-val')) el('in-hue-val').textContent = hue < 0 ? 'Auto' : `${hue}°`;
  if (typeof renderAgentList === 'function') renderAgentList();
  uiRenderTopTabs();
}

function uiChangeInspHueAuto(autoOn) {
  const slider = el('in-hue');
  if (slider) slider.disabled = autoOn;
  const hue = autoOn ? -1 : Number(slider?.value || 210);
  uiApplyLocalHue(hue);
  uiPatchAgent({ avatar_hue: hue }, false);
}

function uiPreviewInspHue(val) {
  if (el('in-hue-auto')) el('in-hue-auto').checked = false;
  if (el('in-hue')) el('in-hue').disabled = false;
  uiApplyLocalHue(Number(val));
}

function uiCommitInspHue(val) {
  const hue = Math.max(0, Math.min(359, Math.round(Number(val))));
  uiApplyLocalHue(hue);
  uiPatchAgent({ avatar_hue: hue }, false);
}

async function uiAddInspFolder() {
  const inp = el('in-folder-in');
  const raw = (inp?.value || '').trim();
  if (!raw) return;
  if (!raw.startsWith('/')) { toast('Folder must be an absolute path starting with /'); return; }
  const cur = Array.isArray(INSP.agent?.folders) ? [...INSP.agent.folders] : [];
  if (!cur.includes(raw)) cur.push(raw);
  if (inp) inp.value = '';
  await uiPatchAgent({ folders: cur }, false);
  uiPaintInspFolders(INSP.agent?.folders || cur);
}

async function uiRemoveInspFolder(path) {
  const cur = (Array.isArray(INSP.agent?.folders) ? INSP.agent.folders : []).filter((f) => f !== path);
  await uiPatchAgent({ folders: cur }, false);
  uiPaintInspFolders(INSP.agent?.folders || cur);
}

async function uiAddInspBackupModel() {
  const inp = el('in-bmodel-in');
  const raw = (inp?.value || '').trim();
  if (!raw) return;
  const parts = raw.split(',').map((s) => s.trim()).filter(Boolean);
  const cur = Array.isArray(INSP.agent?.backup_models) ? [...INSP.agent.backup_models] : [];
  for (const p of parts) {
    if (!cur.includes(p)) cur.push(p);
  }
  if (cur.length > 5) { toast('Maximum 5 backup models allowed'); return; }
  if (inp) inp.value = '';
  await uiPatchAgent({ backup_models: cur }, false);
  uiPaintInspBackups(INSP.agent?.backup_models || cur);
}

async function uiRemoveInspBackupModel(modelId) {
  const cur = (Array.isArray(INSP.agent?.backup_models) ? INSP.agent.backup_models : []).filter((m) => m !== modelId);
  await uiPatchAgent({ backup_models: cur }, false);
  uiPaintInspBackups(INSP.agent?.backup_models || cur);
}

async function uiChangeInspBrowserProfile(val) {
  const row = el('in-bp-custom-row'), inp = el('in-bp-custom');
  if (val === 'custom') {
    if (row) row.style.display = 'flex';
    inp?.focus();
    return;
  }
  if (row) row.style.display = 'none';
  await uiSaveBrowserProfile(val);
}

async function uiSaveInspCustomProfile() {
  const val = (el('in-bp-custom')?.value || '').trim();
  if (!val) { toast('Enter a browser profile name'); return; }
  await uiSaveBrowserProfile(val);
}

async function uiSaveBrowserProfile(profile) {
  const aid = S.curAgent;
  if (!aid) return;
  const r = await api(`/api/agents/${encodeURIComponent(aid)}/browser-profile`, { method: 'POST', body: JSON.stringify({ profile }) });
  if (r && r.ok === false) { toast(r.error || 'Invalid browser profile'); return; }
  if (INSP.agent) INSP.agent.browser_profile = r.profile || profile;
  const item = (S.agents || []).find((a) => a.id === aid);
  if (item) item.browser_profile = r.profile || profile;
  toast(`Browser profile: ${r.profile || profile}`);
}

async function uiToggleInspSkill(skillId, enabled) {
  const aid = S.curAgent;
  if (!aid) return;
  const r = await api(`/api/agents/${encodeURIComponent(aid)}/skills/toggle`, { method: 'POST', body: JSON.stringify({ skill_id: skillId, enabled }) });
  if (r && r.ok === false) { toast(r.error || 'Could not update skill'); return; }
  const rows = await api(`/api/agents/${encodeURIComponent(aid)}/skills`).catch(() => null);
  if (Array.isArray(rows)) INSP.skills = rows;
  uiPaintInspSkillsInline();
  if (INSP.subTab === 'skills') uiOpenInspSub('skills');
  toast(`${skillId}: ${enabled ? 'enabled' : 'disabled'}`);
}

async function uiInstallInspSkill(skillId) {
  const aid = S.curAgent;
  if (!aid) return;
  const r = await api(`/api/agents/${encodeURIComponent(aid)}/skills/install`, { method: 'POST', body: JSON.stringify({ skill_id: skillId, enabled: true }) });
  if (r && r.ok === false) { toast(r.error || 'Install failed'); return; }
  const rows = await api(`/api/agents/${encodeURIComponent(aid)}/skills`).catch(() => null);
  if (Array.isArray(rows)) INSP.skills = rows;
  uiPaintInspSkillsInline();
  if (INSP.subTab === 'skills') uiOpenInspSub('skills');
  toast(`Installed ${skillId}`);
}

async function uiUninstallInspSkill(skillId) {
  const aid = S.curAgent;
  if (!aid) return;
  const r = await api(`/api/agents/${encodeURIComponent(aid)}/skills/${encodeURIComponent(skillId)}`, { method: 'DELETE' });
  if (r && r.ok === false) { toast(r.error || 'Remove failed'); return; }
  const rows = await api(`/api/agents/${encodeURIComponent(aid)}/skills`).catch(() => null);
  if (Array.isArray(rows)) INSP.skills = rows;
  uiPaintInspSkillsInline();
  if (INSP.subTab === 'skills') uiOpenInspSub('skills');
  toast(`Reset ${skillId}`);
}

function uiToggleInspActive(on) { uiPatchAgent({ paused: !on }, false); }

function uiToggleInspPin(on) {
  const aid = S.curAgent;
  if (!aid) return;
  if (on) UI.pinned.add(aid); else UI.pinned.delete(aid);
  uiSaveSet('bb_ag_pin', UI.pinned);
  if (typeof renderAgentList === 'function') renderAgentList();
}

function uiEditInspWorkspace() {
  const cur = (INSP.agent && INSP.agent.workspace) || '.';
  const next = prompt('Workspace folder for this agent:', cur);
  if (next === null) return;
  const val = next.trim() || '.';
  uiPatchAgent({ workspace: val }, false);
  const ws = el('in-ws');
  if (ws) { ws.textContent = val === '.' ? 'Current folder' : val.split('/').filter(Boolean).pop() || val; ws.title = val; }
}

// Inspector top tabs + inline sub-views (Instructions, Memories, File/Code Previews)
function uiRenderInspectorTabs() {
  const bar = el('insp-tabs');
  if (!bar) return;
  const onMain = !INSP.subTab && !INSP.activePreviewId;
  const gearSvg = '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="8" cy="8" r="2.2"/><path d="M8 2.2v1.6M8 12.2v1.6M2.2 8h1.6M12.2 8h1.6M3.9 3.9l1.1 1.1M11 11l1.1 1.1M12.1 3.9L11 5M5 11l-1.1 1.1"/></svg>';
  let html = `<button class="tb-tab${onMain ? ' on' : ''}" onclick="uiCloseInspSub()">${gearSvg}<span class="tb-lbl">Agent settings</span></button>`;
  if (INSP.subTab) {
    const lbl = INSP.subTab === 'instructions' ? 'Instructions' : INSP.subTab === 'skills' ? 'Agent skills' : 'Memories';
    html += `<button class="tb-tab${!INSP.activePreviewId ? ' on' : ''}" onclick="uiOpenInspSub(${ja(INSP.subTab)})"><span class="tb-lbl">${lbl}</span><span class="tb-x" onclick="event.stopPropagation();uiCloseInspSub()">×</span></button>`;
  }
  for (const p of INSP.previews) {
    const on = INSP.activePreviewId === p.id ? ' on' : '';
    const ico = p.kind === 'image'
      ? '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="2.5" y="3" width="11" height="10" rx="1.5"/><circle cx="6" cy="6.5" r="1"/><path d="M3 11.5l3-3 2.5 2.5 2-2 2.5 2.5"/></svg>'
      : '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M4 2.5h5.5L12.5 5.5v8h-8.5z"/><path d="M9.5 2.5v3h3"/></svg>';
    html += `<button class="tb-tab${on}" onclick="uiSelectPreviewTab(${ja(p.id)})" title="${esc(p.title)}"><span style="opacity:.75;display:inline-flex">${ico}</span><span class="tb-lbl">${esc(p.title)}</span><span class="tb-x" onclick="event.stopPropagation();uiClosePreviewTab(${ja(p.id)})">×</span></button>`;
  }
  bar.innerHTML = html;
}

function uiCloseInspSub() {
  INSP.subTab = '';
  INSP.activePreviewId = '';
  const sub = el('insp-sub'), main = el('insp-main');
  if (sub) sub.style.display = 'none';
  if (main) main.style.display = 'flex';
  uiRenderInspectorTabs();
}

function uiEnsureInspectorOpen() {
  const sh = el('shell');
  if (!sh) return;
  if (window.innerWidth <= 980) { sh.classList.add('insp-mob-open'); el('backdrop')?.classList.add('on'); }
  else sh.classList.remove('insp-closed');
}

function uiOpenPreviewTab(item) {
  if (!item || !item.id) return;
  const hit = INSP.previews.find((p) => p.id === item.id);
  if (hit) Object.assign(hit, item);
  else {
    INSP.previews.push(item);
    if (INSP.previews.length > 5) INSP.previews.shift();
  }
  uiEnsureInspectorOpen();
  uiSelectPreviewTab(item.id);
}

function uiSelectPreviewTab(id) {
  const item = INSP.previews.find((p) => p.id === id);
  if (!item) { uiCloseInspSub(); return; }
  INSP.activePreviewId = id;
  const sub = el('insp-sub'), main = el('insp-main');
  if (!sub || !main) return;
  main.style.display = 'none';
  sub.style.display = 'flex';
  uiRenderInspectorTabs();
  const dl = item.href ? `<a class="btn" href="${esc(item.href)}" download="${esc(item.title)}">Download</a>` : '';
  const body = item.kind === 'image'
    ? `<img class="insp-preview-img" src="${esc(item.href)}" alt="${esc(item.title)}">`
    : `<pre class="insp-preview-pre"><code>${esc(item.content || '')}</code></pre>`;
  sub.innerHTML = `<div class="row sp"><strong style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(item.title)}</strong><div class="row" style="gap:4px">${item.kind === 'text' ? `<button class="xs" onclick="navigator.clipboard?.writeText(INSP.previews.find(p=>p.id===${ja(id)})?.content||'').then(()=>toast('Copied'))">Copy</button>` : ''}${dl}<button class="xs" onclick="uiClosePreviewTab(${ja(id)})">×</button></div></div>${body}`;
}

function uiClosePreviewTab(id) {
  INSP.previews = INSP.previews.filter((p) => p.id !== id);
  if (INSP.activePreviewId === id) {
    INSP.activePreviewId = INSP.previews.length ? INSP.previews[INSP.previews.length - 1].id : '';
  }
  if (INSP.activePreviewId) uiSelectPreviewTab(INSP.activePreviewId);
  else if (INSP.subTab) uiOpenInspSub(INSP.subTab);
  else uiCloseInspSub();
}

async function uiOpenAttachmentPreview(id, filename, mime) {
  const href = '/api/attachments/' + encodeURIComponent(id);
  if (/^image\//.test(mime || '')) {
    uiOpenPreviewTab({ id: 'att_' + id, title: filename || 'image', kind: 'image', href });
    return;
  }
  uiOpenPreviewTab({ id: 'att_' + id, title: filename || 'file', kind: 'text', href, content: 'Loading preview…' });
  try {
    const r = await fetch(href);
    const txt = await r.text();
    uiOpenPreviewTab({ id: 'att_' + id, title: filename || 'file', kind: 'text', href, content: txt.slice(0, 32000) });
  } catch {
    uiOpenPreviewTab({ id: 'att_' + id, title: filename || 'file', kind: 'text', href, content: 'Could not preview this file. Use Download above.' });
  }
}

async function uiOpenInspSub(kind) {
  INSP.subTab = kind;
  INSP.activePreviewId = '';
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
  if (kind === 'skills') {
    const aid = S.curAgent;
    const rows = await api(`/api/agents/${encodeURIComponent(aid)}/skills`).catch(() => []);
    INSP.skills = Array.isArray(rows) ? rows : [];
    uiPaintInspSkillsInline();
    sub.innerHTML = `<div class="row sp"><strong>Agent Skills (${INSP.skills.length})</strong><div class="row" style="gap:4px"><button class="xs" onclick="go('skills')">All skills</button><button class="xs" onclick="uiCloseInspSub()">← Back</button></div></div>
      <div class="muted">Per-agent skill overrides with version &amp; scope badges.</div>
      <div class="col">${INSP.skills.length ? INSP.skills.map((sk) => `<div class="sk-ag-row">
        <div class="sk-ag-info">
          <div class="sk-ag-top"><strong>${esc(sk.name || sk.id)}</strong><span class="badge ok">v${esc(sk.version || '1.0.0')}</span><span class="badge">${esc(sk.scope || 'global')}</span>${sk.installed ? '<span class="badge in">installed</span>' : ''}</div>
          ${sk.description ? `<div class="muted" style="font-size:11.5px">${esc(sk.description)}</div>` : ''}
        </div>
        <div class="row nw" style="gap:6px">
          ${sk.installed ? `<button class="xs bad" title="Remove per-agent override" onclick="uiUninstallInspSkill(${ja(sk.id)})">×</button>` : `<button class="xs" title="Install onto agent" onclick="uiInstallInspSkill(${ja(sk.id)})">Install</button>`}
          <label class="switch"><input type="checkbox"${sk.enabled ? ' checked' : ''} onchange="uiToggleInspSkill(${ja(sk.id)},this.checked)"><span class="switch-track"></span></label>
        </div>
      </div>`).join('') : '<div class="muted">No skills discovered yet.</div>'}</div>`;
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
