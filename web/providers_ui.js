// BloodBot Providers & Guided Onboarding Extensions (card cl-22d0)
// Diagnostics, multi-account profiles, one-click ACP presets, Direct HTTP API /
// local models, default provider, starter team templates & companion status.
// Uses app.js + onboard.js globals (el, esc, ja, api, toast, go, pickAgent, S, OB).
'use strict';

const PUI_DEF_KEY = 'bb_default_provider';
const PUI_ACC_PROVS = ['claude', 'codex', 'gemini', 'opencode'];
const PUI_BUILTINS = [
  ['claude', 'claude (Claude Code sub)'],
  ['codex', 'codex (Codex CLI sub)'],
  ['gemini', 'gemini (Gemini CLI sub)'],
  ['opencode', 'opencode (OpenCode CLI, free + any provider)'],
  ['mock', 'mock (local deterministic)'],
];
const PUI_TEMPLATES = [
  { id: 'solo-founder', name: 'Solo Founder', count: 4, roles: 'CEO · Builder · Growth · Ops', extras: '#hq channel + Daily Founder Pulse routine', blurb: 'Compact 4-agent crew to ship code, grow, and run ops.' },
  { id: 'app-studio', name: 'App Studio', count: 6, roles: 'Product · Builder · Design · QA · Growth · Security', extras: '#ship-room channel + 4h Studio Board Triage routine', blurb: 'Full product-engineering pod with QA, Design, and Security gates.' },
  { id: 'repo-maintainer', name: 'Repo Maintainer', count: 4, roles: 'Maintainer · Reviewer · Triage · Perf', extras: '#triage channel for release & review coordination', blurb: 'Open-source & library maintenance fleet for diffs, triage, and perf.' },
];
const PUI_DIRECT_FALLBACK = [
  { id: 'ollama', label: 'Ollama (Local)', kind: 'openai_compat', base_url: 'http://127.0.0.1:11434/v1', default_model: 'qwen2.5-coder:7b', api_key_name: '', blurb: 'Local open-weight models via Ollama.', docs_url: 'https://ollama.com' },
  { id: 'lmstudio', label: 'LM Studio (Local)', kind: 'openai_compat', base_url: 'http://127.0.0.1:1234/v1', default_model: 'local-model', api_key_name: '', blurb: 'Local GGUF/MLX server via LM Studio.', docs_url: 'https://lmstudio.ai' },
  { id: 'openrouter', label: 'OpenRouter', kind: 'openai_compat', base_url: 'https://openrouter.ai/api/v1', default_model: 'anthropic/claude-sonnet-4', api_key_name: 'OPENROUTER_API_KEY', blurb: 'Multi-model HTTP API gateway.', docs_url: 'https://openrouter.ai/docs' },
  { id: 'deepseek', label: 'DeepSeek API', kind: 'openai_compat', base_url: 'https://api.deepseek.com/v1', default_model: 'deepseek-chat', api_key_name: 'DEEPSEEK_API_KEY', blurb: 'DeepSeek chat and reasoning models.', docs_url: 'https://api-docs.deepseek.com' },
  { id: 'anthropic-api', label: 'Anthropic API', kind: 'anthropic', base_url: 'https://api.anthropic.com/v1', default_model: 'claude-sonnet-4-20250514', api_key_name: 'ANTHROPIC_API_KEY', blurb: 'Direct Anthropic Messages API.', docs_url: 'https://docs.anthropic.com' },
  { id: 'openai-api', label: 'OpenAI API', kind: 'openai_compat', base_url: 'https://api.openai.com/v1', default_model: 'gpt-4.1', api_key_name: 'OPENAI_API_KEY', blurb: 'Direct OpenAI Chat Completions API.', docs_url: 'https://platform.openai.com/docs' },
];

const PUI = {
  accounts: [], accountsLoaded: false, accOpen: false, accBusy: false, accActions: {}, timers: {},
  acpPresets: [], acpLoaded: false, acpAdding: '',
  direct: [], directPresets: [], directLoaded: false, directOpen: false, directBusy: false, directPresetSel: '',
  vaultKeys: [], companions: null, logins: null, profiles: null,
  agentTab: 'single', teamSel: 'solo-founder', teamBusy: false,
  drafts: { acc: null, direct: null }, _booting: false,
};

const puiSafeUrl = (u) => (/^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '');
const puiRender = () => { if (typeof obRender === 'function') obRender(); };
const puiActActive = (st) => !!st && (st.state === 'running' || st.state === 'waiting_browser');
const puiAccKey = (prov, slug) => `${prov}@${slug}`;
const puiDomId = (ref) => `pui-acc-act-${String(ref).replace(/[^a-zA-Z0-9_-]/g, '_')}`;
function puiCopy(text, label) {
  if (typeof obCopy === 'function') { obCopy(text, label); return; }
  navigator.clipboard?.writeText(text).then(() => toast(label || 'Copied.')).catch(() => prompt('Copy:', text));
}
function puiCleanup() { Object.values(PUI.timers).forEach(clearTimeout); PUI.timers = {}; }

