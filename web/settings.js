// Settings page: commit co-author, API keys and secrets (names and masked
// hints only), external MCP servers (add, test, enable, remove) and paired
// companion nodes. Agents change the same settings by MCP (read_settings,
// save_api_key, save_mcp_server, test_mcp_server, set_commit_co_author).

const ST = { wired: false, tests: {}, hubHealth: {} };

function stFail(r) { if (r && r.ok === false) { toast(r.error || 'Request failed'); return true; } return false; }

function stKeyRow(v) {
  return `<div class="item"><div class="row sp"><strong>${esc(v.name)}</strong><div class="row"><span class="badge in">${esc(v.kind)}</span><span class="badge">${esc(v.scope)}</span><button class="xs bad" data-act="delkey" data-id="${esc(v.id)}" data-name="${esc(v.name)}">×</button></div></div><div class="mono muted">hint: ${esc(v.hint || '****')} · updated ${fmtT(v.updated_ms)}</div></div>`;
}

function stTestLine(id) {
  const t = ST.tests[id];
  if (!t) return '';
  if (t.running) return '<div class="muted">Testing…</div>';
  if (t.ok) return `<div class="ok">✓ ${esc(t.server || 'server')} answered in ${t.ms} ms · ${t.tools.length} tools: ${esc(t.tools.slice(0, 12).join(', '))}${t.tools.length > 12 ? '…' : ''}</div>`;
  return `<div class="bad">✗ ${esc(t.error || 'No answer')}</div>`;
}

function stMcpRow(m) {
  let args = [];
  try { args = JSON.parse(m.args_json || '[]'); } catch { args = []; }
  return `<div class="item" data-mcp="${esc(m.id)}"><div class="row sp"><strong>${esc(m.name)}</strong><div class="row"><span class="badge ${m.enabled ? 'ok' : 'wr'}">${m.enabled ? 'enabled' : 'disabled'}</span><button class="xs" data-act="test" data-id="${esc(m.id)}">Test</button><button class="xs" data-act="toggle" data-id="${esc(m.id)}" data-on="${m.enabled ? '0' : '1'}">${m.enabled ? 'Disable' : 'Enable'}</button><button class="xs bad" data-act="delmcp" data-id="${esc(m.id)}" data-name="${esc(m.name)}">×</button></div></div><div class="mono muted">${esc(m.command)} ${esc(args.join(' '))} · env: ${esc(m.env_keys_json)}</div><div class="st-test">${stTestLine(m.id)}</div></div>`;
}

function stCompanionRow(c) {
  return `<div class="item" data-cmp="${esc(c.id)}">
    <div class="row sp"><strong>${esc(c.name)}</strong><div class="row"><span class="badge in">${esc(c.os_name)}</span><span class="badge ok" id="cm-st-${esc(c.id)}">${esc(c.status)}</span><button class="xs bad" onclick="delCompanion(${ja(c.id)})">×</button></div></div>
    <div class="mono muted">${esc(c.host)}:${c.port} · token ${esc(c.token_hint || '****')}</div>
    <div class="row cm-actions">
      <button class="sm" onclick="companionAction(${ja(c.id)},'health')">Ping</button>
      <button class="sm" onclick="companionAction(${ja(c.id)},'list')">List files</button>
      <button class="sm" onclick="companionAction(${ja(c.id)},'screenshot')">Screenshot</button>
    </div>
    <div class="row nw"><input id="cm-cmd-${esc(c.id)}" placeholder="Remote command (e.g. uname -a)" onkeydown="if(event.key==='Enter'){event.preventDefault();runCompanion(${ja(c.id)})}"><button class="sm pri" onclick="runCompanion(${ja(c.id)})">Run</button></div>
    <div class="cm-shot" id="cm-shot-${esc(c.id)}" style="display:none"></div>
    <pre class="code" id="cm-out-${esc(c.id)}" style="display:none;max-height:160px"></pre>
  </div>`;
}

