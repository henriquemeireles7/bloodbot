// OpenBot cutover UI: sidebar thread tree (with agent-message side threads),
// bulk thread archive, channel lead agent, remote MCP OAuth sign-in, and
// "Move to another server" (fleet bundle export/import + sign-in checklist).
// Wraps existing globals so the base views stay untouched.
const CU = { deliveries: [], delivAt: 0, select: false, picked: new Set(), oauthPoll: null };
const _cuEl = (id) => document.getElementById(id);
const _cuFail = (r, fallback) => { if (!r || r.ok === false || r.error) { toast(r?.error || fallback); return true; } return false; };
function _cuWrap(name, after) {
  const orig = window[name];
  if (typeof orig !== 'function' || orig._cu) return;
  const wrapped = async function (...args) { const res = await orig.apply(this, args); try { await after(...args); } catch (err) { toast('Could not update this view'); } return res; };
  wrapped._cu = true; window[name] = wrapped;
}

// 1. Sidebar thread tree: the open agent's chats under its row; chats that a
// teammate started with send_message show "↪ from <agent>".
async function cuLoadDeliveries() {
  if (Date.now() - CU.delivAt < 15000) return;
  CU.delivAt = Date.now();
  const r = await api('/api/messages/deliveries?limit=200').catch(() => []);
  CU.deliveries = Array.isArray(r) ? r : [];
}
function cuThreadSender(tid) {
  const d = CU.deliveries.find((x) => x.thread_id === tid && x.from_agent);
  if (!d) return '';
  const a = (S.agents || []).find((x) => x.id === d.from_agent);
  return a ? a.name : d.from_agent;
}
function cuRenderTree() {
  const box = _cuEl('c-agents'); if (!box) return;
  box.querySelectorAll('.cu-tree').forEach((n) => n.remove());
  if (!S.curAgent) return;
  const row = box.querySelector(`[data-ag="${CSS.escape(S.curAgent)}"]`); if (!row) return;
  const ths = (S.threads || []).filter((t) => !t.archived).slice(0, 8);
  if (!ths.length) return;
  const tree = document.createElement('div'); tree.className = 'cu-tree';
  tree.innerHTML = ths.map((t) => {
    const from = cuThreadSender(t.id);
    return `<button type="button" class="cu-th${t.id === S.curThread ? ' on' : ''}" data-th="${esc(t.id)}" title="${esc(t.title)}"><span class="cu-th-t">${esc(t.title || 'New chat')}</span>${from ? `<span class="cu-from">↪ ${esc(from)}</span>` : ''}</button>`;
  }).join('');
  tree.addEventListener('click', (e) => { const b = e.target.closest('[data-th]'); if (!b) return; e.stopPropagation(); openThread(b.dataset.th); });
  (row.closest('.pin-grid') || row).after(tree);
}

// 2. Bulk archive in the chats popover (POST /api/threads/archive).
function cuEnsureArchiveBar() {
  const list = _cuEl('c-list'); if (!list || _cuEl('cu-arch-bar')) return;
  const bar = document.createElement('div'); bar.id = 'cu-arch-bar'; bar.className = 'row sp cu-arch-bar';
  bar.innerHTML = '<button type="button" class="xs" id="cu-sel-btn">Select</button><button type="button" class="xs bad" id="cu-arch-go" style="display:none">Archive selected</button>';
  list.before(bar);
  _cuEl('cu-sel-btn').onclick = () => { CU.select = !CU.select; CU.picked.clear(); cuDecorateList(); };
  _cuEl('cu-arch-go').onclick = cuArchivePicked;
}
function cuDecorateList() {
  const list = _cuEl('c-list'); if (!list) return;
  if (CU.agent !== S.curAgent || !list.querySelector('[data-thread-id]')) {
    CU.agent = S.curAgent; CU.picked.clear(); CU.select = false;
  }
  _cuEl('cu-sel-btn').textContent = CU.select ? 'Cancel' : 'Select';
  _cuEl('cu-arch-go').style.display = CU.select && CU.picked.size ? '' : 'none';
  _cuEl('cu-arch-go').textContent = `Archive selected (${CU.picked.size})`;
  const items = [...list.querySelectorAll(':scope > .item')];
  const byId = new Map((S.threads || []).map(t => [t.id, t]));
  items.forEach((it) => {
    it.querySelector('.cu-pick')?.remove();
    const t = byId.get(it.dataset.threadId); if (!CU.select || !t || t.archived) return;
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.className = 'cu-pick'; cb.checked = CU.picked.has(t.id);
    cb.onclick = (e) => { e.stopPropagation(); cb.checked ? CU.picked.add(t.id) : CU.picked.delete(t.id); cuDecorateList(); };
    it.prepend(cb);
  });
}
async function cuArchivePicked() {
  if (CU.agent !== S.curAgent) return;
  const threadIds = [..._cuEl('c-list').querySelectorAll('[data-thread-id]')].map(it => it.dataset.threadId).filter(id => CU.picked.has(id)); if (!threadIds.length) return;
  const r = await api('/api/threads/archive', { method: 'POST', body: JSON.stringify({ threadIds }) });
  if (_cuFail(r, 'Could not archive chats')) return;
  toast(`Archived ${r.archived} chat${r.archived === 1 ? '' : 's'}`);
  CU.select = false; CU.picked.clear(); loadThreads(false);
}

