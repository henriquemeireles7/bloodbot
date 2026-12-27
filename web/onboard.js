// BloodBot onboarding: connect a provider, test one turn, create the first agent.
// Uses app.js globals (el, esc, ja, api, toast, go, pickAgent, S).
const OB = { step: 'welcome', cards: [], pick: '', models: [], tests: {}, timers: {} };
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
function obOpen(step) { OB.step = step || 'welcome'; el('onb').classList.add('on'); obRender(); if (OB.step === 'providers') obLoadCards(); }
function obClose(done) {
  if (done) localStorage.setItem(OB_DONE_KEY, String(Date.now()));
  el('onb').classList.remove('on');
  Object.values(OB.timers).forEach(clearTimeout); OB.timers = {};
}
async function obLoadCards() {
  const r = await api('/api/providers');
  OB.cards = Array.isArray(r) ? r : [];
  if (OB.step === 'providers') obRender();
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
  const dots = ['welcome', 'providers', 'agent'].map((s) => `<span class="ob-dot ${s === OB.step ? 'on' : ''}"></span>`).join('');
  let h = '';
  if (OB.step === 'welcome') {
    h = `<h2>Welcome to BloodBot</h2>
      <p>Chat with AI agents that run on the subscriptions you already pay for. No API keys.</p>
      <ol class="muted"><li>Connect a provider: Claude, Codex, Gemini or OpenCode (free models included).</li><li>Send one test message.</li><li>Create your first agent and start chatting.</li></ol>
      <div class="row sp"><button onclick="obClose(true)">Skip for now</button><button class="pri" onclick="obOpen('providers')">Connect a provider →</button></div>`;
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
  const [agents, cards] = await Promise.all([api('/api/agents'), api('/api/providers')]);
  OB.cards = Array.isArray(cards) ? cards : [];
  const ready = new Set(OB.cards.filter((c) => c.ready).map((c) => c.id));
  const usable = (Array.isArray(agents) ? agents : []).some((a) => ready.has(a.provider));
  if (!usable) obOpen('welcome');
}
const navSetup = el('nav-setup'); if (navSetup) navSetup.onclick = () => { toggleSide(false); obOpen('providers'); };
obMaybeStart();