function stLoginRow(l) {
  return `<div class="item"><div class="row sp"><strong>${esc(l.name)}</strong><div class="row"><span class="badge in">${esc(l.profile || 'shared')}</span><span class="badge ok">encrypted</span><button class="xs bad" data-act="dellogin" data-id="${esc(l.login_id)}" data-name="${esc(l.name)}">×</button></div></div><div class="mono muted">${esc(l.domain)}${l.username ? ` · user: ${esc(l.username)}` : ''}${l.url ? ` · ${esc(l.url)}` : ''}</div></div>`;
}

function stProfileRow(p) {
  const ags = Array.isArray(p.agents) && p.agents.length ? p.agents.join(', ') : 'none assigned';
  return `<div class="item"><div class="row sp"><strong>${esc(p.name)}</strong><div class="row"><span class="badge in">${esc(p.kind || 'named')}</span><span class="badge ${p.exists ? 'ok' : ''}">${p.exists ? 'initialized' : 'ready'}</span></div></div><div class="mono muted">agents: ${esc(ags)}<br>${esc(p.dir || '')}</div></div>`;
}

function stHubBadge(st) {
  if (st === 'connected') return 'ok';
  if (st === 'ready') return 'in';
  if (st === 'source_only') return 'wr';
  return '';
}

function stHubHealthLine(id) {
  const h = ST.hubHealth[id];
  if (!h) return '';
  if (h.running) return '<div class="muted">Probing MCP handshake…</div>';
  if (h.ok) {
    const tools = Array.isArray(h.tools) ? h.tools : [];
    const list = tools.length ? `: ${esc(tools.slice(0, 8).join(', '))}${tools.length > 8 ? '…' : ''}` : '';
    return `<div class="ok">✓ ${h.tools_count || tools.length} tools · ${h.latency_ms} ms${list}</div>`;
  }
  return `<div class="bad">✗ ${esc(h.error || 'Health probe failed')}</div>`;
}

function stHubAppRow(a) {
  const envStr = Array.isArray(a.default_env_keys) && a.default_env_keys.length ? ` · env: ${a.default_env_keys.join(', ')}` : '';
  const loc = a.detected_binary || a.source_dir || 'not detected on PATH or workspace';
  let actions = '';
  if (a.discovery_status === 'connected') {
    actions = `<button class="xs" data-act="hub-health" data-id="${esc(a.id)}">Health</button><button class="xs bad" data-act="hub-disc" data-id="${esc(a.id)}">Disconnect</button>`;
  } else if (a.discovery_status === 'ready') {
    actions = `<button class="xs pri" data-act="hub-conn" data-id="${esc(a.id)}">Connect</button>`;
  } else {
    actions = `<button class="xs" data-act="hub-conn-custom" data-id="${esc(a.id)}" data-name="${esc(a.name)}">Set Binary…</button>`;
  }
  return `<div class="item" data-hub="${esc(a.id)}"><div class="row sp"><div class="row"><strong>${esc(a.name)}</strong><span class="badge ${stHubBadge(a.discovery_status)}">${esc(a.discovery_status)}</span></div><div class="row">${actions}</div></div><div class="muted">${esc(a.description || '')}</div><div class="mono muted">${esc(loc)}${esc(envStr)}</div><div class="st-test">${stHubHealthLine(a.id)}</div></div>`;
}

function stWire() {
  if (ST.wired) return;
  ST.wired = true;
  wireApprovals();
  el('v-vault').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const id = b.dataset.id;
    if (b.dataset.act === 'test') testMcp(id);
    else if (b.dataset.act === 'toggle') toggleMcp(id, b.dataset.on === '1');
    else if (b.dataset.act === 'delmcp') delMcp(id, b.dataset.name);
    else if (b.dataset.act === 'delkey') delVault(id, b.dataset.name);
    else if (b.dataset.act === 'dellogin') delLoginUI(id, b.dataset.name);
    else if (b.dataset.act === 'hub-conn') hubConnect(id);
    else if (b.dataset.act === 'hub-conn-custom') hubConnectCustom(id, b.dataset.name);
    else if (b.dataset.act === 'hub-disc') hubDisconnect(id);
    else if (b.dataset.act === 'hub-health') hubHealth(id);
  });
}