// 3. Channel lead agent: answers when nobody is @mentioned (Founder To-Do style).
async function cuAddLeadPicker() {
  const panel = _cuEl('cx-ch-settings'), cid = S.curChannel;
  if (!panel || !panel.classList.contains('open') || !cid || _cuEl('cu-lead')) return;
  const host = panel.querySelector('.col'); if (!host) return;
  const cur = await api(`/api/channels/${encodeURIComponent(cid)}/lead`).catch(() => ({}));
  if (_cuEl('cu-lead') || S.curChannel !== cid) return;
  const opts = (S.agents || []).map((a) => `<option value="${esc(a.id)}"${a.id === cur.lead_agent_id ? ' selected' : ''}>${esc(a.name)}</option>`).join('');
  const lbl = document.createElement('label'); lbl.className = 'cx-fld';
  lbl.innerHTML = `<span>Lead agent (answers un-mentioned posts)</span><select id="cu-lead"><option value="">None</option>${opts}</select>`;
  host.insertBefore(lbl, host.lastElementChild);
  _cuEl('cu-lead').onchange = async (e) => {
    const r = await api(`/api/channels/${encodeURIComponent(cid)}/lead`, { method: 'PATCH', body: JSON.stringify({ lead_agent_id: e.target.value }) });
    if (!_cuFail(r, 'Could not set lead agent')) toast(e.target.value ? 'Lead agent set' : 'Lead agent cleared');
  };
}

