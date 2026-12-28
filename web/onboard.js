// BloodBot onboarding: connect a provider (install + sign in right in the app),
// add general ACP adapters, test one turn, create the first agent.
// Uses app.js globals (el, esc, ja, api, toast, go, pickAgent, S).
const OB = {
  step: 'welcome', cards: [], pick: '', models: [],
  tests: {}, actions: {}, timers: {},
  ob: null, obDone: null, obBusy: false,
  acpOpen: false, acpBusy: false,
};
const OB_DONE_KEY = 'bb_onboarded_v1';
const isMac = /Mac/i.test(navigator.platform || navigator.userAgent || '');

function obCopy(text, label) {
  const msg = label || 'Copied to clipboard.';
  const ok = () => toast(msg);
  if (navigator.clipboard?.writeText) { navigator.clipboard.writeText(text).then(ok).catch(() => prompt('Copy:', text)); return; }
  prompt('Copy:', text);
}
function obCmd(label, cmd) {
  if (!cmd) return '';
  return `<div class="ob-cmd"><span class="muted">${esc(label)}</span><div class="row nw"><code>${esc(cmd)}</code><button class="sm" onclick="obCopy(${ja(cmd)},'Copied command.')">Copy</button></div></div>`;
}
function obOpen(step) {
  OB.step = step || 'welcome';
  el('onb').classList.add('on');
  obRender();
  if (OB.step === 'providers' || OB.step === 'import') obLoadCards(false);
  if ((OB.step === 'providers' || OB.step === 'agent') && typeof puiLoadAll === 'function') puiLoadAll(false);
  if (OB.step === 'import' && !OB.ob) obScan().then(obRender);
}
function obClose(done) {
  if (done) localStorage.setItem(OB_DONE_KEY, String(Date.now()));
  el('onb').classList.remove('on');
  Object.values(OB.timers).forEach(clearTimeout);
  OB.timers = {};
  if (typeof puiCleanup === 'function') puiCleanup();
}
async function obLoadCards(refresh) {
  const url = refresh ? '/api/providers?refresh=1' : '/api/providers';
  const r = await api(url);
  OB.cards = Array.isArray(r) ? r : [];
  if (typeof agSyncProviderSelect === 'function') agSyncProviderSelect(OB.cards);
  if (typeof puiLoadAll === 'function') puiLoadAll(!!refresh);
  if (OB.step === 'providers' || OB.step === 'import') obRender();
}

