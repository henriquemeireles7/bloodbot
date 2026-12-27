// BloodBot onboarding: connect a provider, test one turn, create the first agent.
// Uses app.js globals (el, esc, ja, api, toast, go, pickAgent, S).
const OB = { step: 'welcome', cards: [], pick: '', models: [], tests: {}, timers: {}, ob: null, obDone: null, obBusy: false };
const OB_DONE_KEY = 'bb_onboarded_v1';
const isMac = /Mac/i.test(navigator.platform || navigator.userAgent || '');

function obCopy(text) {
  const ok = () => toast('Copied. Paste it in Terminal.');
  if (navigator.clipboard?.writeText) { navigator.clipboard.writeText(text).then(ok).catch(() => prompt('Copy this command:', text)); return; }
  prompt('Copy this command:', text);
}
function obCmd(label, cmd) {
  if (!cmd) return '';
  return `<div class="ob-cmd"><span class="muted">${esc(label)}</span><div class="row nw"><code>${esc(cmd)}</code><button class="sm" onclick="obCopy(${ja(cmd)})">Copy</button></div></div>`;
}
function obOpen(step) { OB.step = step || 'welcome'; el('onb').classList.add('on'); obRender(); if (OB.step === 'providers' || OB.step === 'import') obLoadCards(); if (OB.step === 'import' && !OB.ob) obScan().then(obRender); }
function obClose(done) {
  if (done) localStorage.setItem(OB_DONE_KEY, String(Date.now()));
  el('onb').classList.remove('on');
  Object.values(OB.timers).forEach(clearTimeout); OB.timers = {};
}
async function obLoadCards() {
  const r = await api('/api/providers');
  OB.cards = Array.isArray(r) ? r : [];
  if (OB.step === 'providers' || OB.step === 'import') obRender();
}

// OpenBot import. A dry run only lists what it would copy (agents, skills,
// shared tables); it never reads vaults, passwords, cookies or sign-ins.
function obNames(notes, prefix) {
  return (notes || []).filter((n) => n.startsWith(prefix)).map((n) => n.slice(prefix.length).replace(/ \(agent-[^)]*\)$/, '').trim());
}
function obN(n, word) { return `${n} ${word}${n === 1 ? "" : "s"}`; }
// "2 agents, 1 skill and 3 tables", leaving out the zeros.
function obCounts(a, k, t) { const p = [obN(a, "agent"), obN(k, "skill"), obN(t, "shared table")].filter((x) => !x.startsWith("0 ")); return p.length > 1 ? p.slice(0, -1).join(", ") + " and " + p[p.length - 1] : (p[0] || "nothing"); }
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