async function loadHub() {
  const rows = await api('/api/hub').catch(() => []);
  const box = el('hub-list');
  if (!box) return;
  const list = Array.isArray(rows) ? rows : [];
  const conn = list.filter((a) => a.discovery_status === 'connected').length;
  if (el('hub-cnt')) el('hub-cnt').textContent = `${conn}/${list.length} connected`;
  const infra = list.filter((a) => a.category === 'infra');
  const comm = list.filter((a) => a.category !== 'infra');
  const col = (title, items) => `<div class="col"><div class="sec-hdr">${esc(title)}</div>${items.map(stHubAppRow).join('')}</div>`;
  const html = list.length ? `${col('Open-Source Infra', infra)}${col('Commercial Apps', comm)}` : '<div class="muted">Ecosystem MCP Hub unavailable.</div>';
  if (typeof setHtml === 'function') setHtml(box, html); else box.innerHTML = html;
}

async function hubConnect(id, customCmd) {
  const payload = customCmd ? { id, command: customCmd } : { id };
  const r = await api('/api/hub/connect', { method: 'POST', body: JSON.stringify(payload) });
  if (r && r.ok === false) {
    toast((r.errors && r.errors[0]) || r.error || 'Connect failed');
    return;
  }
  const conn = Array.isArray(r?.connected) ? r.connected : [];
  const skip = Array.isArray(r?.skipped) ? r.skipped : [];
  if (conn.length) toast(`Connected: ${conn.join(', ')}`);
  else if (skip.length) toast(`No ready binaries to connect (${skip.length} not built yet)`);
  await loadVaultTab();
}

function hubConnectCustom(id, name) {
  const p = prompt(`Path to ${name || id} executable binary:`);
  if (!p || !p.trim()) return;
  hubConnect(id, p.trim());
}

async function hubDisconnect(id) {
  const r = await api('/api/hub/disconnect', { method: 'POST', body: JSON.stringify({ id }) });
  if (stFail(r)) return;
  delete ST.hubHealth[id];
  toast(`Disconnected ${id}`);
  await loadVaultTab();
}

async function hubHealth(id) {
  const target = id || 'all';
  if (target !== 'all') {
    ST.hubHealth[target] = { running: true };
    const box = document.querySelector(`[data-hub="${CSS.escape(target)}"] .st-test`);
    if (box) box.innerHTML = stHubHealthLine(target);
  }
  const btn = el('hub-health-btn');
  if (btn && target === 'all') btn.disabled = true;
  try {
    const rows = await api('/api/hub/health', { method: 'POST', body: JSON.stringify({ id: target }) });
    const list = Array.isArray(rows) ? rows : [];
    if (!list.length) {
      toast('No connected hub apps to probe — connect an app first');
      return;
    }
    list.forEach((h) => {
      ST.hubHealth[h.id] = h;
      const box = document.querySelector(`[data-hub="${CSS.escape(h.id)}"] .st-test`);
      if (box) box.innerHTML = stHubHealthLine(h.id);
    });
    const okN = list.filter((h) => h.ok).length;
    toast(`Hub health: ${okN}/${list.length} healthy`);
  } finally {
    if (btn && target === 'all') btn.disabled = false;
  }
}

async function loadLogins() {
  const rows = await api('/api/logins').catch(() => []);
  const box = el('lg-list');
  if (!box) return;
  const list = Array.isArray(rows) ? rows : [];
  const html = list.length ? list.map(stLoginRow).join('') : '<div class="muted">No saved logins yet. Passwords are AES-256-GCM encrypted and injected via private pipe without exposing secrets.</div>';
  if (typeof setHtml === 'function') setHtml(box, html); else box.innerHTML = html;
}