// OpenBot import. A dry run only lists what it would copy (agents, skills,
// shared tables); it never reads vaults, passwords, cookies or sign-ins.
function obNames(notes, prefix) {
  return (notes || []).filter((n) => n.startsWith(prefix)).map((n) => n.slice(prefix.length).replace(/ \(agent-[^)]*\)$/, '').trim());
}
function obN(n, word) { return `${n} ${word}${n === 1 ? '' : 's'}`; }
function obCounts(a, k, t) { const p = [obN(a, 'agent'), obN(k, 'skill'), obN(t, 'shared table')].filter((x) => !x.startsWith('0 ')); return p.length > 1 ? p.slice(0, -1).join(', ') + ' and ' + p[p.length - 1] : (p[0] || 'nothing'); }
function obFound(r) { return !!r && (r.agents_found + r.skills_found + r.tables_found) > 0; }
async function obScan() {
  const r = await api('/api/migrate-openbot', { method: 'POST', body: JSON.stringify({ dry_run: true }) });
  OB.ob = r && r.dry_run ? r : null;
  return OB.ob;
}
function obList(title, names, max) {
  if (!names.length) return '';
  const more = names.length > max ? ` <span class="muted">and ${names.length - max} more</span>` : '';
  return `<div><strong>${esc(title)}</strong> <span class="badge">${names.length}</span><div class="muted ob-names">${names.slice(0, max).map(esc).join(' · ')}${more}</div></div>`;
}
function obImportHtml() {
  const r = OB.ob;
  if (!r) return '<h2>Import from OpenBot</h2><p class="muted">Looking for OpenBot on this computer…</p>';
  if (!obFound(r)) return `<h2>Import from OpenBot</h2><p class="muted">No OpenBot agents, skills or tables were found in ${esc(r.openbot_dir)}.</p><div class="row sp"><button onclick="obOpen('welcome')">← Back</button><button onclick="obClose(); openMigrate()">Other folder…</button></div>`;
  if (OB.obDone) {
    const d = OB.obDone, failed = (d.notes || []).filter((n) => n.startsWith('failed'));
    return `<h2>Imported from OpenBot</h2>
      <p>${obCounts(d.agents_imported, d.skills_imported, d.tables_imported)} are now in BloodBot. Agents sit in the <strong>migrated</strong> section.</p>
      ${failed.length ? `<p class="ob-bad">${failed.length} could not be copied: ${failed.slice(0, 5).map(esc).join('; ')}</p>` : ''}
      <div class="row sp"><button onclick="obClose(true); go('chat')">Open chats</button><button class="pri" onclick="obOpen('providers')">Connect a provider →</button></div>`;
  }
  const ready = OB.cards.filter((c) => c.ready);
  const opts = (ready.length ? ready : [{ id: 'claude', label: 'Claude' }]).map((c) => `<option value="${esc(c.id)}">${esc(c.label)}${c.ready ? '' : ' (not connected yet)'}</option>`).join('');
  const skipped = (r.notes || []).filter((n) => n.startsWith('skipped')).length;
  return `<h2>Import from OpenBot</h2>
    <p class="muted">Found in ${esc(r.openbot_dir)}. Nothing is copied until you press Import.</p>
    ${obList('Agents', obNames(r.notes, 'found agent: '), 12)}
    ${obList('Skills', obNames(r.notes, 'found skill: '), 12)}
    ${obList('Shared tables', obNames(r.notes, 'found table: '), 12)}
    <p class="muted">Vaults, passwords, cookies and sign-ins are never read.${skipped ? ` ${skipped} private or system table${skipped > 1 ? 's were' : ' was'} left out.` : ''}</p>
    <label>Run imported agents on<select id="ob-imp-prov">${opts}</select></label>
    <div class="row sp"><div class="row"><button onclick="obOpen('welcome')">← Back</button><button onclick="obClose(); openMigrate()">Other folder…</button></div><button class="pri" id="ob-imp-go" onclick="obImport()" ${OB.obBusy ? 'disabled' : ''}>${OB.obBusy ? 'Importing…' : `Import ${obCounts(r.agents_found, r.skills_found, r.tables_found)}`}</button></div>`;
}
async function obImport() {
  if (OB.obBusy) return;
  OB.obBusy = true; const provider = el('ob-imp-prov')?.value || 'claude'; obRender();
  const r = await api('/api/migrate-openbot', { method: 'POST', body: JSON.stringify({ dry_run: false, provider }) });
  OB.obBusy = false;
  if (!r || r.dry_run !== false) { toast('Import failed: ' + (r?.error || 'unknown error')); obRender(); return; }
  OB.obDone = r; obRender();
  if (typeof refreshAll === 'function') refreshAll();
}

function obActKey(kind, id) { return `${kind}:${id}`; }
function obActActive(st) { return !!st && (st.state === 'running' || st.state === 'waiting_browser'); }

function obActionPanelHtml(c, kind) {
  const st = OB.actions[obActKey(kind, c.id)];
  if (!st || st.state === 'idle') return '';
  const active = obActActive(st);
  const secs = st.started_ms ? Math.max(0, Math.round(((active ? Date.now() : (st.done_ms || Date.now())) - st.started_ms) / 1000)) : 0;
  const title = kind === 'install'
    ? (active ? `Installing ${c.label}… ${secs} s` : st.state === 'succeeded' ? `${c.label} installed.` : st.state === 'cancelled' ? 'Install cancelled.' : `Install failed: ${st.error || 'see details'}`)
    : (st.state === 'waiting_browser' ? `Finish sign-in in your browser… ${secs} s` : active ? `Starting sign-in… ${secs} s` : st.state === 'succeeded' ? `Signed in to ${c.label}.` : st.state === 'cancelled' ? 'Sign-in cancelled.' : `Sign-in failed: ${st.error || 'see details'}`);
  const cls = st.state === 'succeeded' ? 'ob-ok' : (st.state === 'failed' ? 'ob-bad' : 'muted');
  let signin = '';
  if (kind === 'login' && (st.url || st.code)) {
    signin = `<div class="ob-signin-box">
      ${st.url ? `<div class="row sp"><a class="btn sm pri" href="${esc(st.url)}" target="_blank" rel="noopener noreferrer">Open sign-in page ↗</a><button class="sm" onclick="obCopy(${ja(st.url)},'Sign-in link copied.')">Copy link</button></div>` : ''}
      ${st.code ? `<div class="ob-code-row"><span class="muted">Code</span><strong class="ob-code">${esc(st.code)}</strong><button class="sm" onclick="obCopy(${ja(st.code)},'Code copied.')">Copy code</button></div>` : ''}
    </div>`;
  }
  const log = st.output_tail ? `<details class="ob-manual"${st.state === 'failed' ? ' open' : ''}><summary>Output log</summary><pre class="ob-log">${esc(st.output_tail)}</pre></details>` : '';
  return `<div class="ob-action">
    <div class="row sp"><span class="${cls}">${esc(title)}</span>${active ? `<button class="xs" onclick="obCancelAction(${ja(kind)},${ja(c.id)})">Cancel</button>` : ''}</div>
    ${signin}${log}
  </div>`;
}