// ── 1. Default Provider Preference ───────────────────────────────────────────
function puiGetDefaultProvider() {
  try { return (localStorage.getItem(PUI_DEF_KEY) || '').trim(); } catch { return ''; }
}
function puiSetDefaultProvider(id) {
  const next = puiGetDefaultProvider() === id ? '' : String(id || '').trim();
  try { if (next) localStorage.setItem(PUI_DEF_KEY, next); else localStorage.removeItem(PUI_DEF_KEY); } catch {}
  toast(next ? `Default provider set to ${next}.` : 'Default provider cleared.');
  puiSyncAllProviderSelects(); puiRender();
}
function puiDefaultProviderBtn(card) {
  if (!card || !card.id) return '';
  const canUse = card.ready || (card.installed && (card.signed_in || card.login_optional)) || String(card.id).startsWith('api:');
  if (!canUse) return '';
  const on = puiGetDefaultProvider() === card.id;
  return `<button type="button" class="sm pui-def-btn${on ? ' on' : ''}" onclick="puiSetDefaultProvider(${ja(card.id)})" title="${on ? 'Default for new agents (click to clear)' : 'Use as default for new agents'}">${on ? '★ Default' : '☆ Set default'}</button>`;
}

// ── 2. Provider Card Diagnostic Banner ───────────────────────────────────────
function puiDiagnosticHtml(card) {
  const msg = String(card?.diagnostic || '').trim();
  if (!msg) return '';
  const m = msg.match(/`([^`]{4,140})`/);
  const copyBtn = m ? `<button type="button" class="xs pui-diag-copy" onclick="puiCopy(${ja(m[1])},'Fix command copied.')">Copy fix</button>` : '';
  return `<div class="pui-diag" role="alert"><div class="row sp"><strong class="pui-diag-title">⚠ Action needed</strong>${copyBtn}</div><div class="pui-diag-msg">${esc(msg)}</div></div>`;
}

// ── 3. Rich Model Formatting (efforts, context window, source) ───────────────
function puiFmtCtx(n) {
  const v = Number(n || 0);
  return !v ? '' : (v >= 1000000 ? `${(v / 1000000).toFixed(v % 1000000 ? 1 : 0)}M ctx` : `${Math.round(v / 1000)}k ctx`);
}
function puiRichModelLabel(m) {
  if (!m) return '';
  const parts = [m.label || m.id], ctx = puiFmtCtx(m.context_window);
  if (ctx) parts.push(ctx);
  if (m.is_default) parts.push('default');
  if (m.source === 'live') parts.push('live');
  return parts.join(' · ');
}
function puiModelMetaHtml(models, selectedId) {
  if (!Array.isArray(models) || !models.length) return '';
  const m = models.find((x) => x.id === selectedId) || models.find((x) => x.is_default) || models[0];
  if (!m) return '';
  const chips = [], ctx = puiFmtCtx(m.context_window);
  if (ctx) chips.push(`<span class="badge">${esc(ctx)}</span>`);
  if (Array.isArray(m.efforts) && m.efforts.length) chips.push(`<span class="badge in">efforts: ${esc(m.efforts.join(', '))}</span>`);
  if (m.source) chips.push(`<span class="badge ${m.source === 'live' ? 'ok' : ''}">${esc(m.source)}</span>`);
  return chips.length ? `<div class="row pui-model-meta" id="pui-model-meta">${chips.join('')}</div>` : '<div id="pui-model-meta"></div>';
}
function puiUpdateModelMeta(selectedId) {
  const box = el('pui-model-meta');
  if (box && typeof OB !== 'undefined') box.outerHTML = puiModelMetaHtml(OB.models, selectedId);
}

// ── 4. Multi-Account Profiles per Provider ───────────────────────────────────
async function puiLoadAccounts(refresh) {
  const r = await api(refresh ? '/api/providers/accounts?refresh=1' : '/api/providers/accounts').catch(() => []);
  PUI.accounts = Array.isArray(r) ? r : [];
  PUI.accountsLoaded = true;
  puiSyncAllProviderSelects();
  return PUI.accounts;
}

function puiAccActionHtml(prov, slug) {
  const key = puiAccKey(prov, slug), st = PUI.accActions[key];
  if (!st || st.state === 'idle') return '';
  const active = puiActActive(st);
  const secs = st.started_ms ? Math.max(0, Math.round(((active ? Date.now() : (st.done_ms || Date.now())) - st.started_ms) / 1000)) : 0;
  const title = st.state === 'waiting_browser' ? `Finish sign-in for ${key} in your browser… ${secs} s`
    : active ? `Starting sign-in for ${key}… ${secs} s`
    : st.state === 'succeeded' ? `Signed in to ${key}.`
    : st.state === 'cancelled' ? 'Sign-in cancelled.'
    : `Sign-in failed: ${st.error || 'see output'}`;
  const cls = st.state === 'succeeded' ? 'ob-ok' : (st.state === 'failed' ? 'ob-bad' : 'muted');
  const url = puiSafeUrl(st.url);
  const signin = (url || st.code) ? `<div class="ob-signin-box">
    ${url ? `<div class="row sp"><a class="btn sm pri" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open sign-in page ↗</a><button type="button" class="sm" onclick="puiCopy(${ja(url)},'Sign-in link copied.')">Copy link</button></div>` : ''}
    ${st.code ? `<div class="ob-code-row"><span class="muted">Code</span><strong class="ob-code">${esc(st.code)}</strong><button type="button" class="sm" onclick="puiCopy(${ja(st.code)},'Code copied.')">Copy code</button></div>` : ''}
  </div>` : '';
  const log = st.output_tail ? `<details class="ob-manual"${st.state === 'failed' ? ' open' : ''}><summary>Output log</summary><pre class="ob-log">${esc(st.output_tail)}</pre></details>` : '';
  return `<div class="ob-action pui-acc-act"><div class="row sp"><span class="${cls}">${esc(title)}</span>${active ? `<button type="button" class="xs" onclick="puiCancelAccountLogin(${ja(prov)},${ja(slug)})">Cancel</button>` : ''}</div>${signin}${log}</div>`;
}

function puiAccountsSectionHtml() {
  const byProv = {};
  for (const a of PUI.accounts) (byProv[a.provider || 'claude'] = byProv[a.provider || 'claude'] || []).push(a);
  const groups = Object.keys(byProv).sort().map((prov) => {
    const rows = byProv[prov].map((a) => {
      const ref = puiAccKey(a.provider, a.slug), busy = puiActActive(PUI.accActions[ref]);
      const badge = a.signed_in
        ? `<span class="badge ok">signed in</span>${a.plan ? `<span class="badge ok ob-plan">${esc(a.plan)}</span>` : ''}`
        : `<span class="badge wr">${esc(a.auth_state || 'sign-in needed')}</span>`;
      return `<div class="item pui-acc-row">
        <div class="row sp">
          <div class="row"><span class="badge in mono">${esc(ref)}</span><strong>${esc(a.label || a.slug)}</strong>${badge}</div>
          <div class="row">
            <button type="button" class="xs${!a.signed_in ? ' pri' : ''}" ${busy ? 'disabled' : ''} onclick="puiLoginAccount(${ja(a.provider)},${ja(a.slug)})">${busy ? 'Signing in…' : (a.signed_in ? 'Re-auth' : 'Sign in')}</button>
            <button type="button" class="xs" onclick="obUse(${ja(ref)})">Use →</button>
            <button type="button" class="xs bad" onclick="puiDeleteAccount(${ja(a.provider)},${ja(a.slug)})">Remove</button>
          </div>
        </div>
        ${a.note ? `<div class="muted pui-sub">${esc(a.note)}</div>` : ''}
        <div id="${esc(puiDomId(ref))}">${puiAccActionHtml(a.provider, a.slug)}</div>
      </div>`;
    }).join('');
    return `<div class="pui-acc-group"><div class="pui-group-lbl">${esc(prov)}</div><div class="col">${rows}</div></div>`;
  }).join('');

  const d = PUI.drafts.acc || { provider: 'claude', slug: '', label: '' };
  const form = PUI.accOpen ? `<div class="pui-subform">
    <div class="ob-acp-form">
      <label>Provider<select id="pui-acc-prov">${PUI_ACC_PROVS.map((p) => `<option value="${esc(p)}"${d.provider === p ? ' selected' : ''}>${esc(p)}</option>`).join('')}</select></label>
      <label>Account slug<input id="pui-acc-slug" value="${esc(d.slug)}" placeholder="e.g. work, personal"></label>
      <label>Display label<input id="pui-acc-label" value="${esc(d.label)}" placeholder="e.g. Work Claude"></label>
    </div>
    <div class="row sp">
      <span class="muted">Uses an isolated config folder on disk — use <code>claude@work</code> in any agent or backup model.</span>
      <div class="row">
        <button type="button" class="sm" onclick="PUI.accOpen=false;puiRender()">Cancel</button>
        <button type="button" class="sm pri" ${PUI.accBusy ? 'disabled' : ''} onclick="puiAddAccount()">${PUI.accBusy ? 'Creating…' : 'Create account'}</button>
      </div>
    </div>
  </div>` : '';

  return `<section class="card pui-sec">
    <div class="row sp">
      <div><h3>Extra Accounts &amp; Multi-Profile <span class="badge">${PUI.accounts.length}</span></h3><div class="muted">Uses an isolated config folder on disk — use <code>claude@work</code> in any agent or backup model.</div></div>
      <div class="row">
        <button type="button" class="sm" onclick="puiLoadAccounts(true).then(puiRender)" title="Refresh accounts">↻</button>
        <button type="button" class="sm" onclick="PUI.accOpen=!PUI.accOpen;puiRender()">${PUI.accOpen ? 'Hide form' : '+ Add extra account'}</button>
      </div>
    </div>
    ${form}
    ${groups || (!PUI.accOpen ? '<div class="muted">No extra accounts yet. Add a second subscription (e.g. Work + Personal) for quota headroom or clean separation.</div>' : '')}
  </section>`;
}

async function puiAddAccount() {
  if (PUI.accBusy) return;
  const provider = (el('pui-acc-prov')?.value || 'claude').trim().toLowerCase();
  const slug = (el('pui-acc-slug')?.value || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  const label = (el('pui-acc-label')?.value || '').trim();
  if (!slug) { toast('Account slug is required (letters, numbers, - or _).'); return; }
  PUI.drafts.acc = { provider, slug, label }; PUI.accBusy = true; puiRender();
  const r = await api('/api/providers/accounts', { method: 'POST', body: JSON.stringify({ provider, slug, label: label || `${provider} (${slug})` }) });
  PUI.accBusy = false;
  if (!r || r.ok === false || !r.slug) { toast('Could not add account: ' + (r?.error || 'invalid account')); puiRender(); return; }
  PUI.drafts.acc = null; PUI.accOpen = false;
  toast(`Created ${provider}@${r.slug}. Click Sign in to connect it.`);
  await puiLoadAccounts(false);
  if (typeof obLoadCards === 'function') obLoadCards(false); else puiRender();
}

async function puiDeleteAccount(provider, slug) {
  const ref = puiAccKey(provider, slug);
  if (!confirm(`Remove extra account "${ref}"? Its isolated profile config will be unlinked.`)) return;
  clearTimeout(PUI.timers[ref]); delete PUI.accActions[ref];
  const r = await api(`/api/providers/accounts/${encodeURIComponent(provider)}/${encodeURIComponent(slug)}`, { method: 'DELETE' });
  if (r && r.ok === false) { toast('Could not remove account: ' + (r.error || 'unknown error')); return; }
  toast(`Removed ${ref}.`);
  await puiLoadAccounts(false);
  if (typeof obLoadCards === 'function') obLoadCards(false); else puiRender();
}

async function puiLoginAccount(provider, slug) {
  const ref = puiAccKey(provider, slug);
  const r = await api(`/api/providers/${encodeURIComponent(provider)}/login?account=${encodeURIComponent(slug)}`, { method: 'POST', body: '{}' });
  if (!r || !r.state) { toast(`Could not start sign-in for ${ref}: ${r?.error || 'unknown error'}`); return; }
  PUI.accActions[ref] = r; puiRender();
  if (puiActActive(r)) puiPollAccountLogin(provider, slug);
  else if (r.state === 'succeeded') puiLoadAccounts(true).then(puiRender);
}

function puiPollAccountLogin(provider, slug) {
  const ref = puiAccKey(provider, slug);
  clearTimeout(PUI.timers[ref]);
  if (!puiActActive(PUI.accActions[ref])) return;
  PUI.timers[ref] = setTimeout(async () => {
    const r = await api(`/api/providers/${encodeURIComponent(provider)}/login?account=${encodeURIComponent(slug)}`);
    if (r && r.state) PUI.accActions[ref] = r;
    const host = el(puiDomId(ref));
    if (host && puiActActive(r)) { host.innerHTML = puiAccActionHtml(provider, slug); puiPollAccountLogin(provider, slug); return; }
    if (r && r.state === 'succeeded') {
      toast(`Signed in to ${ref}.`); await puiLoadAccounts(true);
      if (typeof obLoadCards === 'function') obLoadCards(true); else puiRender();
    } else puiRender();
  }, 1200);
}

async function puiCancelAccountLogin(provider, slug) {
  const ref = puiAccKey(provider, slug);
  clearTimeout(PUI.timers[ref]);
  const r = await api(`/api/providers/${encodeURIComponent(provider)}/login/cancel?account=${encodeURIComponent(slug)}`, { method: 'POST', body: '{}' }).catch(() => null);
  PUI.accActions[ref] = (r && r.state) ? r : { state: 'cancelled' }; puiRender();
}

// ── 5. One-Click ACP CLI Presets ─────────────────────────────────────────────
async function puiLoadAcpPresets() {
  const r = await api('/api/providers/acp/presets').catch(() => []);
  PUI.acpPresets = Array.isArray(r) ? r : []; PUI.acpLoaded = true;
  return PUI.acpPresets;
}

function puiAcpPresetsHtml() {
  if (!PUI.acpLoaded && !PUI.acpPresets.length) return '<div class="pui-presets-wrap"><div class="muted">Checking ACP CLI presets…</div></div>';
  if (!PUI.acpPresets.length) return '';
  const mac = typeof isMac !== 'undefined' ? isMac : /Mac/i.test(navigator.platform || '');
  const cards = PUI.acpPresets.map((p) => {
    const adding = PUI.acpAdding === p.id, cmd = (mac && p.install_mac) ? p.install_mac : p.install_cmd, docs = puiSafeUrl(p.docs_url);
    const dot = p.installed ? `<span class="pui-inst-pill on" title="${esc(p.binary_path || 'Detected on PATH')}"><span class="pui-dot"></span>Installed</span>` : '<span class="pui-inst-pill">Not installed</span>';
    const act = p.already_added ? '<span class="badge ok">Added ✓</span>' : `<button type="button" class="xs${p.installed ? ' pri' : ''}" ${adding ? 'disabled' : ''} onclick="puiAddAcpPreset(${ja(p.id)})">${adding ? 'Adding…' : '+ Add'}</button>`;
    const inst = (!p.installed && cmd) ? `<button type="button" class="xs" onclick="puiCopy(${ja(cmd)},'Install command copied.')" title="${esc(cmd)}">Copy install</button>` : '';
    return `<div class="pui-preset-card${p.already_added ? ' added' : ''}"><div class="row sp"><strong>${esc(p.label)}</strong>${dot}</div><div class="muted pui-sub">${esc(p.blurb || `${p.command} ${p.args || ''}`)}</div><div class="row sp pui-preset-foot"><div class="row">${act}${inst}</div>${docs ? `<a class="muted pui-doc" href="${esc(docs)}" target="_blank" rel="noopener">docs</a>` : ''}</div></div>`;
  }).join('');
  return `<div class="pui-presets-wrap"><div class="row sp"><strong>One-Click ACP CLI Presets</strong><span class="muted">Add compatible agent CLIs in one click</span></div><div class="pui-preset-grid">${cards}</div></div>`;
}

async function puiAddAcpPreset(id) {
  if (PUI.acpAdding) return;
  PUI.acpAdding = id; puiRender();
  const r = await api(`/api/providers/acp/presets/${encodeURIComponent(id)}`, { method: 'POST', body: '{}' });
  PUI.acpAdding = '';
  if (!r || r.ok === false) { toast('Could not add preset: ' + (r?.error || 'unknown error')); puiRender(); return; }
  toast(`Added ${r.label || id} (ACP).`);
  await puiLoadAcpPresets();
  if (typeof obLoadCards === 'function') await obLoadCards(false); else puiRender();
}

// ── 6. Direct HTTP API & Local Model Providers ───────────────────────────────
async function puiLoadDirect() {
  const [list, presets, keys] = await Promise.all([
    api('/api/providers/direct').catch(() => []),
    api('/api/providers/direct/presets').catch(() => []),
    api('/api/vault?kind=api_key').catch(() => []),
  ]);
  PUI.direct = Array.isArray(list) ? list : [];
  PUI.directPresets = Array.isArray(presets) && presets.length ? presets : PUI_DIRECT_FALLBACK;
  PUI.vaultKeys = Array.isArray(keys) ? keys : [];
  PUI.directLoaded = true;
  puiSyncAllProviderSelects();
  return PUI.direct;
}

function puiFillDirectPreset(presetId) {
  PUI.directOpen = true; PUI.directPresetSel = presetId;
  const p = presetId === 'custom' ? null : (PUI.directPresets.length ? PUI.directPresets : PUI_DIRECT_FALLBACK).find((x) => x.id === presetId);
  PUI.drafts.direct = p
    ? { id: p.id || '', label: p.label || '', kind: p.kind || 'openai_compat', base_url: p.base_url || '', default_model: p.default_model || '', api_key_name: p.api_key_name || '', blurb: p.blurb || '', docs_url: p.docs_url || '' }
    : { id: '', label: '', kind: 'openai_compat', base_url: '', default_model: '', api_key_name: '', blurb: '', docs_url: '' };
  puiRender();
}

function puiDirectSectionHtml() {
  const presets = PUI.directPresets.length ? PUI.directPresets : PUI_DIRECT_FALLBACK;
  const tests = (typeof OB !== 'undefined' && OB.tests) ? OB.tests : {};
  const rows = PUI.direct.map((d) => {
    const fullId = `api:${d.id}`, t = tests[fullId] || {};
    const keyBadge = !d.api_key_name ? '<span class="badge ok">Local</span>'
      : (d.has_key ? `<span class="badge ok">API Key ready (${esc(d.key_hint || '****')})</span>` : '<span class="badge wr">Key needed</span>');
    const testLine = t.pending ? '<div class="muted pui-sub">Testing…</div>'
      : t.ok ? `<div class="ob-ok pui-sub">Works (${(t.duration_ms / 1000).toFixed(1)} s): “${esc(t.reply)}”</div>`
      : (t.error && t.error !== 'not run' ? `<div class="ob-bad pui-sub">${esc(t.error)}</div>` : '');
    return `<div class="item pui-dir-row">
      <div class="row sp">
        <div class="row"><strong>${esc(d.label || d.id)}</strong><span class="badge in mono">${esc(fullId)}</span>${keyBadge}</div>
        <div class="row">
          <button type="button" class="xs" ${t.pending ? 'disabled' : ''} onclick="obTest(${ja(fullId)})">Test</button>
          <button type="button" class="xs pri" onclick="obUse(${ja(fullId)})">Use for agent →</button>
          <button type="button" class="xs bad" onclick="puiDeleteDirect(${ja(d.id)})">Remove</button>
        </div>
      </div>
      <div class="mono muted pui-sub">${esc(d.kind || 'openai_compat')} · ${esc(d.base_url)}${d.default_model ? ` · model: ${esc(d.default_model)}` : ''}</div>
      ${testLine}
    </div>`;
  }).join('');

  const f = PUI.drafts.direct || { id: '', label: '', kind: 'openai_compat', base_url: '', default_model: '', api_key_name: '', blurb: '', docs_url: '' };
  const keyOpts = PUI.vaultKeys.map((k) => `<option value="${esc(k.name)}">${esc(k.name)} (${esc(k.hint || '****')})</option>`).join('');
  const pills = [...presets.map((p) => ({ id: p.id, label: p.label })), { id: 'custom', label: 'Custom' }]
    .map((p) => `<button type="button" class="xs${PUI.directPresetSel === p.id ? ' on' : ''}" onclick="puiFillDirectPreset(${ja(p.id)})">${esc(p.label)}</button>`).join('');
  const form = PUI.directOpen ? `<div class="pui-subform">
    <div class="row pillbtn">${pills}</div>
    <div class="ob-acp-form">
      <label>Slug ID<input id="pui-d-id" value="${esc(f.id)}" placeholder="e.g. ollama, openrouter"></label>
      <label>Display name<input id="pui-d-label" value="${esc(f.label)}" placeholder="e.g. Ollama (Local)"></label>
      <label>API format<select id="pui-d-kind"><option value="openai_compat"${f.kind !== 'anthropic' ? ' selected' : ''}>OpenAI-compatible (/v1)</option><option value="anthropic"${f.kind === 'anthropic' ? ' selected' : ''}>Anthropic Messages API</option></select></label>
      <label>Base URL<input id="pui-d-url" value="${esc(f.base_url)}" placeholder="http://127.0.0.1:11434/v1"></label>
      <label>Default model<input id="pui-d-model" value="${esc(f.default_model)}" placeholder="e.g. qwen2.5-coder:7b"></label>
      <label>Vault API key name (blank for local)<input id="pui-d-kname" list="pui-vault-keys" value="${esc(f.api_key_name)}" placeholder="e.g. OPENROUTER_API_KEY"><datalist id="pui-vault-keys">${keyOpts}</datalist></label>
    </div>
    <div class="pui-key-save"><label>Quick-save new key to encrypted vault (optional — never sent to provider config)<input id="pui-d-kval" type="password" autocomplete="off" placeholder="Paste API key to encrypt via /api/keys (leave blank if saved or local)"></label></div>
    <input type="hidden" id="pui-d-blurb" value="${esc(f.blurb || '')}"><input type="hidden" id="pui-d-docs" value="${esc(f.docs_url || '')}">
    <div class="row sp">
      <span class="muted">Secrets stay in BloodBot's AES-256-GCM vault and are referenced by key name only.</span>
      <div class="row"><button type="button" class="sm" onclick="PUI.directOpen=false;puiRender()">Cancel</button><button type="button" class="sm pri" ${PUI.directBusy ? 'disabled' : ''} onclick="puiSaveDirect()">${PUI.directBusy ? 'Saving…' : 'Save Direct provider'}</button></div>
    </div>
  </div>` : `<div class="row pillbtn">${pills}</div>`;

  return `<section class="card pui-sec">
    <div class="row sp">
      <div><h3>Direct HTTP API &amp; Local Models <span class="badge">${PUI.direct.length}</span></h3><div class="muted">Connect Ollama, LM Studio, OpenRouter, DeepSeek, or direct OpenAI / Anthropic endpoints.</div></div>
      <button type="button" class="sm" onclick="PUI.directOpen=!PUI.directOpen;puiRender()">${PUI.directOpen ? 'Hide form' : '+ Add Direct / Local'}</button>
    </div>
    ${form}${rows ? `<div class="col">${rows}</div>` : ''}
  </section>`;
}

async function puiSaveDirect() {
  if (PUI.directBusy) return;
  const id = (el('pui-d-id')?.value || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  const label = (el('pui-d-label')?.value || '').trim(), kind = (el('pui-d-kind')?.value || 'openai_compat').trim();
  const base_url = (el('pui-d-url')?.value || '').trim(), default_model = (el('pui-d-model')?.value || '').trim();
  const api_key_name = (el('pui-d-kname')?.value || '').trim(), keySecret = el('pui-d-kval')?.value || '';
  const blurb = (el('pui-d-blurb')?.value || '').trim(), docs_url = (el('pui-d-docs')?.value || '').trim();
  if (!id || !label || !base_url) { toast('Slug ID, display name, and Base URL are required.'); return; }
  if (keySecret && !api_key_name) { toast('Enter a Vault API key name to save that secret.'); return; }
  PUI.drafts.direct = { id, label, kind, base_url, default_model, api_key_name, blurb, docs_url };
  PUI.directBusy = true; puiRender();
  if (keySecret && api_key_name) {
    const kr = await api('/api/keys', { method: 'POST', body: JSON.stringify({ name: api_key_name, kind: 'api_key', scope: 'global', value: keySecret }) });
    if (el('pui-d-kval')) el('pui-d-kval').value = '';
    if (!kr || kr.ok === false) { PUI.directBusy = false; toast('Could not save API key: ' + (kr?.error || 'unknown error')); puiRender(); return; }
  }
  const r = await api('/api/providers/direct', { method: 'POST', body: JSON.stringify({ id, label, kind, base_url, default_model, api_key_name, blurb, docs_url }) });
  PUI.directBusy = false;
  if (!r || r.ok === false || !r.id) { toast('Could not save Direct provider: ' + (r?.error || 'invalid config')); puiRender(); return; }
  PUI.drafts.direct = null; PUI.directOpen = false; toast(`Saved ${label} (api:${r.id}).`);
  await puiLoadDirect();
  if (typeof obLoadCards === 'function') await obLoadCards(false); else puiRender();
}

async function puiDeleteDirect(id) {
  if (!confirm(`Remove Direct API provider "api:${id}"? Saved vault keys are kept.`)) return;
  const r = await api(`/api/providers/direct/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (r && r.ok === false) { toast('Could not remove Direct provider: ' + (r.error || 'unknown error')); return; }
  toast(`Removed api:${id}.`);
  await puiLoadDirect();
  if (typeof obLoadCards === 'function') await obLoadCards(false); else puiRender();
}