async function saveLoginUI() {
  const name = (el('lg-name')?.value || '').trim();
  const password = el('lg-pass')?.value || '';
  if (!name || !password) { toast('Login label and password required'); return; }
  const payload = {
    name,
    domain: (el('lg-dom')?.value || '').trim(),
    url: (el('lg-url')?.value || '').trim(),
    username: (el('lg-user')?.value || '').trim(),
    password,
    profile: (el('lg-prof')?.value || '').trim() || 'shared',
  };
  const r = await api('/api/logins', { method: 'POST', body: JSON.stringify(payload) });
  if (stFail(r)) return;
  ['lg-name', 'lg-dom', 'lg-url', 'lg-user', 'lg-pass'].forEach((id) => { if (el(id)) el(id).value = ''; });
  toast('Login encrypted & saved');
  loadLogins();
}

async function delLoginUI(id, name) {
  if (!confirm(`Delete saved login "${name || id}"?`)) return;
  await api(`/api/logins/${encodeURIComponent(id)}`, { method: 'DELETE' });
  toast('Saved login deleted');
  loadLogins();
}

async function loadBrowserProfiles() {
  const res = await api('/api/browser/profiles').catch(() => ({ profiles: [] }));
  const box = el('bp-list');
  if (!box) return;
  const list = Array.isArray(res?.profiles) ? res.profiles : (Array.isArray(res) ? res : []);
  const html = list.length ? list.map(stProfileRow).join('') : '<div class="muted">No isolated browser profiles created yet.</div>';
  if (typeof setHtml === 'function') setHtml(box, html); else box.innerHTML = html;
}

async function loadVaultTab() {
  if (ST._vaultP) return ST._vaultP;
  stWire();
  ST._vaultP = (async () => {
    const [st] = await Promise.all([api('/api/settings'), loadHub(), loadLogins(), loadBrowserProfiles()]);
    if (stFail(st)) return;
    const keys = (st.api_keys || []).filter((k) => k.kind !== 'login'), mcps = st.mcp_servers || [], cArr = st.companions || [];
    el('b-vlt').textContent = keys.length + mcps.length + cArr.length;
    const co = el('st-co');
    if (document.activeElement !== co) co.value = st.commit_co_author || '';
    el('st-co-state').textContent = st.commit_co_author ? `On: agents end commits with Co-authored-by: ${st.commit_co_author}` : 'Off: agents add no co-author trailer.';
    const vlHtml = keys.length ? keys.map(stKeyRow).join('') : '<div class="muted">No keys stored yet. Values are encrypted at rest and never shown again.</div>';
    const mcHtml = mcps.length ? mcps.map(stMcpRow).join('') : '<div class="muted">No external MCP servers yet. Agents get the enabled ones from their next turn.</div>';
    const cmHtml = cArr.length ? cArr.map(stCompanionRow).join('') : '<div class="muted">No companion nodes paired yet. Pair a Mac or cloud box above.</div>';
    if (typeof setHtml === 'function') { setHtml(el('vl-list'), vlHtml); setHtml(el('mc-list'), mcHtml); setHtml(el('cm-list'), cmHtml); }
    else { el('vl-list').innerHTML = vlHtml; el('mc-list').innerHTML = mcHtml; el('cm-list').innerHTML = cmHtml; }
  })().finally(() => { ST._vaultP = null; });
  return ST._vaultP;
}

async function saveCoAuthor() {
  const r = await api('/api/settings', { method: 'POST', body: JSON.stringify({ commit_co_author: el('st-co').value }) });
  if (stFail(r)) return;
  toast(r.commit_co_author ? 'Co-author saved' : 'Co-author turned off'); loadVaultTab();
}