function obCardBadgesHtml(c) {
  const acp = c.is_acp ? '<span class="badge">ACP</span>' : '';
  const inst = c.installed ? `<span class="badge ok">installed${c.version ? ' ' + esc(c.version) : ''}</span>` : '<span class="badge wr">not installed</span>';
  const plan = c.plan ? `<span class="badge ok ob-plan">${esc(c.plan)}</span>` : '';
  let sign = '';
  if (c.installed && !c.is_acp) {
    if (c.signed_in) sign = '<span class="badge ok">signed in</span>';
    else if (c.login_optional) sign = '<span class="badge ok">free models ready</span>';
    else sign = '<span class="badge wr">sign-in needed</span>';
  }
  return `${acp}${inst}${sign}${plan}`;
}

function obManualCmdsHtml(c) {
  const parts = [];
  if (!c.installed) {
    if (isMac && c.install_mac) parts.push(obCmd('Homebrew', c.install_mac));
    if (c.install_cmd) parts.push(obCmd(isMac && c.install_mac ? 'Official script' : 'Install', c.install_cmd));
  }
  if (c.login_cmd && (!c.signed_in || c.login_optional)) {
    parts.push(obCmd(c.login_optional ? 'Optional sign-in' : 'Sign in', c.login_cmd));
  }
  if (!parts.length) return '';
  return `<details class="ob-manual"><summary>Manual terminal command</summary>${parts.join('')}</details>`;
}

function obCardHtml(c) {
  const t = OB.tests[c.id] || {};
  const instAct = OB.actions[obActKey('install', c.id)];
  const loginAct = OB.actions[obActKey('login', c.id)];
  const instBusy = obActActive(instAct);
  const loginBusy = obActActive(loginAct);
  let test = '';
  if (t.pending) test = `<div class="muted">Testing… ${Math.round((Date.now() - (t.started_ms || Date.now())) / 1000)} s</div>`;
  else if (t.ok) test = `<div class="ob-ok">Works. Reply: “${esc(t.reply)}” in ${(t.duration_ms / 1000).toFixed(1)} s</div>`;
  else if (t.error && t.error !== 'not run') test = `<div class="ob-bad">${esc(t.error)}</div>`;

  const canUse = c.ready || (c.installed && (c.signed_in || c.login_optional));
  const actionBtns = [];
  if (!c.is_acp && !c.installed) {
    actionBtns.push(`<button class="sm ${instBusy ? '' : 'pri'}" ${instBusy ? 'disabled' : ''} onclick="obStartAction('install',${ja(c.id)})">${instBusy ? 'Installing…' : `Install ${esc(c.label)}`}</button>`);
  }
  if (!c.is_acp && c.installed && !c.signed_in) {
    actionBtns.push(`<button class="sm ${(c.login_optional || loginBusy) ? '' : 'pri'}" ${loginBusy ? 'disabled' : ''} onclick="obStartAction('login',${ja(c.id)})">${loginBusy ? 'Signing in…' : (c.login_optional ? 'Add account' : 'Sign in')}</button>`);
  }
  actionBtns.push(`<button class="sm" ${c.installed && !t.pending ? '' : 'disabled'} onclick="obTest(${ja(c.id)})">Test a reply</button>`);
  actionBtns.push(`<button class="sm ${canUse ? 'pri' : ''}" ${canUse ? '' : 'disabled'} onclick="obUse(${ja(c.id)})">Use ${esc(c.label)} →</button>`);
  if (typeof puiDefaultProviderBtn === 'function') { const db = puiDefaultProviderBtn(c); if (db) actionBtns.push(db); }
  if (c.is_acp) {
    actionBtns.push(`<button class="xs bad" onclick="obDelAcp(${ja(c.id)})">Remove</button>`);
  }
  return `<div class="card ob-card ${OB.pick === c.id ? 'sel' : ''}">
    <div class="row sp"><strong>${esc(c.label)}</strong><div class="row">${obCardBadgesHtml(c)}</div></div>
    <div class="muted">${esc(c.blurb)}</div>
    ${typeof puiDiagnosticHtml === 'function' ? puiDiagnosticHtml(c) : ''}
    ${obActionPanelHtml(c, 'install')}
    ${obActionPanelHtml(c, 'login')}
    ${obManualCmdsHtml(c)}
    ${test}
    <div class="row">${actionBtns.join('')}${c.docs_url ? `<a class="muted" href="${esc(c.docs_url)}" target="_blank" rel="noopener">docs</a>` : ''}</div>
  </div>`;
}