// ── 7. Guided Onboarding: Starter Team Templates & Companion Status Strip ────
async function puiLoadCompanionStatus() {
  const [cmps, logs, profs] = await Promise.all([
    api('/api/companions').catch(() => []),
    api('/api/logins').catch(() => []),
    api('/api/browser/profiles').catch(() => ({ profiles: [] })),
  ]);
  PUI.companions = Array.isArray(cmps) ? cmps : [];
  PUI.logins = Array.isArray(logs) ? logs : [];
  PUI.profiles = Array.isArray(profs?.profiles) ? profs.profiles : (Array.isArray(profs) ? profs : []);
}

function puiCompanionStatusHtml() {
  const cN = Array.isArray(PUI.companions) ? PUI.companions.length : null;
  const lN = Array.isArray(PUI.logins) ? PUI.logins.length : null;
  const pN = Array.isArray(PUI.profiles) ? PUI.profiles.length : null;
  const cTxt = cN === null ? 'checking…' : (cN ? `${cN} paired` : 'none paired');
  const lTxt = lN === null ? 'checking…' : `${lN} saved login${lN === 1 ? '' : 's'}`;
  const pTxt = pN !== null && pN > 0 ? ` · ${pN} profile${pN === 1 ? '' : 's'}` : '';
  return `<div class="pui-strip row sp"><div class="row"><span class="badge ${cN ? 'ok' : ''}">Mac / Cloud Companions: ${esc(cTxt)}</span><span class="badge ${lN ? 'in' : ''}">Browser Vault: ${esc(lTxt)}${esc(pTxt)}</span></div><button type="button" class="xs" onclick="obClose(true);go('vault')">Pair Mac or manage logins in Settings →</button></div>`;
}