async function saveVault() {
  const name = el('vl-name').value.trim(), value = el('vl-val').value, kind = el('vl-kind').value;
  if (!name || !value) { toast('Name and secret value required'); return; }
  const body = JSON.stringify({ name, kind, scope: el('vl-scope').value || 'global', value });
  const r = await api(kind === 'api_key' ? '/api/keys' : '/api/vault', { method: 'POST', body });
  if (stFail(r)) return;
  el('vl-name').value = ''; el('vl-val').value = ''; toast('Secret encrypted & saved'); loadVaultTab();
}

async function delVault(id, name) {
  if (!confirm(`Delete the secret ${name || id}? Agents that use it stop working until you save it again.`)) return;
  await api(`/api/vault/${encodeURIComponent(id)}`, { method: 'DELETE' }); toast('Secret deleted'); loadVaultTab();
}

async function saveMcp() {
  const name = el('mc-name').value.trim(), command = el('mc-cmd').value.trim();
  if (!name || !command) { toast('Server name and command required'); return; }
  const r = await api('/api/mcp/save', { method: 'POST', body: JSON.stringify({ name, command, args_json: el('mc-args').value || '[]', env_keys_json: el('mc-env').value || '[]', enabled: true }) });
  if (stFail(r)) return;
  el('mc-name').value = ''; el('mc-cmd').value = ''; toast('MCP server saved'); loadVaultTab();
}

async function testMcp(id) {
  ST.tests[id] = { running: true };
  const box = document.querySelector(`[data-mcp="${CSS.escape(id)}"] .st-test`);
  if (box) box.innerHTML = stTestLine(id);
  const r = await api(`/api/mcp/${encodeURIComponent(id)}/test`, { method: 'POST', body: '{}' });
  ST.tests[id] = r.ok === false && r.tools === undefined ? { ok: false, error: r.error } : r;
  if (box) box.innerHTML = stTestLine(id);
}

async function toggleMcp(id, enabled) { await api(`/api/mcp/${encodeURIComponent(id)}/toggle`, { method: 'POST', body: JSON.stringify({ enabled }) }); loadVaultTab(); }

async function delMcp(id, name) {
  if (!confirm(`Remove the MCP server ${name || id}? Agents lose its tools from their next turn.`)) return;
  await api(`/api/mcp/${encodeURIComponent(id)}`, { method: 'DELETE' }); delete ST.tests[id]; toast('MCP server removed'); loadVaultTab();
}

async function saveCompanion() {
  const name = el('cm-name').value.trim(), host = el('cm-host').value.trim(); if (!name || !host) { toast('Node name and host required'); return; }
  await api('/api/companions', { method: 'POST', body: JSON.stringify({ name, host, port: Number(el('cm-port').value || 7778), token: el('cm-tok').value, os_name: el('cm-os').value }) });
  el('cm-name').value = ''; el('cm-host').value = ''; el('cm-tok').value = ''; toast('Companion node paired'); loadVaultTab();
}
async function delCompanion(id) { await api(`/api/companions/${encodeURIComponent(id)}`, { method: 'DELETE' }); toast('Companion removed'); loadVaultTab(); }
async function stCompanionCall(id, payload) {
  const ep = `/api/companions/${encodeURIComponent(id)}/exec`;
  const r = await fetch(ep, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  if (r.status === 404) {
    const act = payload.action === 'exec' ? 'run' : payload.action;
    return api(`/api/companions/${encodeURIComponent(id)}/run`, { method: 'POST', body: JSON.stringify({ ...payload, action: act }) });
  }
  if (r.status === 401 && typeof bbAuthHandle401 === 'function') bbAuthHandle401();
  const txt = await r.text();
  try { return JSON.parse(txt); } catch { return { ok: false, error: txt }; }
}

const CM_SAFE_IMG_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=\r\n]+$/;
function stExtractImageDataUrl(res) {
  const candidates = [];
  if (res && typeof res === 'object') {
    for (const k of ['data_url', 'image_data_url', 'image', 'image_base64', 'png_base64', 'data_base64', 'output']) {
      if (typeof res[k] === 'string' && res[k].trim()) candidates.push(res[k].trim());
    }
    if (typeof res.output === 'string' && res.output.trim().startsWith('{')) {
      try {
        const inner = JSON.parse(res.output);
        for (const k of ['data_url', 'image_data_url', 'image', 'image_base64', 'png_base64', 'data_base64', 'stdout']) {
          if (typeof inner[k] === 'string' && inner[k].trim()) candidates.push(inner[k].trim());
        }
      } catch {}
    }
  }
  for (const raw of candidates) {
    const clean = raw.replace(/\s+/g, '');
    if (CM_SAFE_IMG_RE.test(clean)) return clean;
    if (clean.startsWith('iVBORw0KGgo') && /^[A-Za-z0-9+/=]+$/.test(clean)) return `data:image/png;base64,${clean}`;
  }
  return '';
}