async function obStartAction(kind, id) {
  const key = obActKey(kind, id);
  const r = await api(`/api/providers/${encodeURIComponent(id)}/${kind}`, { method: 'POST', body: '{}' });
  if (!r || !r.state) { toast(`Could not start ${kind}: ${r?.error || 'unknown error'}`); return; }
  OB.actions[key] = r;
  obRender();
  if (obActActive(r)) obPollAction(kind, id);
  else if (r.state === 'succeeded') obLoadCards(true);
}
function obPollAction(kind, id) {
  const key = obActKey(kind, id);
  clearTimeout(OB.timers[key]);
  if (!obActActive(OB.actions[key])) return;
  OB.timers[key] = setTimeout(async () => {
    const r = await api(`/api/providers/${encodeURIComponent(id)}/${kind}`);
    if (r && r.state) OB.actions[key] = r;
    obRender();
    if (obActActive(r)) obPollAction(kind, id);
    else if (r && r.state === 'succeeded') {
      toast(`${id} ${kind === 'install' ? 'installed' : 'signed in'}.`);
      obLoadCards(true);
    }
  }, 1200);
}
async function obCancelAction(kind, id) {
  const key = obActKey(kind, id);
  clearTimeout(OB.timers[key]);
  const r = await api(`/api/providers/${encodeURIComponent(id)}/${kind}/cancel`, { method: 'POST', body: '{}' });
  if (r && r.state) OB.actions[key] = r;
  obRender();
}

function obAcpSectionHtml() {
  const presets = typeof puiAcpPresetsHtml === 'function' ? puiAcpPresetsHtml() : '';
  if (!OB.acpOpen) {
    return `${presets}<div class="row sp ob-acp-bar"><span class="muted">Have another ACP-compatible CLI (Goose, Zed adapter, custom agent)?</span><button class="sm" onclick="OB.acpOpen=true;obRender()">+ Add ACP provider</button></div>`;
  }
  return `${presets}<div class="card ob-acp-box">
    <div class="row sp"><strong>Add an ACP provider</strong><button class="xs" onclick="OB.acpOpen=false;obRender()">Close</button></div>
    <p class="muted">Connect any CLI that speaks the Agent Client Protocol (ACP) over stdio.</p>
    <div class="ob-acp-form">
      <label>Slug ID<input id="ob-acp-id" placeholder="e.g. goose"></label>
      <label>Display name<input id="ob-acp-label" placeholder="e.g. Goose (ACP)"></label>
      <label>Command<input id="ob-acp-cmd" placeholder="e.g. goose or /usr/local/bin/agent"></label>
      <label>Arguments (space-separated)<input id="ob-acp-args" placeholder="e.g. acp --stdio"></label>
    </div>
    <div class="row sp"><span class="muted">Runs with BloodBot's MCP tools and live streaming.</span><button class="sm pri" ${OB.acpBusy ? 'disabled' : ''} onclick="obSaveAcp()">${OB.acpBusy ? 'Saving…' : 'Save ACP provider'}</button></div>
  </div>`;
}