function obCardHtml(c) {
  const t = OB.tests[c.id] || {};
  const inst = c.installed ? `<span class="badge ok">installed ${esc(c.version)}</span>` : '<span class="badge wr">not installed</span>';
  const sign = !c.installed ? '' : c.login_optional ? '<span class="badge ok">ready · free models</span>' : c.signed_in ? '<span class="badge ok">signed in</span>' : c.login_optional ? '<span class="badge">sign-in optional</span>' : '<span class="badge wr">sign-in needed</span>';
  let steps = '';
  if (!c.installed) {
    steps += isMac && c.install_mac ? obCmd('Install with Homebrew', c.install_mac) + obCmd('or with the official script', c.install_cmd) : obCmd('Install', c.install_cmd);
  } else if (!c.signed_in || c.login_optional) {
    steps += obCmd(c.login_optional ? 'Optional: add your own accounts' : 'Sign in (opens your browser)', c.login_cmd);
  }
  let test = '';
  if (t.pending) test = `<div class="muted">Testing… ${Math.round((Date.now() - (t.started_ms || Date.now())) / 1000)} s</div>`;
  else if (t.ok) test = `<div class="ob-ok">Works. Reply: “${esc(t.reply)}” in ${(t.duration_ms / 1000).toFixed(1)} s</div>`;
  else if (t.error && t.error !== 'not run') test = `<div class="ob-bad">${esc(t.error)}</div>`;
  const canUse = c.installed && (c.signed_in || c.login_optional);
  return `<div class="card ob-card ${OB.pick === c.id ? 'sel' : ''}">
    <div class="row sp"><strong>${esc(c.label)}</strong><div class="row">${inst}${sign}</div></div>
    <div class="muted">${esc(c.blurb)}</div>${steps}${test}
    <div class="row">
      <button class="sm" ${c.installed && !t.pending ? '' : 'disabled'} onclick="obTest(${ja(c.id)})">Test a reply</button>
      <button class="sm pri" ${canUse ? '' : 'disabled'} onclick="obUse(${ja(c.id)})">Use ${esc(c.label)} →</button>
      ${c.docs_url ? `<a class="muted" href="${esc(c.docs_url)}" target="_blank" rel="noopener">docs</a>` : ''}
    </div></div>`;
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
      <p>Chat with AI agents that run on the subscriptions you already pay for. No API keys.</p>
      <ol class="muted"><li>Connect a provider: Claude, Codex, Gemini or OpenCode (free models included).</li><li>Send one test message.</li><li>Create your first agent and start chatting.</li></ol>
      ${obFound(OB.ob) ? `<div class="item ob-found"><strong>OpenBot found on this computer</strong><div class="muted">${obCounts(OB.ob.agents_found, OB.ob.skills_found, OB.ob.tables_found)} can come with you.</div><div class="row"><button class="sm" onclick="obOpen('import')">Preview the import →</button></div></div>` : ''}
      <div class="row sp"><button onclick="obClose(true)">Skip for now</button><button class="pri" onclick="obOpen('providers')">Connect a provider →</button></div>`;
  } else if (OB.step === 'import') {
    h = obImportHtml();
  } else if (OB.step === 'providers') {
    const ready = OB.cards.filter((c) => c.ready).length;
    h = `<h2>Connect a provider</h2>
      <p class="muted">${OB.cards.length ? `${ready} of ${OB.cards.length} ready on this computer. Install or sign in from Terminal, then press Check again.` : 'Looking for provider apps…'}</p>
      <div class="ob-grid">${OB.cards.map(obCardHtml).join('')}</div>
      <div class="row sp"><button onclick="obOpen('welcome')">← Back</button><div class="row"><button onclick="obLoadCards()">↻ Check again</button><button onclick="obClose(true)">Close</button></div></div>`;
  } else {
    const c = OB.cards.find((x) => x.id === OB.pick) || { label: OB.pick };
    const opts = OB.models.length ? OB.models.map((m) => `<option value="${esc(m.id)}">${esc(m.label || m.id)}</option>`).join('') : '<option value="">Loading models…</option>';
    h = `<h2>Create your first agent</h2>
      <p class="muted">Runs on ${esc(c.label)}. You can add more agents and switch models later.</p>
      <label>Name<input id="ob-name" value="Assistant"></label>
      <label>Model<div class="row nw"><select id="ob-model" onchange="el('ob-model-c').style.display=this.value==='__custom'?'':'none'">${opts}<option value="__custom">Other (type a model id)…</option></select>${OB.pick === 'opencode' ? '<button class="sm" onclick="obRefreshModels()" title="Ask OpenCode for its current model list">↻</button>' : ''}</div></label>
      <input id="ob-model-c" placeholder="${OB.pick === 'opencode' ? 'provider/model, e.g. anthropic/claude-sonnet-4' : 'model id'}" style="display:none">
      <label>Workspace folder<input id="ob-ws" value="." placeholder="Folder the agent works in"></label>
      <label>Instructions (optional)<textarea id="ob-inst" placeholder="How should this agent behave?"></textarea></label>
      <div class="row sp"><button onclick="obOpen('providers')">← Back</button><button class="pri" onclick="obCreate()">Create and open chat →</button></div>`;
  }
  box.innerHTML = `<div class="ob-dots">${dots}</div>${h}`;
}

async function obMaybeStart() {
  if (localStorage.getItem(OB_DONE_KEY)) return;
  // A fresh install (no agents) opens the welcome at once. The server answers
  // one request at a time and a cold provider check can take a second, so the
  // agent list and the OpenBot scan go first and the provider check goes last.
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
  if (!OB.cards.length) obLoadCards();
}
const navSetup = el('nav-setup'); if (navSetup) navSetup.onclick = () => { toggleSide(false); obOpen('providers'); };
obMaybeStart();