function stRenderCompanionShot(id, dataUrl) {
  const host = el('cm-shot-' + id);
  if (!host) return;
  host.textContent = '';
  if (!dataUrl || !CM_SAFE_IMG_RE.test(dataUrl)) { host.style.display = 'none'; return; }
  const bar = document.createElement('div');
  bar.className = 'row sp';
  const lbl = document.createElement('span');
  lbl.className = 'muted';
  lbl.textContent = 'Screenshot preview';
  const closeBtn = document.createElement('button');
  closeBtn.className = 'xs';
  closeBtn.type = 'button';
  closeBtn.textContent = 'Hide';
  closeBtn.onclick = () => { host.style.display = 'none'; host.textContent = ''; };
  bar.append(lbl, closeBtn);
  const img = document.createElement('img');
  img.className = 'cm-shot-img';
  img.alt = 'Companion screenshot preview';
  img.src = dataUrl;
  host.append(bar, img);
  host.style.display = 'flex';
}

async function companionAction(id, action) {
  const out = el('cm-out-' + id);
  const st = el('cm-st-' + id);
  if (action !== 'screenshot') stRenderCompanionShot(id, '');
  if (out) { out.style.display = 'block'; out.textContent = `Running ${action}…`; }
  const t0 = Date.now();
  const payload = action === 'list' ? { action: 'list', path: '.' } : { action };
  const r = await stCompanionCall(id, payload);
  const ms = Date.now() - t0;
  if (action === 'screenshot') {
    const imgUrl = stExtractImageDataUrl(r);
    if (r && r.ok && imgUrl) {
      stRenderCompanionShot(id, imgUrl);
      if (out) out.style.display = 'none';
      toast(`Screenshot captured (${ms} ms)`);
      return;
    }
    stRenderCompanionShot(id, '');
    if (out) out.textContent = (r && r.ok ? 'No image returned: ' : '[error] ') + (r?.output || r?.error || JSON.stringify(r));
    return;
  }
  if (action === 'health') {
    if (st) {
      st.textContent = r && r.ok ? 'online' : 'unreachable';
      st.className = `badge ${r && r.ok ? 'ok' : 'red'}`;
    }
    let detail = r?.output || r?.error || '';
    try {
      const p = JSON.parse(r?.output || '{}');
      if (p && p.ok) detail = `✓ online (${ms} ms) · role=${p.role || 'companion'} · v${p.version || '?'}`;
    } catch {}
    if (out) out.textContent = (r && r.ok ? '' : '[error] ') + (detail || JSON.stringify(r));
    return;
  }
  if (action === 'list') {
    try {
      const p = JSON.parse(r?.output || '{}');
      if (p && Array.isArray(p.entries)) {
        const lines = p.entries.map((e) => `${e.kind === 'dir' ? '[dir]  ' : '[file] '}${e.name}`);
        if (out) out.textContent = `${p.path || '.'} (${p.entries.length} items)\n` + (lines.join('\n') || '(empty)');
        return;
      }
    } catch {}
  }
  if (out) out.textContent = (r && r.ok ? '' : '[error] ') + (r?.output || r?.error || JSON.stringify(r));
}