async function obSaveAcp() {
  if (OB.acpBusy) return;
  const id = (el('ob-acp-id')?.value || '').trim().toLowerCase();
  const label = (el('ob-acp-label')?.value || '').trim();
  const command = (el('ob-acp-cmd')?.value || '').trim();
  const args = (el('ob-acp-args')?.value || '').trim();
  if (!id || !label || !command) { toast('ID, display name, and command are required.'); return; }
  OB.acpBusy = true; obRender();
  const r = await api('/api/providers/acp', { method: 'POST', body: JSON.stringify({ id, label, command, args }) });
  OB.acpBusy = false;
  if (!r || !r.id) { toast('Could not add ACP provider: ' + (r?.error || 'invalid config')); obRender(); return; }
  OB.acpOpen = false;
  toast(`Added ACP provider ${r.label}.`);
  await obLoadCards(false);
}

async function obDelAcp(fullId) {
  const slug = fullId.replace(/^acp:/, '');
  if (!confirm(`Remove custom ACP provider "${slug}"?`)) return;
  const r = await api(`/api/providers/acp/${encodeURIComponent(slug)}`, { method: 'DELETE' });
  if (!r || !r.ok) { toast('Could not remove ACP provider: ' + (r?.error || 'unknown error')); return; }
  toast(`Removed ${slug}.`);
  await obLoadCards(false);
}

async function obTest(id, model) {
  const r = await api(`/api/providers/${encodeURIComponent(id)}/test`, { method: 'POST', body: JSON.stringify({ model: model || '' }) });
  OB.tests[id] = r; obRender(); obPoll(id);
}
function obPoll(id) {
  clearTimeout(OB.timers[id]);
  if (!OB.tests[id]?.pending) return;
  OB.timers[id] = setTimeout(async () => {
    const r = await api(`/api/providers/${encodeURIComponent(id)}/test`);
    if (r && r.provider) OB.tests[id] = r.pending ? { ...r, started_ms: r.started_ms || OB.tests[id].started_ms } : r;
    obRender(); obPoll(id);
  }, 1500);
}
async function obUse(id) {
  OB.pick = id; OB.step = 'agent'; OB.models = []; obRender();
  const r = await api(`/api/providers/${encodeURIComponent(id)}/models`);
  OB.models = Array.isArray(r) ? r : [];
  if (OB.step === 'agent') obRender();
}
async function obRefreshModels() {
  OB.models = []; obRender();
  const r = await api(`/api/providers/${encodeURIComponent(OB.pick)}/models?refresh=1`);
  OB.models = Array.isArray(r) ? r : []; obRender();
}
async function obCreate() {
  const name = el('ob-name').value.trim() || 'Assistant';
  const sel = el('ob-model').value;
  const model = sel === '__custom' ? el('ob-model-c').value.trim() : sel;
  const body = { name, title: 'Personal assistant', section: 'general', provider: OB.pick, model, workspace: el('ob-ws').value.trim() || '.', instructions: el('ob-inst').value, browser_enabled: false };
  const r = await api('/api/agents', { method: 'POST', body: JSON.stringify(body) });
  if (!r || !r.id) { toast('Could not create the agent: ' + (r?.error || 'unknown error')); return; }
  obClose(true); toast(`${name} is ready. Say hi!`);
  S.curAgent = r.id; go('chat');
  setTimeout(() => { if (typeof pickAgent === 'function') pickAgent(r.id); el('c-in')?.focus(); }, 300);
}