function puiAgentModeTabsHtml() {
  return `<div class="pui-tabs" role="tablist" aria-label="Agent creation mode"><button type="button" role="tab" aria-selected="${PUI.agentTab === 'single'}" class="pui-tab${PUI.agentTab === 'single' ? ' on' : ''}" onclick="PUI.agentTab='single';puiRender()">Single Agent</button><button type="button" role="tab" aria-selected="${PUI.agentTab === 'team'}" class="pui-tab${PUI.agentTab === 'team' ? ' on' : ''}" onclick="PUI.agentTab='team';puiRender()">Starter Team Template</button></div>`;
}

function puiTeamStepHtml() {
  const cards = PUI_TEMPLATES.map((t) => {
    const on = PUI.teamSel === t.id;
    return `<button type="button" class="pui-team-card${on ? ' on' : ''}" onclick="PUI.teamSel=${ja(t.id)};puiRender()"><div class="row sp"><strong>${esc(t.name)}</strong><span class="badge ${on ? 'ok' : 'in'}">${t.count} agents</span></div><div class="muted pui-sub">${esc(t.blurb)}</div><div class="mono pui-team-roles">${esc(t.roles)}</div><div class="muted pui-sub">${esc(t.extras)}</div></button>`;
  }).join('');
  return `<h2>Launch a starter team</h2>${puiAgentModeTabsHtml()}<p class="muted">Create a coordinated multi-agent team, command channel, and schedule in one click.</p><div class="pui-team-grid">${cards}</div><label>Workspace folder<input id="pui-team-ws" value="." placeholder="Folder the team works in"></label>${puiCompanionStatusHtml()}<div class="row sp"><button type="button" onclick="obOpen('providers')">← Back</button><button type="button" class="pri" ${PUI.teamBusy ? 'disabled' : ''} onclick="puiApplyTemplate(${ja(PUI.teamSel)})">${PUI.teamBusy ? 'Creating team…' : 'Create starter team →'}</button></div>`;
}

