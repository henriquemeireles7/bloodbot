// Settings page: commit co-author, API keys and secrets (names and masked
// hints only), external MCP servers (add, test, enable, remove) and paired
// companion nodes. Agents change the same settings by MCP (read_settings,
// save_api_key, save_mcp_server, test_mcp_server, set_commit_co_author).

const ST = { wired: false, tests: {} };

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
  return `<div class="item"><div class="row sp"><strong>${esc(c.name)}</strong><div class="row"><span class="badge in">${esc(c.os_name)}</span><span class="badge ok">${esc(c.status)}</span><button class="xs bad" onclick="delCompanion(${ja(c.id)})">×</button></div></div><div class="mono muted">${esc(c.host)}:${c.port} · token ${esc(c.token_hint || '****')}</div><div class="row nw"><input id="cm-cmd-${esc(c.id)}" placeholder="Remote command (e.g. uname -a)"><button class="sm pri" onclick="runCompanion(${ja(c.id)})">Run</button></div><pre class="code" id="cm-out-${esc(c.id)}" style="display:none;max-height:140px"></pre></div>`;
}

function stWire() {
  if (ST.wired) return;
  ST.wired = true;
  el('v-vault').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const id = b.dataset.id;
    if (b.dataset.act === 'test') testMcp(id);
    else if (b.dataset.act === 'toggle') toggleMcp(id, b.dataset.on === '1');
    else if (b.dataset.act === 'delmcp') delMcp(id, b.dataset.name);
    else if (b.dataset.act === 'delkey') delVault(id, b.dataset.name);
  });
}

async function loadVaultTab() {
  stWire();
  const st = await api('/api/settings');
  if (stFail(st)) return;
  const keys = st.api_keys || [], mcps = st.mcp_servers || [], cArr = st.companions || [];
  el('b-vlt').textContent = keys.length + mcps.length + cArr.length;
  const co = el('st-co');
  if (document.activeElement !== co) co.value = st.commit_co_author || '';
  el('st-co-state').textContent = st.commit_co_author ? `On: agents end commits with Co-authored-by: ${st.commit_co_author}` : 'Off: agents add no co-author trailer.';
  el('vl-list').innerHTML = keys.length ? keys.map(stKeyRow).join('') : '<div class="muted">No keys stored yet. Values are encrypted at rest and never shown again.</div>';
  el('mc-list').innerHTML = mcps.length ? mcps.map(stMcpRow).join('') : '<div class="muted">No external MCP servers yet. Agents get the enabled ones from their next turn.</div>';
  el('cm-list').innerHTML = cArr.length ? cArr.map(stCompanionRow).join('') : '<div class="muted">No companion nodes paired yet. Pair a Mac or cloud box above.</div>';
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
async function runCompanion(id) {
  const cmd = el('cm-cmd-' + id)?.value.trim(); if (!cmd) { toast('Enter a command to run'); return; }
  const out = el('cm-out-' + id); out.style.display = 'block'; out.textContent = 'Running on companion…';
  const r = await api(`/api/companions/${encodeURIComponent(id)}/run`, { method: 'POST', body: JSON.stringify({ action: 'exec', cmd }) });
  out.textContent = (r.ok ? '' : '[error] ') + (r.output || JSON.stringify(r));
}