function obRender() {
  const box = el('onb-box'); if (!box) return;
  const dots = (obFound(OB.ob) ? ['welcome', 'import', 'providers', 'agent'] : ['welcome', 'providers', 'agent']).map((s) => `<span class="ob-dot ${s === OB.step ? 'on' : ''}"></span>`).join('');
  let h = '';
  if (OB.step === 'welcome') {
    h = `<h2>Welcome to BloodBot</h2>
      <p>Chat with AI agents that run on the subscriptions you already pay for. No API keys, no terminal needed.</p>
      <ol class="muted"><li>Install or sign in to a provider right here (Claude, Codex, Gemini, OpenCode, or any ACP CLI).</li><li>Send one test message.</li><li>Create your first agent and start chatting.</li></ol>
      ${obFound(OB.ob) ? `<div class="item ob-found"><strong>OpenBot found on this computer</strong><div class="muted">${obCounts(OB.ob.agents_found, OB.ob.skills_found, OB.ob.tables_found)} can come with you.</div><div class="row"><button class="sm" onclick="obOpen('import')">Preview the import →</button></div></div>` : ''}
      <div class="row sp"><button onclick="obClose(true)">Skip for now</button><button class="pri" onclick="obOpen('providers')">Connect a provider →</button></div>`;
  } else if (OB.step === 'import') {
    h = obImportHtml();
  } else if (OB.step === 'providers') {
    const cliCards = OB.cards.filter((c) => !String(c.id || '').startsWith('api:'));
    const ready = OB.cards.filter((c) => c.ready).length;
    h = `<h2>Connect a provider</h2>
      <p class="muted">${OB.cards.length ? `${ready} of ${OB.cards.length} ready on this computer. Install and sign in right from these cards.` : 'Checking installed providers and sign-in status…'}</p>
      <div class="ob-grid">${cliCards.map(obCardHtml).join('')}</div>
      ${obAcpSectionHtml()}
      ${typeof puiAccountsSectionHtml === 'function' ? puiAccountsSectionHtml() : ''}
      ${typeof puiDirectSectionHtml === 'function' ? puiDirectSectionHtml() : ''}
      ${typeof puiCompanionStatusHtml === 'function' ? puiCompanionStatusHtml() : ''}
      <div class="row sp"><button onclick="obOpen('welcome')">← Back</button><div class="row"><button onclick="obLoadCards(true)">↻ Check again</button><button onclick="obClose(true)">Close</button></div></div>`;
  } else if (typeof PUI !== 'undefined' && PUI.agentTab === 'team' && typeof puiTeamStepHtml === 'function') {
    h = puiTeamStepHtml();
  } else {
    const c = OB.cards.find((x) => x.id === OB.pick) || { label: OB.pick };
    const opts = OB.models.length ? OB.models.map((m) => `<option value="${esc(m.id)}">${esc(typeof puiRichModelLabel === 'function' ? puiRichModelLabel(m) : (m.label || m.id))}</option>`).join('') : '<option value="">Loading models…</option>';
    h = `<h2>Create your first agent</h2>
      ${typeof puiAgentModeTabsHtml === 'function' ? puiAgentModeTabsHtml() : ''}
      <p class="muted">Runs on ${esc(c.label)}. You can add backup models and switch providers later.</p>
      <label>Name<input id="ob-name" value="Assistant"></label>
      <label>Model<div class="row nw"><select id="ob-model" onchange="el('ob-model-c').style.display=this.value==='__custom'?'':'none';if(typeof puiUpdateModelMeta==='function')puiUpdateModelMeta(this.value)">${opts}<option value="__custom">Other (type a model id)…</option></select>${OB.pick === 'opencode' || String(OB.pick || '').startsWith('api:') ? '<button class="sm" onclick="obRefreshModels()" title="Refresh live model list">↻</button>' : ''}</div></label>
      ${typeof puiModelMetaHtml === 'function' ? puiModelMetaHtml(OB.models, '') : ''}
      <input id="ob-model-c" placeholder="${OB.pick === 'opencode' ? 'provider/model, e.g. anthropic/claude-sonnet-4' : 'model id'}" style="display:none">
      <label>Workspace folder<input id="ob-ws" value="." placeholder="Folder the agent works in"></label>
      <label>Instructions (optional)<textarea id="ob-inst" placeholder="How should this agent behave?"></textarea></label>
      ${typeof puiCompanionStatusHtml === 'function' ? puiCompanionStatusHtml() : ''}
      <div class="row sp"><button onclick="obOpen('providers')">← Back</button><button class="pri" onclick="obCreate()">Create and open chat →</button></div>`;
  }
  box.innerHTML = `<div class="ob-dots">${dots}</div>${h}`;
}

async function obMaybeStart() {
  if (localStorage.getItem(OB_DONE_KEY)) return;
  const agents = await api('/api/agents?lite=1');
  const list = Array.isArray(agents) ? agents : [];
  if (list.length) {
    const cards = await api('/api/providers');
    OB.cards = Array.isArray(cards) ? cards : [];
    const ready = new Set(OB.cards.filter((c) => c.ready).map((c) => c.id));
    if (list.some((a) => ready.has(a.provider))) return;
  }
  obOpen('welcome');
  await obScan();
  if (OB.step === 'welcome' && el('onb').classList.contains('on')) obRender();
  if (!OB.cards.length) obLoadCards(false);
}
const navSetup = el('nav-setup'); if (navSetup) navSetup.onclick = () => { toggleSide(false); obOpen('providers'); };
obMaybeStart();