// 4. Remote HTTP MCP sign-in (OAuth 2.0 + PKCE) on the Settings MCP rows.
async function cuDecorateMcpRows() {
  const rows = [...document.querySelectorAll('[data-mcp]')].filter((r) => /^https?:\/\//.test((r.querySelector('.mono')?.textContent || '').trim()));
  if (!rows.length) return;
  const st = await api('/api/mcp/oauth/statuses').catch(() => ({}));
  const map = st && st.statuses ? st.statuses : {};
  for (const row of rows) {
    const name = row.querySelector('strong')?.textContent || ''; if (!name) continue;
    row.querySelector('.cu-oauth')?.remove();
    row.querySelector('[data-act="test"]')?.remove();
    const on = !!map[name]?.connected;
    const box = document.createElement('span'); box.className = 'row cu-oauth';
    box.innerHTML = `<span class="badge ${on ? 'ok' : 'wr'}">${on ? 'signed in' : 'sign-in needed'}</span><button class="xs${on ? '' : ' pri'}" type="button">${on ? 'Disconnect' : 'Sign in'}</button>`;
    box.querySelector('button').onclick = () => (on ? cuOauthDisconnect(name) : cuOauthStart(name));
    row.querySelector('.row.sp .row')?.prepend(box);
  }
}
async function cuOauthStart(name, client_id = '') {
  const r = await api(`/api/mcp/${encodeURIComponent(name)}/oauth/start`, { method: 'POST', body: JSON.stringify({ client_id }) });
  if (!client_id && String(r?.error || '').includes('client_id required')) {
    const id = prompt('Enter the public OAuth client ID for ' + name + '. Leave out the client secret.');
    if (id?.trim()) return cuOauthStart(name, id.trim());
    return;
  }
  if (_cuFail(r, 'Could not start sign-in') || !r.authorize_url) return;
  window.open(r.authorize_url, '_blank', 'noopener');
  toast(`Finish signing in to ${name} in the new tab`);
  clearInterval(CU.oauthPoll); let left = 60;
  CU.oauthPoll = setInterval(async () => {
    const s = await api(`/api/mcp/${encodeURIComponent(name)}/oauth/status`).catch(() => ({}));
    if (s?.connected || --left <= 0) { clearInterval(CU.oauthPoll); if (s?.connected) { toast(`${name} connected`); loadVaultTab(); } }
  }, 2000);
}
async function cuOauthDisconnect(name) {
  const r = await api(`/api/mcp/${encodeURIComponent(name)}/oauth/disconnect`, { method: 'POST', body: '{}' });
  if (!_cuFail(r, 'Could not disconnect')) { toast(`${name} disconnected`); loadVaultTab(); }
}

// 5. Move to another server: bundle export/import + post-move sign-in checklist.
function cuEnsureMoveCard() {
  const hub = _cuEl('hub-card'); if (!hub || _cuEl('cu-move-card')) return;
  const day = new Date().toISOString().slice(0, 10);
  const card = document.createElement('div'); card.className = 'card'; card.id = 'cu-move-card';
  card.innerHTML = `<h3><span>Move to another server</span><span class="badge in">private bundle</span></h3>
<div class="muted">This private file includes filtered chats, memories, tables, agents, channels, routines and integration settings. Restore into an empty folder and sign in again.</div>
<div class="row nw"><input id="cu-exp-path" value="/tmp/bloodbot-fleet-${day}.json"><button class="sm pri" type="button" id="cu-exp-go">Export</button></div>
<div class="row nw"><input id="cu-imp-path" placeholder="/tmp/bloodbot-fleet-….json"><input id="cu-imp-root" placeholder="New OpenBot folder" style="max-width:220px"><button class="sm" type="button" id="cu-imp-dry">Preview</button><button class="sm bad" type="button" id="cu-imp-go">Import</button></div>
<div id="cu-move-out" class="col"></div>
<h3 style="margin-top:10px"><span>Sign-in checklist</span><button class="xs" type="button" id="cu-cl-go">↻</button></h3><div id="cu-cl" class="col"></div>`;
  hub.after(card);
  _cuEl('cu-exp-go').onclick = () => cuFleet('/api/fleet/export', { out_path: _cuEl('cu-exp-path').value.trim() });
  _cuEl('cu-imp-dry').onclick = () => cuFleet('/api/fleet/import', cuImportBody(true));
  _cuEl('cu-imp-go').onclick = () => { if (confirm('Import this bundle into this server? This can replace agents and settings with matching IDs. Routines will be paused.')) cuFleet('/api/fleet/import', cuImportBody(false)); };
  _cuEl('cu-cl-go').onclick = cuLoadChecklist;
}
function cuImportBody(dry) { return { bundle_path: _cuEl('cu-imp-path').value.trim(), target_root: _cuEl('cu-imp-root').value.trim(), dry_run: dry }; }
async function cuFleet(path, body) {
  const out = _cuEl('cu-move-out'); out.innerHTML = '<div class="muted">Working…</div>';
  if (path.endsWith('/import') && !body.target_root) { out.textContent = 'Enter a new OpenBot folder first.'; return; }
  const r = await api(path, { method: 'POST', body: JSON.stringify(body) }).catch(() => null);
  if (!r || r.ok === false || r.error) { out.innerHTML = `<div class="badge bad">${esc(r?.error || 'Failed')}</div>`; return; }
  const mode = r.dry_run ? 'Preview only, nothing written' : 'Done';
  const counts = ['agents', 'sections', 'channels', 'routines', 'mcp_servers', 'tables', 'files'].map((k) => `${k.replace('_', ' ')}: <strong>${fmtN(r[k])}</strong>`).join(' · ');
  out.innerHTML = `<div><span class="badge ${r.dry_run ? 'wr' : 'ok'}">${mode}</span> <span class="mono muted">${esc(r.bundle_path)}</span></div><div>${counts}</div>${r.skipped_sensitive ? `<div class="muted">Left out ${fmtN(r.skipped_sensitive)} sensitive item(s).</div>` : ''}${(r.notes || []).slice(0, 12).map((n) => `<div class="muted mono cu-note">${esc(n)}</div>`).join('')}`;
  if (!r.dry_run) cuLoadChecklist();
}
async function cuLoadChecklist() {
  const box = _cuEl('cu-cl'); if (!box) return;
  const r = await api('/api/fleet/checklist').catch(() => null);
  if (!r || r.ok === false) { box.innerHTML = '<div class="muted">Checklist unavailable.</div>'; return; }
  const items = [...(r.providers || []), ...(r.mcp_servers || []), ...(r.companions || [])];
  const head = `<div class="muted">${fmtN(r.ready_count)} ready · ${fmtN(r.action_needed_count)} need you</div>`;
  box.innerHTML = head + (items.length ? items.map((i) => `<div class="row sp cu-cl-row"><span><strong>${esc(i.name)}</strong> <span class="muted">${esc(i.kind)}</span></span><span class="row"><span class="badge ${i.status === 'ready' ? 'ok' : 'wr'}">${esc(String(i.status || '').replace(/_/g, ' '))}</span>${i.action ? `<span class="muted">${esc(i.action)}</span>` : ''}</span></div>`).join('') : '<div class="muted">Nothing to sign in to.</div>');
}

function cuBoot() {
  cuEnsureArchiveBar();
  _cuWrap('renderAgentList', () => cuRenderTree());
  _cuWrap('loadThreads', async () => { cuEnsureArchiveBar(); cuDecorateList(); await cuLoadDeliveries(); cuRenderTree(); });
  _cuWrap('searchMsgs', cuDecorateList);
  _cuWrap('openThread', () => cuRenderTree());
  _cuWrap('cxOpenChannelSettings', () => cuAddLeadPicker());
  _cuWrap('loadVaultTab', async () => { cuEnsureMoveCard(); await cuDecorateMcpRows(); cuLoadChecklist(); });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', cuBoot); else cuBoot();