async function puiApplyTemplate(templateId) {
  if (PUI.teamBusy) return;
  const tpl = templateId || PUI.teamSel || 'solo-founder', ws = (el('pui-team-ws')?.value || '.').trim() || '.';
  PUI.teamBusy = true; puiRender();
  const r = await api('/api/templates/apply', { method: 'POST', body: JSON.stringify({ template: tpl, workspace: ws }) });
  PUI.teamBusy = false;
  if (!r || r.ok === false) { toast('Could not apply team template: ' + (r?.error || 'unknown error')); puiRender(); return; }
  const n = Array.isArray(r.created) ? r.created.length : 0;
  if (typeof obClose === 'function') obClose(true);
  toast(`Applied ${r.template || tpl}: ${n} agent${n === 1 ? '' : 's'} ready.`);
  if (typeof refreshAll === 'function') await refreshAll();
  if (typeof go === 'function') go('chat');
  if (n && typeof pickAgent === 'function') setTimeout(() => pickAgent(r.created[0]), 250);
}

// ── 8. Unified Loader & Agent Dropdown Populator ─────────────────────────────
async function puiLoadAll(refresh) {
  await Promise.all([puiLoadAccounts(!!refresh), puiLoadAcpPresets(), puiLoadDirect(), puiLoadCompanionStatus()]);
  puiSyncAllProviderSelects();
  if (typeof OB !== 'undefined' && (OB.step === 'providers' || OB.step === 'agent')) puiRender();
}