async function runCompanion(id) {
  const cmd = el('cm-cmd-' + id)?.value.trim(); if (!cmd) { toast('Enter a command to run'); return; }
  const out = el('cm-out-' + id); out.style.display = 'block'; out.textContent = 'Running on companion…';
  const r = await stCompanionCall(id, { action: 'run', cmd });
  let text = r?.output || r?.error || JSON.stringify(r);
  if (typeof r?.output === 'string' && r.output.trim().startsWith('{')) {
    try {
      const p = JSON.parse(r.output);
      if (typeof p.stdout === 'string' || typeof p.stderr === 'string') {
        text = `${p.stdout || ''}${p.stderr ? (p.stdout ? '\n' : '') + '[stderr] ' + p.stderr : ''}`.trim() || `(exit ${p.exit_code ?? 0})`;
      }
    } catch {}
  }
  out.textContent = (r && r.ok ? '' : '[error] ') + text;
}

// No policy requests until the editor is opened. Wildcard rules are read-only.
function wireApprovals() {
  const panel = el('ap-card'), controls = el('ap-controls'), status = el('ap-status');
  const mode = el('ap-mode'), away = el('ap-away'), save = el('ap-save');
  const editor = el('ap-editor'), scope = el('ap-scope'), action = el('ap-action');
  const target = el('ap-target'), review = el('ap-review'), rules = el('ap-rules');
  const modes = { ask: 'Ask except for safe local reads', auto: 'Auto for low-risk actions', never_ask: 'Never ask by default' };
  const hints = {
    site: ['Domain', 'example.com', 'Includes subdomains of the site shown here.'],
    command: ['Command prefix', 'git status', 'Includes additional arguments and ignores the executable path.'],
    tool: ['Tool name', 'web_fetch', 'Matches this tool name regardless of case.'],
  };
  let policy, rows, busy = false;

  function syncModes() {
    for (const opt of away.options) opt.disabled = opt.index > mode.selectedIndex;
    if (away.selectedIndex > mode.selectedIndex) away.value = mode.value;
    save.disabled = mode.value === policy.mode && away.value === policy.away_mode;
  }

  function resetReview() {
    review.replaceChildren();
    [el('ap-label').textContent, target.placeholder] = hints[scope.value];
  }

  async function request(path, body, method = body ? 'POST' : 'GET') {
    const r = await api('/api/approvals/' + path, { method, body: JSON.stringify(body) });
    if (!r || r.ok === false || r.valid === false) throw new Error(r?.error || 'Request failed');
    return r;
  }

  async function run(task) {
    if (busy) return;
    busy = controls.disabled = el('ap-reload').disabled = true;
    status.textContent = 'Checking approvals…';
    try {
      status.textContent = await task();
    } catch (e) {
      status.textContent = e.message || 'Check the connection and refresh.';
    } finally {
      busy = el('ap-reload').disabled = false;
      controls.disabled = !policy || !rows;
    }
  }

  function renderRules() {
    rules.innerHTML = rows.map((r, i) => {
      const buttons = r.space_id === 'default'
        ? `<button class="xs" data-edit="${i}">Edit</button><button class="xs bad" data-remove="${i}">Remove</button>`
        : '<span class="badge">All spaces</span>';
      return `<div class="item"><div class="row sp"><strong>${esc(r.action)} · ${esc(r.scope)}</strong><div class="row">${buttons}</div></div><bdi class="mono">${esc(r.target)}</bdi></div>`;
    }).join('') || '<span class="muted">No standing rules yet.</span>';
  }

  async function load() {
    policy = rows = null;
    resetReview();
    const [p, list] = await Promise.all([request('policy'), request('rules')]);
    if (p.space_id !== 'default' || !Object.hasOwn(modes, p.mode) || !Object.hasOwn(modes, p.away_mode) || !Array.isArray(list)) {
      throw new Error('Could not read the default approval policy. Refresh to retry.');
    }
    policy = p;
    rows = list;
    mode.value = p.mode;
    away.value = p.away_mode;
    syncModes();
    renderRules();
    return 'Review each change before applying it.';
  }

  async function saveModes() {
    const next = { mode: mode.value, away_mode: away.value };
    if (!confirm(`Change approval modes?\nIn chat: ${modes[next.mode]}\nWhen away: ${modes[next.away_mode]}`)) return 'Modes unchanged.';
    const saved = await request('policy', next);
    if (saved.mode !== next.mode || saved.away_mode !== next.away_mode) throw new Error('Refresh to verify the saved modes.');
    policy = saved;
    syncModes();
    resetReview();
    return 'Modes saved.';
  }

  async function preview() {
    resetReview();
    const draft = { scope: scope.value, target: target.value.trim(), action: action.value };
    const card = await request('suggest', draft);
    if (!card.valid || !card.preview_only || !card.requires_human_confirmation || card.space_id !== 'default' ||
        !card.target || card.scope !== draft.scope || card.action !== draft.action) throw new Error('Could not verify the rule. Nothing saved.');
    const prev = rows.find(r => r.space_id === 'default' && r.scope === card.scope && r.target === card.target);
    review.innerHTML = `<div class="item"><strong>${prev ? 'Replace ' + esc(prev.action) + ' with' : 'Apply'} ${esc(card.action)} · ${esc(card.scope)}</strong>
      <bdi class="mono">${esc(card.target)}</bdi><span>${hints[card.scope][2]}</span>
      <span class="muted">Example in chat · ${esc(card.current_decision)} → ${esc(card.projected_decision)}</span>
      <div class="row"><button class="sm pri" type="button">Save rule</button><button class="sm" type="button">Cancel</button></div></div>`;
    const [apply, cancel] = review.querySelectorAll('button');
    cancel.onclick = resetReview;
    apply.onclick = () => run(async () => {
      resetReview();
      const saved = await request('rules', draft);
      if (!saved.id || saved.target !== card.target || saved.action !== draft.action) throw new Error('Refresh to verify the saved rule.');
      rows = [saved, ...rows.filter(r => r.id !== saved.id)];
      renderRules();
      editor.reset();
      resetReview();
      return 'Rule saved.';
    });
    return 'Review the exact target below. Nothing saved yet.';
  }

  rules.onclick = e => {
    const button = e.target.closest('button');
    if (!button || busy) return;
    const { edit, remove } = button.dataset;
    const r = rows[edit ?? remove];
    if (r?.space_id !== 'default') return;
    resetReview();
    if (edit !== undefined) {
      scope.value = r.scope;
      action.value = r.action;
      target.value = r.scope === 'command' ? r.target.replace(/^shell:/, '') : r.target;
      resetReview();
      target.focus();
      status.textContent = 'Changing the target adds a separate rule.';
    } else if (confirm(`Remove this rule?\n${r.action} · ${r.scope} · ${r.target}\nOther rules and mode defaults will apply.`)) {
      run(async () => {
        const res = await request('rules/' + encodeURIComponent(r.id), undefined, 'DELETE');
        if (!res.deleted) throw new Error('Rule no longer available. Refresh to check.');
        rows = rows.filter(item => item.id !== r.id);
        renderRules();
        return 'Rule removed.';
      });
    }
  };
  for (const select of [mode, away]) {
    for (const [value, label] of Object.entries(modes)) select.add(new Option(label, value));
    select.onchange = syncModes;
  }
  editor.oninput = resetReview;
  editor.onsubmit = e => { e.preventDefault(); run(preview); };
  el('ap-modes').onsubmit = e => { e.preventDefault(); run(saveModes); };
  el('ap-reload').onclick = () => run(load);
  panel.ontoggle = () => { if (panel.open) run(load); };
}