function puiEnsureMeta() {
  if (PUI._booting || (PUI.accountsLoaded && PUI.directLoaded)) return;
  PUI._booting = true;
  Promise.all([puiLoadAccounts(false), puiLoadDirect()]).finally(() => { PUI._booting = false; puiSyncAllProviderSelects(); });
}

function puiPopulateAgentProviders(selectEl, cardsOverride) {
  if (!selectEl) return;
  puiEnsureMeta();
  const prev = selectEl.value, seen = new Set();
  const cards = Array.isArray(cardsOverride) ? cardsOverride : (typeof OB !== 'undefined' && Array.isArray(OB.cards) ? OB.cards : []);
  const makeOpt = (val, text) => {
    if (!val || seen.has(val)) return null;
    seen.add(val);
    const o = document.createElement('option'); o.value = val; o.textContent = text; return o;
  };
  const makeGroup = (label, items) => {
    const opts = items.map(([v, t]) => makeOpt(v, t)).filter(Boolean);
    if (!opts.length) return null;
    const g = document.createElement('optgroup'); g.label = label;
    opts.forEach((o) => g.appendChild(o)); return g;
  };
  const acpItems = cards.filter((c) => c.is_acp).map((c) => [c.id, `${c.id} (${c.label} · ACP)`]);
  const dirItems = [
    ...PUI.direct.map((d) => [`api:${d.id}`, `api:${d.id} (${d.label || d.id})`]),
    ...cards.filter((c) => String(c.id || '').startsWith('api:')).map((c) => [c.id, `${c.id} (${c.label})`]),
  ];
  const accItems = PUI.accounts.map((a) => {
    const ref = puiAccKey(a.provider, a.slug);
    return [ref, `${ref} (${a.label || a.slug}${a.signed_in ? '' : ' · sign-in needed'})`];
  });

  selectEl.textContent = '';
  [
    makeGroup('Subscriptions & Built-in', PUI_BUILTINS),
    makeGroup('Extra Accounts', accItems),
    makeGroup('Direct API & Local Models', dirItems),
    makeGroup('ACP CLI Adapters', acpItems),
  ].filter(Boolean).forEach((g) => selectEl.appendChild(g));

  if (prev && !seen.has(prev)) { const extra = makeOpt(prev, prev); if (extra) selectEl.appendChild(extra); }
  const def = puiGetDefaultProvider();
  const isNewForm = selectEl.id === 'af-prov' && (typeof AG === 'undefined' || !AG.editId);
  if (isNewForm && def && seen.has(def) && (!prev || prev === 'claude')) selectEl.value = def;
  else if (prev && seen.has(prev)) selectEl.value = prev;
}

function puiSyncAllProviderSelects(cardsOverride) {
  ['af-prov', 'in-prov'].forEach((id) => { const s = el(id); if (s) puiPopulateAgentProviders(s, cardsOverride); });
}
