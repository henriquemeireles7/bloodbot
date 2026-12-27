// BloodBot Mission Control & Streaming Chat Frontend (Zero-CDN Pure JS)
const S = {
  tab: 'chat', agents: [], threads: [], curThread: '', curAgent: '', boardStatus: '',
  selTable: '', skills: [], lastTrace: '', traces: [], approvals: [], runs: [],
  channels: [], curChannel: '', activeRunId: '', activeRunSeq: 0, activeRunTimer: null,
  activeSegs: [], activePolling: false, activeSteers: [], pendingAtts: [], uploading: 0,
};
const el = (id) => document.getElementById(id);
const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }, ESC_RE = /[&<>"']/;
const esc = (s) => { const t = String(s ?? ''); return ESC_RE.test(t) ? t.replace(/[&<>"']/g, (c) => ESC_MAP[c]) : t; };
// Safe JS string argument inside an inline handler attribute: JSON-quote, then
// HTML-escape. The browser decodes the entities back to a valid JS string literal,
// so quotes in titles/ids can never break out into code.
const ja = (v) => esc(JSON.stringify(String(v ?? '')));
const fmtT = (ms) => (ms ? new Date(ms).toLocaleTimeString() : '—');
const fmtN = (n) => Number(n || 0).toLocaleString();
function toast(m) { const t = el('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 3200); }
let bootVersion = '', bootUi = ''; // server version this page loaded with (see checkVersion)
async function api(p, opt) {
  const r = await fetch(p, opt ? { headers: { 'Content-Type': 'application/json' }, ...opt } : undefined);
  const txt = await r.text();
  try { return JSON.parse(txt); } catch { return { ok: false, error: txt }; }
}
function showModal(html) { el('modal').innerHTML = html; el('modalbg').classList.add('on'); }
function closeModal() { el('modalbg').classList.remove('on'); }
function toggleSide(force) {
  const open = typeof force === 'boolean' ? force : !el('side').classList.contains('open');
  el('side').classList.toggle('open', open); el('backdrop').classList.toggle('on', open);
}

// Rich Markdown + Copyable Code Blocks + Tables + Inline SVG Charts
function copyCode(btn) {
  const code = btn.closest('.codeblk')?.querySelector('code')?.textContent || '';
  navigator.clipboard?.writeText(code).then(() => toast('Copied code')).catch(() => toast('Copy unavailable'));
}
// Each pass runs only when its marker is present: most lines are plain prose.
function inlineMd(s) {
  let h = esc(s);
  if (h.includes('`')) h = h.replace(/`([^`]+)`/g, '<code>$1</code>');
  if (h.includes('*')) h = h.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
  if (h.includes('~~')) h = h.replace(/~~([^~]+)~~/g, '<del>$1</del>');
  if (h.includes('](')) h = h.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>').replace(/\[([^\]]+)\]\(&lt;([^&]+)&gt;\)/g, '<code title="$2">$1</code>');
  if (h.includes('http')) h = h.replace(/(^|\s)(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
  return h;
}
// One html string per top-level block, so the live view can swap only changed blocks.
function renderMarkdownParts(src) {
  const text = String(src ?? ''), parts = []; if (!text) return parts;
  const blocks = [];
  const put = (html) => { const idx = blocks.length; blocks.push(html); return `\u0000BLK${idx}\u0000`; };
  const stripped = text.replace(/\r\n/g, '\n').replace(/```([a-zA-Z0-9_+-]*)[^\S\n]*\n([\s\S]*?)```/g, (_, lang, code) =>
    put((typeof renderRichBlock === 'function' && renderRichBlock(lang, code)) ||
      `<div class="codeblk"><div class="codehdr"><span>${esc(lang || 'code')}</span><button class="xs" onclick="copyCode(this)">Copy</button></div><pre><code>${esc(code.replace(/\n$/, ''))}</code></pre></div>`)
  );
  const lines = stripped.split('\n');
  let list = '', inUl = false, inOl = false, i = 0;
  const close = () => { if (inUl || inOl) { parts.push(list + (inUl ? '</ul>' : '</ol>')); list = ''; inUl = false; inOl = false; } };
  while (i < lines.length) {
    const ln = lines[i], blk = ln.match(/^\u0000BLK(\d+)\u0000$/);
    if (blk) { close(); parts.push(blocks[Number(blk[1])]); i++; continue; }
    if (ln.trim().startsWith('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|/.test(lines[i + 1])) {
      close();
      const splitR = (r) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const hdr = splitR(ln), rows = []; i += 2;
      while (i < lines.length && lines[i].trim().startsWith('|')) { rows.push(splitR(lines[i])); i++; }
      parts.push(`<div class="tblwrap"><table><thead><tr>${hdr.map((h) => `<th>${inlineMd(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${inlineMd(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    const hm = ln.match(/^(#{1,4})\s+(.+)$/);
    if (hm) { close(); parts.push(`<h${hm[1].length}>${inlineMd(hm[2])}</h${hm[1].length}>`); i++; continue; }
    if (/^\s*>\s?/.test(ln)) { close(); parts.push(`<blockquote>${inlineMd(ln.replace(/^\s*>\s?/, ''))}</blockquote>`); i++; continue; }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(ln)) { close(); parts.push('<hr>'); i++; continue; }
    const task = ln.match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/);
    if (task) { if (!inUl) { close(); list = '<ul class="tasks">'; inUl = true; } list += `<li><input type="checkbox" disabled${task[1] === ' ' ? '' : ' checked'}> ${inlineMd(task[2])}</li>`; i++; continue; }
    if (/^\s*[-*]\s+/.test(ln)) { if (!inUl) { close(); list = '<ul>'; inUl = true; } list += `<li>${inlineMd(ln.replace(/^\s*[-*]\s+/, ''))}</li>`; i++; continue; }
    if (/^\s*\d+\.\s+/.test(ln)) { if (!inOl) { close(); list = '<ol>'; inOl = true; } list += `<li>${inlineMd(ln.replace(/^\s*\d+\.\s+/, ''))}</li>`; i++; continue; }
    if (!ln.trim()) { close(); i++; continue; }
    close(); parts.push(`<p>${inlineMd(ln).replace(/\u0000BLK(\d+)\u0000/g, (_, idx) => blocks[Number(idx)])}</p>`); i++;
  }
  close(); return parts;
}
function renderMarkdown(src) {
  const parts = renderMarkdownParts(src);
  return parts.length ? `<div class="md">${parts.join('')}</div>` : '';
}

// 11-Tab Navigation
const TITLES = {
  mission: 'Mission Control', chat: 'Chat & Threads', channels: 'Group Channels',
  agents: 'Agents Fleet', board: 'Unified Work Board', usage: 'Subscription Usage',
  traces: 'Execution Traces', library: 'File Library', tables: 'Shared SQLite Tables', skills: 'Discovered Skills',
  routines: 'Routines & Browser', vault: 'Vault, MCP & Companions',
};
function go(tab) {
  S.tab = tab; el('title').textContent = TITLES[tab] || tab; toggleSide(false);
  document.querySelectorAll('.nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('on', v.id === 'v-' + tab));
  const loaders = { mission: loadMission, chat: loadChatTab, channels: loadChannelsTab, agents: loadAgents, board: loadBoard, usage: loadUsage, traces: loadTraces, library: loadLibrary, tables: loadTables, skills: loadSkills, routines: loadRoutinesTab, vault: loadVaultTab };
  if (loaders[tab]) loaders[tab]();
}
document.querySelectorAll('.nav button').forEach((b) => { b.onclick = () => go(b.dataset.tab); });

// 1. MISSION CONTROL
// Cards by id, so an answer knows its chat and question.
const CARDS = {};
function renderApprovalCard(a, compact) {
  let opts = [];
  try { const p = JSON.parse(a.options_json || '[]'); if (Array.isArray(p)) opts = p; } catch {}
  CARDS[a.id] = a;
  const kind = a.kind || 'action', isTake = kind === 'takeover', isQ = kind === 'question', isC = kind === 'confirm' && opts.length === 2;
  const typed = `<div class="row ask-row"><input class="ask-in" placeholder="Type an answer…" onkeydown="if(event.key==='Enter'){event.preventDefault();askTyped(${ja(a.id)},this)}"><button class="sm pri" onclick="askTyped(${ja(a.id)},this.previousElementSibling)">Send</button></div>`;
  const actions = isC
    ? `<div class="row"><button class="sm pri" onclick="decideApr(${ja(a.id)},'approved',${ja(opts[0])})">${esc(opts[0])}</button><button class="sm bad" onclick="decideApr(${ja(a.id)},'denied',${ja(opts[1])})">${esc(opts[1])}</button></div>`
    : isQ || opts.length
    ? `<div class="row">${opts.map((o) => `<button class="sm pri" onclick="decideApr(${ja(a.id)},'approved',${ja(o)})">${esc(o)}</button>`).join('')}<button class="sm bad" onclick="decideApr(${ja(a.id)},'denied','Declined')">Dismiss</button></div>`
    : isTake
      ? `<div class="row"><button class="sm ok" onclick="decideApr(${ja(a.id)},'approved','Takeover completed')">Done — Resume Agent</button><button class="sm bad" onclick="decideApr(${ja(a.id)},'denied','Skipped takeover')">Skip</button></div>`
      : `<div class="row"><button class="sm ok" onclick="decideApr(${ja(a.id)},'approved','Approved')">Approve</button><button class="sm bad" onclick="decideApr(${ja(a.id)},'denied','Denied')">Deny</button></div>`;
  return `<div class="${compact ? 'inline-card ' + (isTake ? 'takeover' : '') : 'item'}" data-apr="${esc(a.id)}"><div class="row sp"><strong>${esc(a.title)}</strong><div class="row"><span class="badge in">${esc(kind)}</span><span class="badge ${a.risk === 'high' ? 'red' : 'wr'}">${esc(a.risk)}</span></div></div><div class="muted">${esc(a.detail || 'Awaiting your input')}</div><div class="row sp"><span class="mono muted">${esc(a.agent_id)} · ${fmtT(a.created_ms)}</span>${actions}</div>${isQ ? typed : ''}</div>`;
}

// Rewrite a box only when its html changed: pulses come every few seconds and
// a rebuild would wipe an answer being typed into a card.
function setHtml(node, html) { if (node && node._h !== html) { node.innerHTML = html; node._h = html; } }
function renderPulse(p) {
  window.bbNotify?.onPulse(p);
  S.approvals = p.pending_approval_items || [];
  el('b-apr').textContent = p.pending_approvals || 0;
  el('b-ag').textContent = p.agents_total || 0;
  el('b-brd').textContent = (p.open_tasks || 0) + (p.in_progress_tasks || 0);
  el('b-usg').textContent = p.total_turns || 0;
  const activeRunCount = (S.runs || []).filter((r) => r.status === 'running' || r.status === 'queued').length;
  setHtml(el('kpis'), [
    ['Agents', `${p.agents_active || 0} / ${p.agents_total || 0}`, 'active / fleet'],
    ['Active Runs', activeRunCount, 'streaming / queued'],
    ['Board Tasks', `${p.open_tasks || 0} / ${p.in_progress_tasks || 0}`, `${p.done_tasks || 0} done`],
    ['Needs You', p.pending_approvals || 0, 'approvals / questions'],
    ['Tokens', fmtN(p.total_tokens), `${fmtN(p.total_turns)} turns`],
  ].map(([l, v, s]) => `<div class="card kpi"><div class="muted">${l}</div><div class="val">${esc(v)}</div><div class="sub">${esc(s)}</div></div>`).join(''));
  setHtml(el('m-aprs'), S.approvals.length ? S.approvals.map((a) => renderApprovalCard(a, false)).join('') : '<div class="muted">All clear — no approvals, questions, or takeovers waiting.</div>');
  const tasks = p.active_tasks || [];
  setHtml(el('m-tasks'), tasks.length ? tasks.map((t) => `<div class="item"><div class="row sp"><strong>${esc(t.title)}</strong><span class="badge ${t.status === 'in_progress' ? 'in' : 'wr'}">${esc(t.status)}</span></div><div class="row sp muted mono"><span>${esc(t.id)} · owner: ${esc(t.owner || 'unclaimed')}</span><span>${esc(t.tags_csv)}</span></div></div>`).join('') : '<div class="muted">No active board tasks yet.</div>');
}

async function loadRuns() {
  const runs = await api('/api/runs?limit=25');
  S.runs = Array.isArray(runs) ? runs : [];
  const box = el('m-runs'); if (!box) return;
  box.innerHTML = S.runs.length ? S.runs.map((r) => {
    const live = r.status === 'running' || r.status === 'queued';
    return `<div class="item"><div class="row sp"><div class="row">${live ? '<span class="stream-dot"></span>' : ''}<strong>${esc(r.agent_id)}</strong><span class="badge ${live ? 'in' : r.status === 'done' ? 'ok' : 'red'}">${esc(r.status)}</span><span class="badge">${esc(r.role || 'agent')}</span>${r.parent_run_id ? `<span class="mono muted">parent:${esc(r.parent_run_id)}</span>` : ''}</div><div class="row">${live ? `<button class="xs bad" onclick="stopRunById(${ja(r.id)})">■ Stop</button>` : ''}${r.thread_id ? `<button class="xs" onclick="jumpThread(${ja(r.thread_id)},${ja(r.agent_id)})">Open Chat</button>` : ''}</div></div><div class="muted">${esc((r.prompt || '').slice(0, 160))}</div><div class="mono muted">${esc(r.id)} · pid:${r.pid || 0} · ${fmtT(r.started_ms)}${r.reply_preview ? ' · ' + esc(r.reply_preview.slice(0, 90)) : ''}</div></div>`;
  }).join('') : '<div class="muted">No runs recorded yet. Start a chat or spawn a subagent.</div>';
}

async function stopRunById(id) {
  const r = await api('/api/chat/stop', { method: 'POST', body: JSON.stringify({ run_id: id }) });
  toast(r.ok ? 'Run stopped' : 'Run already finished');
  if (S.activeRunId === id) finishActiveStream();
  loadRuns();
}
function openSubagentModal() {
  const opts = S.agents.map((a) => `<option value="${esc(a.id)}">${esc(a.name)} (${esc(a.provider)})</option>`).join('');
  showModal(`<h3>Spawn Parallel Subagent</h3><select id="sa-ag">${opts || '<option value="">Create an agent first</option>'}</select><input id="sa-role" placeholder="Role (researcher, reviewer, builder)" value="subagent"><input id="sa-parent" placeholder="Parent run ID (optional)"><textarea id="sa-prompt" placeholder="Subagent prompt / task…"></textarea><div class="row sp"><button onclick="closeModal()">Cancel</button><button class="pri" onclick="submitSubagent()">Spawn Subagent</button></div>`);
}
async function submitSubagent() {
  const r = await api('/api/subagents', { method: 'POST', body: JSON.stringify({ agent_id: el('sa-ag').value, role: el('sa-role').value || 'subagent', parent_run_id: el('sa-parent').value, prompt: el('sa-prompt').value }) });
  if (r.ok === false) { toast(r.error || 'Failed to spawn subagent'); return; }
  closeModal(); toast('Subagent started: ' + r.id); loadRuns();
}
function openTemplateModal() {
  showModal(`<h3>Apply Team Template</h3><div class="muted">Provision a multi-agent team into your local SQLite store.</div><select id="tm-name"><option value="solo-founder">solo-founder (CEO + Builder + Growth)</option><option value="app-studio">app-studio (Product + Frontend + Backend + QA)</option><option value="repo-maintainer">repo-maintainer (Triage + Security + Docs)</option></select><input id="tm-ws" placeholder="Workspace path" value="."><div class="row sp"><button onclick="closeModal()">Cancel</button><button class="pri" onclick="applyTemplate()">Apply Template</button></div>`);
}
async function applyTemplate() {
  const r = await api('/api/templates/apply', { method: 'POST', body: JSON.stringify({ template: el('tm-name').value, workspace: el('tm-ws').value || '.' }) });
  closeModal(); toast(r.ok ? `Applied ${r.template}: ${(r.created || []).length} created` : (r.error || 'Template error')); refreshAll();
}
async function loadMission() {
  const [p, doc, ags] = await Promise.all([api('/api/pulse'), api('/api/doctor'), api('/api/agents')]);
  S.agents = Array.isArray(ags) ? ags : [];
  await loadRuns(); renderPulse(p);
  if (doc.version && !bootVersion) bootVersion = doc.version;
  if (doc.version && doc.version === bootVersion) el('ver').textContent = 'pure blood · v' + doc.version;
  el('m-db').textContent = doc.db_path || '';
  const provs = doc.providers || [];
  let html = provs.map((pr) => `<div class="item" style="min-width:165px;flex:1;overflow:hidden"><div class="row sp"><strong>${esc(pr.name)}</strong><span class="badge ${pr.available ? 'ok' : 'red'}">${pr.available ? (pr.auth_detected ? 'ready' : 'cli only') : 'missing'}</span></div><div class="muted mono" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(pr.binary_path || pr.note || '')}">${esc(pr.version || pr.binary_path || pr.note || 'not found')}</div></div>`).join('');
  html += `<div class="item" style="min-width:165px;flex:1;overflow:hidden"><div class="row sp"><strong>blood-browser</strong><span class="badge ${doc.blood_browser_ok ? 'ok' : 'wr'}">${doc.blood_browser_ok ? 'ready' : 'not found'}</span></div><div class="muted mono">${esc((doc.blood_browser_path || 'install blood-browser').split('/').pop())}</div></div>`;
  html += `<div class="item" style="min-width:165px;flex:1;overflow:hidden"><div class="row sp"><strong>clot</strong><span class="badge ${doc.bloodgate_ok ? 'ok' : 'wr'}">${doc.bloodgate_ok ? 'ready' : 'not found'}</span></div><div class="muted mono">${esc((doc.bloodgate_path || 'install bloodgate').split('/').pop())}</div></div>`;
  el('m-providers').innerHTML = html; el('r-browser').innerHTML = html;
}
async function decideApr(id, status, note) {
  const a = CARDS[id];
  const r = await api(`/api/approvals/${encodeURIComponent(id)}/decide`, { method: 'POST', body: JSON.stringify({ status, note: note || 'Decided in UI' }) });
  if (r && r.ok === false) { toast(r.error || 'Could not save the answer'); return; }
  document.querySelectorAll(`[data-apr="${CSS.escape(id)}"]`).forEach((x) => x.remove());
  // Outside Mission Control only its badge needs the new count (1 request, not 4).
  toast(`Answer saved: ${note || status}`);
  if (S.tab === 'mission') loadMission(); else api('/api/pulse').then((p) => { if (p) el('b-apr').textContent = p.pending_approvals || 0; });
  // Nobody is working in that chat: the answer goes in as the next message.
  if (r && r.deliver && a && a.thread_id) return deliverAnswer(a, status, note);
  if (S.tab === 'chat' && S.curThread && !S.activeRunId) openThread(S.curThread);
}
function askTyped(id, input) {
  const v = (input && input.value || '').trim(); if (!v) { toast('Type an answer first'); return; }
  decideApr(id, 'approved', v);
}
async function deliverAnswer(a, status, note) {
  const prompt = status === 'approved' ? `Answer to "${a.title}": ${note}` : `Declined "${a.title}"${note && note !== 'Declined' ? ': ' + note : ''}`;
  if (S.tab === 'chat' && S.curThread === a.thread_id) { el('c-in').value = prompt; return sendOrSteer(); }
  const r = await api('/api/chat/send', { method: 'POST', body: JSON.stringify({ agent_id: a.agent_id, thread_id: a.thread_id, prompt, async: true }) });
  toast(r && r.ok === false ? 'Answer saved; sending it failed: ' + (r.error || '') : `Answer sent to ${a.agent_id}`);
}
// Cards of the open chat: add new ones, drop answered ones (other cards stay put).
async function refreshCards() {
  if (!S.curThread) return false;
  const tid = S.curThread, aprs = await api('/api/approvals?status=pending');
  if (tid !== S.curThread || !Array.isArray(aprs)) return false;
  const mine = aprs.filter((a) => a.thread_id === tid), ids = new Set(mine.map((a) => a.id)), box = el('c-msgs');
  box.querySelectorAll(':scope > [data-apr]').forEach((x) => { if (!ids.has(x.dataset.apr)) x.remove(); });
  let added = false;
  mine.forEach((a) => { if (!box.querySelector(`:scope > [data-apr="${CSS.escape(a.id)}"]`)) { box.insertAdjacentHTML('beforeend', renderApprovalCard(a, true)); added = true; } });
  if (added) box.scrollTop = box.scrollHeight;
  return added;
}
const ASK_TOOLS = /ask_user|ask_ui|ask_question|request_takeover/;
function askToolDone(segs, id) {
  const card = segs.find((x) => x.t === 'tool' && id && x.id === id) || [...segs].reverse().find((x) => x.t === 'tool');
  return !!card && ASK_TOOLS.test(card.name || '');
}
function openAprModal() {
  showModal(`<h3>Create Needs-You Card</h3><input id="ap-ag" placeholder="Agent ID" value="${esc(S.agents[0]?.id || 'ops')}"><input id="ap-th" placeholder="Thread ID (optional)" value="${esc(S.curThread || '')}"><select id="ap-kd"><option value="action">action (Approve/Deny)</option><option value="question">question (Options)</option><option value="takeover">takeover (Human step)</option></select><input id="ap-ti" placeholder="Title"><textarea id="ap-dt" placeholder="Details / context"></textarea><input id="ap-opt" placeholder='Options JSON (e.g. ["Option A","Option B"])' value="[]"><select id="ap-rk"><option>low</option><option selected>medium</option><option>high</option></select><div class="row sp"><button onclick="closeModal()">Cancel</button><button class="pri" onclick="submitApr()">Submit</button></div>`);
}
async function submitApr() {
  await api('/api/approvals', { method: 'POST', body: JSON.stringify({ agent_id: el('ap-ag').value, thread_id: el('ap-th').value, kind: el('ap-kd').value, title: el('ap-ti').value, detail: el('ap-dt').value, options_json: el('ap-opt').value || '[]', risk: el('ap-rk').value }) });
  closeModal(); toast('Request created'); loadMission();
}
function openMigrate() {
  showModal(`<h3>Migrate from OpenBot</h3><div class="muted">Import existing OpenBot agents, skills, and shared SQLite tables into BloodBot.</div><input id="mg-dir" placeholder="OpenBot dir (default ~/OpenBot)"><input id="mg-cfg" placeholder="OpenBot config dir (default ~/.config/OpenBot)"><div class="row"><button onclick="runMigrate(true)">Dry Run</button><button class="pri" onclick="runMigrate(false)">Import Now</button><button onclick="closeModal()">Close</button></div><pre class="code" id="mg-out">Ready.</pre>`);
}
async function runMigrate(dry) {
  el('mg-out').textContent = dry ? 'Scanning OpenBot…' : 'Importing…';
  const r = await api('/api/migrate-openbot', { method: 'POST', body: JSON.stringify({ openbot_dir: el('mg-dir').value, openbot_config: el('mg-cfg').value, dry_run: dry }) });
  el('mg-out').textContent = JSON.stringify(r, null, 2);
  if (!dry) { toast('Migration complete'); refreshAll(); }
}

// 2. CHAT & THREADS (Streaming, Steer, Stop, Pin/Archive, Attachments, Inline Cards)
function jumpThread(tid, aid) { S.curThread = tid; if (aid) S.curAgent = aid; go('chat'); }
async function loadChatTab() {
  S.agents = await api('/api/agents');
  if (!Array.isArray(S.agents)) S.agents = [];
  const sel = el('c-agent');
  sel.innerHTML = '<option value="">All agents</option>' + S.agents.map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');
  // Agent-first, like OpenBot: there is always one agent selected.
  const keep = S.curAgent && S.agents.some((a) => a.id === S.curAgent);
  sel.value = keep ? S.curAgent : (S.agents[0]?.id || '');
  S.curAgent = sel.value; renderAgentList(); await loadThreads();
}
// Sidebar of agents grouped by section (OpenBot's home layout).
function renderAgentList() {
  const box = el('c-agents'); if (!box) return;
  if (!S.agents.length) { box.innerHTML = '<div class="muted">No agents yet. Click + Agent.</div>'; return; }
  const bySec = {};
  S.agents.forEach((a) => { const k = (a.section || 'general').trim() || 'general'; (bySec[k] = bySec[k] || []).push(a); });
  box.innerHTML = Object.keys(bySec).sort().map((sec) => `<div class="sec">${esc(sec)}</div>` + bySec[sec].map((a) =>
    `<div class="agentrow${a.id === S.curAgent ? ' on' : ''}${a.paused ? ' paused' : ''}" onclick="pickAgent(${ja(a.id)})"><span class="av">${esc((a.name || '?').slice(0, 1).toUpperCase())}</span><span class="nm"><strong>${esc(a.name)}</strong><small>${esc(a.title || a.provider)}${a.paused ? ' · paused' : ''}</small></span></div>`).join('')).join('');
}
function pickAgent(id) { S.curAgent = id; S.curThread = ''; el('c-agent').value = id; renderAgentList(); loadThreads(); }
// keepCur: stay on the current chat even when the list filter hides it.
async function loadThreads(keepCur) {
  S.curAgent = el('c-agent').value;
  const all = await api('/api/threads' + (S.curAgent ? `?agent_id=${encodeURIComponent(S.curAgent)}` : ''));
  const showArch = el('c-arch').checked;
  const vis = (Array.isArray(all) ? all : []).filter((t) => showArch || !t.archived);
  vis.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.updated_ms || 0) - (a.updated_ms || 0));
  S.threads = vis; el('b-thr').textContent = vis.length;
  el('c-list').innerHTML = vis.length ? vis.map((t) => `<div class="item" style="cursor:pointer;border-color:${t.id === S.curThread ? 'var(--ac)' : 'var(--bd)'}" onclick="openThread(${ja(t.id)})"><div class="row sp"><strong>${t.pinned ? '📌 ' : ''}${esc(t.title)}</strong>${t.archived ? '<span class="badge wr">archived</span>' : ''}</div><div class="row sp"><span class="muted">${fmtT(t.updated_ms)}</span><div class="row" onclick="event.stopPropagation()"><button class="xs" onclick="pinThread(${ja(t.id)},${!t.pinned})">${t.pinned ? 'Unpin' : 'Pin'}</button><button class="xs" onclick="renameThreadUI(${ja(t.id)},${ja(t.title)})">✎</button><button class="xs" onclick="archiveThread(${ja(t.id)},${!t.archived})">${t.archived ? 'Restore' : 'Arch'}</button><button class="xs bad" onclick="deleteThreadUI(${ja(t.id)})">×</button></div></div></div>`).join('') : '<div class="muted">No chats yet. Type below to start one.</div>';
  if (S.curThread && (keepCur || vis.some((t) => t.id === S.curThread))) await openThread(S.curThread);
  else if (vis[0]) await openThread(vis[0].id);
  else { S.curThread = ''; el('c-head').textContent = 'New chat'; el('c-msgs').innerHTML = '<div class="muted">Say hello to start a chat.</div>'; el('c-tracebtn').style.display = 'none'; }
}
async function pinThread(id, pinned) { await api(`/api/threads/${encodeURIComponent(id)}/pin`, { method: 'POST', body: JSON.stringify({ pinned }) }); loadThreads(); }
async function archiveThread(id, archived) { await api(`/api/threads/${encodeURIComponent(id)}/archive`, { method: 'POST', body: JSON.stringify({ archived }) }); loadThreads(); }
async function renameThreadUI(id, cur) { const title = prompt('Rename thread:', cur); if (!title || !title.trim()) return; await api(`/api/threads/${encodeURIComponent(id)}/rename`, { method: 'POST', body: JSON.stringify({ title: title.trim() }) }); loadThreads(); }
async function deleteThreadUI(id) { if (!confirm('Delete thread ' + id + '?')) return; await api(`/api/threads/${encodeURIComponent(id)}`, { method: 'DELETE' }); if (S.curThread === id) S.curThread = ''; loadThreads(); }
async function newThread() {
  const ag = el('c-agent').value || S.agents[0]?.id;
  if (!ag) { toast('Create an agent first'); go('agents'); return; }
  el('c-agent').value = ag;
  const t = await api('/api/threads', { method: 'POST', body: JSON.stringify({ agent_id: ag, title: 'New chat' }) });
  S.curThread = t.id; await loadThreads(true);
}
// Files in chat. Picked, pasted or dropped files upload at once and wait as
// chips above the composer; Send passes their ids, and the server adds them to
// the prompt as an <attachments> block (paths the agent can read). Saved
// messages keep that block; it is drawn here as file chips, never as text.
const ATT_MAX = 5 * 1024 * 1024, ATT_DEFAULT_PROMPT = 'Please look at the attached file(s).', ATT_BLOCK_RE = /\n*<attachments>\n([\s\S]*?)\n<\/attachments>\s*$/, ATT_LINE_RE = /^- \[([A-Za-z0-9_]+)\] (.*) \(([^,()]*), (\d+) bytes\): /;
function splitAtts(content) {
  const src = String(content || ''); if (!src.includes('<attachments>')) return { text: src, files: [] };
  const m = ATT_BLOCK_RE.exec(src); if (!m) return { text: src, files: [] };
  const files = [];
  for (const line of m[1].split('\n')) { const f = ATT_LINE_RE.exec(line); if (f) files.push({ id: f[1], filename: f[2], mime_type: f[3], size_bytes: Number(f[4]) }); }
  return { text: src.slice(0, m.index), files };
}
const fmtBytes = (n) => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n >= 1024 ? Math.round(n / 1024) + ' KB' : n + ' B';
const attIcon = (mime) => mime.startsWith('image/') ? '🖼' : mime.startsWith('video/') ? '🎬' : mime.startsWith('audio/') ? '🎵' : mime === 'application/pdf' ? '📕' : /zip|tar|gzip/.test(mime) ? '🗜' : '📄';
const IMG_INLINE = /^image\/(png|jpeg|gif|webp)$/;
function attChip(a, removable) {
  const href = '/api/attachments/' + encodeURIComponent(a.id), mime = a.mime_type || '';
  const x = removable ? `<button class="att-x" title="Remove" onclick="event.preventDefault();dropPending(${ja(a.id)})">✕</button>` : '';
  if (IMG_INLINE.test(mime)) return `<a class="att-chip att-pic" href="${href}" target="_blank" title="${esc(a.filename)}"><img class="att-img" loading="lazy" src="${href}" alt="${esc(a.filename)}">${x}</a>`;
  return `<a class="att-chip" href="${href}" download="${esc(a.filename)}" title="Download ${esc(a.filename)}"><span>${attIcon(mime)}</span><span class="att-name">${esc(a.filename)}</span><span class="muted">${fmtBytes(a.size_bytes || 0)}</span>${x}</a>`;
}
const attChips = (files) => files.length ? `<div class="att-row msg-atts">${files.map((f) => attChip(f, false)).join('')}</div>` : '';
function msgBody(m) {
  const { text: raw, files } = splitAtts(m.content);
  // A files-only message carries the server's stock prompt: show just the files.
  const text = files.length && raw === ATT_DEFAULT_PROMPT ? '' : raw;
  return m.role === 'user' ? (text ? `<div class="utext">${esc(text)}</div>` : '') + attChips(files) : msgToolCards(m) + renderMarkdown(text) + attChips(files);
}
function renderPending() {
  const box = el('c-atts'); const up = S.uploading ? `<span class="att-chip muted">Uploading ${S.uploading}…</span>` : '';
  box.innerHTML = S.pendingAtts.map((a) => attChip(a, true)).join('') + up;
}
function dropPending(id) { S.pendingAtts = S.pendingAtts.filter((a) => a.id !== id); renderPending(); }
function readB64(file) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result || '')); r.onerror = () => rej(r.error); r.readAsDataURL(file); });
}
async function uploadOne(file) {
  if (file.size > ATT_MAX) { toast(`${file.name}: larger than 5 MB`); return; }
  const data = await readB64(file), name = (file.name || 'pasted.png').replace(/[^a-zA-Z0-9._-]/g, '_');
  const r = await api('/api/attachments', { method: 'POST', body: JSON.stringify({ thread_id: S.curThread, filename: name, mime_type: file.type || 'application/octet-stream', data_base64: data }) });
  if (r.ok === false || !r.id) { toast(`${name}: ${r.error || 'upload failed'}`); return; }
  S.pendingAtts.push(r);
}
async function uploadFiles(list) {
  const files = [...(list || [])]; if (!files.length) return;
  if (!S.curThread) await newThread();
  if (!S.curThread) return;
  S.uploading = (S.uploading || 0) + files.length; renderPending();
  for (const f of files) { try { await uploadOne(f); } catch { toast(`${f.name}: could not read the file`); } S.uploading--; renderPending(); }
  el('c-in').focus();
}
function uploadAttachment(input) { const fs = [...(input.files || [])]; input.value = ''; uploadFiles(fs); }
function wireComposerFiles() {
  const box = document.querySelector('.chatbox'); if (!box || box._files) return; box._files = true;
  el('c-in').addEventListener('paste', (e) => { const fs = e.clipboardData?.files; if (fs && fs.length) { e.preventDefault(); uploadFiles(fs); } });
  let depth = 0;
  const has = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  box.addEventListener('dragenter', (e) => { if (!has(e)) return; e.preventDefault(); depth++; box.classList.add('dropping'); });
  box.addEventListener('dragover', (e) => { if (has(e)) e.preventDefault(); });
  box.addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; box.classList.remove('dropping'); } });
  box.addEventListener('drop', (e) => { if (!has(e)) return; e.preventDefault(); depth = 0; box.classList.remove('dropping'); uploadFiles(e.dataTransfer.files); });
}
// Emoji reactions: one per side per message. The user reacts to agent replies;
// the agent reacts to the user's messages (MCP react_to_user_message).
const REACT_PICK = ['👍', '❤️', '😂', '🎉', '🙏', '👀', '✅', '😮'];
function reactRow(msg, list) {
  const mine = list.find((r) => r.by_role === 'user'), theirs = list.find((r) => r.by_role === 'agent');
  const badge = (r, who) => `<span class="react-b" title="${who}">${esc(r.emoji)}</span>`;
  let h = (theirs ? badge(theirs, 'Agent reacted') : '') + (mine ? `<button class="react-b mine" title="Your reaction (click to remove)" onclick="setReact(${ja(msg.dataset.mid)}, '')">${esc(mine.emoji)}</button>` : '');
  if (msg.dataset.mid && msg.dataset.role !== 'user') h += '<span class="react-add"><button class="react-plus" title="React" onclick="openPick(this)">🙂+</button></span>';
  return h;
}
// The picker is built on first open, so a long chat draws one button per reply.
function openPick(btn) {
  const add = btn.parentNode, msg = add.closest('.msg'), mid = msg.dataset.mid;
  const mine = msg.querySelector('.react-b.mine')?.textContent || '';
  if (!add.querySelector('.react-pick')) add.insertAdjacentHTML('beforeend', `<span class="react-pick">${REACT_PICK.map((e) => `<button onclick="setReact(${ja(mid)}, ${ja(mine === e ? '' : e)})">${e}</button>`).join('')}</span>`);
  add.classList.toggle('open');
}
function paintReacts(reacts) {
  const list = Array.isArray(reacts) ? reacts : [], by = {};
  list.forEach((r) => { (by[r.message_id] = by[r.message_id] || []).push(r); });
  const box = el('c-msgs'), msgs = [...box.querySelectorAll('.msg[data-mid]')], live = [...box.querySelectorAll('.msg.user:not([data-mid])')].pop();
  // The user bubble drawn while streaming has no id yet: the agent's reaction names it.
  if (live) { const have = new Set(msgs.map((m) => m.dataset.mid)), r = list.find((x) => x.by_role === 'agent' && !have.has(x.message_id)); if (r) { live.dataset.mid = r.message_id; live.dataset.role = 'user'; msgs.push(live); } }
  msgs.forEach((msg) => {
    const html = reactRow(msg, by[msg.dataset.mid] || []);
    let row = msg.querySelector(':scope > .reacts');
    if (!html) { if (row) row.remove(); return; }
    if (!row) { row = document.createElement('div'); row.className = 'reacts'; msg.appendChild(row); }
    if (row._h !== html) { row.innerHTML = html; row._h = html; }
  });
}
document.addEventListener('click', (e) => { if (!e.target.closest('.react-add')) document.querySelectorAll('.react-add.open').forEach((x) => x.classList.remove('open')); });
function reactToolDone(segs, id) {
  const card = segs.find((x) => x.t === 'tool' && id && x.id === id) || [...segs].reverse().find((x) => x.t === 'tool');
  return !!card && /react_to_user_message/.test(card.name || '');
}
async function refreshReacts() {
  if (!S.curThread) return;
  paintReacts(await api(`/api/threads/${encodeURIComponent(S.curThread)}/reactions`));
}
async function setReact(mid, emoji) {
  const r = await api(`/api/messages/${encodeURIComponent(mid)}/reaction`, { method: 'POST', body: JSON.stringify({ emoji }) });
  document.querySelectorAll('.react-add.open').forEach((x) => x.classList.remove('open'));
  if (r && r.ok === false) { toast(r.error || 'Reaction failed'); return; }
  await refreshReacts();
}
async function openThread(id) {
  S.curThread = id;
  window.bbNotify?.seen();
  const th = S.threads.find((x) => x.id === id), agId = th?.agent_id || S.curAgent, ag = S.agents.find((x) => x.id === agId);
  el('c-head').textContent = th ? th.title : id;
  el('c-prov').textContent = ag ? `${ag.name} · ${ag.provider}${ag.model ? '/' + ag.model : ''}` : '—';
  const [msgs, aprs, reacts] = await Promise.all([api(`/api/threads/${encodeURIComponent(id)}/messages`), api('/api/approvals?status=pending'), api(`/api/threads/${encodeURIComponent(id)}/reactions`)]);
  const last = [...(msgs || [])].reverse().find((m) => m.trace_id);
  S.lastTrace = last ? last.trace_id : ''; el('c-tracebtn').style.display = S.lastTrace ? 'inline-flex' : 'none';
  const inlineAprs = (Array.isArray(aprs) ? aprs : []).filter((a) => a.thread_id === id || (agId && a.agent_id === agId && !a.thread_id));
  let html = (msgs || []).length ? msgs.map((m) => `<div class="msg ${m.role === 'user' ? 'user' : ''}" data-mid="${esc(m.id)}" data-role="${esc(m.role)}"><div class="meta"><strong>${m.role === 'user' ? 'You' : esc(ag ? ag.name : m.role)}</strong><span>${fmtT(m.created_ms)}</span>${m.trace_id ? `<a href="#" class="muted" title="Inspect trace" onclick="event.preventDefault();jumpTrace(${ja(m.trace_id)})">⋯</a>` : ''}</div>${msgBody(m)}</div>`).join('') : '<div class="muted">Empty thread — send the first message below.</div>';
  if (inlineAprs.length) html += inlineAprs.map((a) => renderApprovalCard(a, true)).join('');
  el('c-msgs').innerHTML = html; paintReacts(reacts); el('c-msgs').scrollTop = el('c-msgs').scrollHeight;
  if (S.pendingAtts.some((a) => a.thread_id !== id)) { S.pendingAtts = S.pendingAtts.filter((a) => a.thread_id === id); renderPending(); }
}
async function searchMsgs() {
  const q = el('c-q').value.trim(); if (!q) return loadThreads();
  const hits = await api(`/api/messages/search?q=${encodeURIComponent(q)}`);
  el('c-list').innerHTML = hits.length ? hits.map((m) => `<div class="item" style="cursor:pointer" onclick="openThread(${ja(m.thread_id)})"><strong>${esc(m.role)}</strong><div class="muted">${esc(m.content.slice(0, 120))}</div></div>`).join('') : '<div class="muted">No matching messages.</div>';
}
function setComposerStreaming(on) {
  el('c-stop').style.display = on ? 'inline-flex' : 'none';
  el('c-in').placeholder = on ? 'Steer active run… (Enter sends mid-run steer)' : 'Message agent… (Enter to stream)';
  el('c-send').textContent = on ? 'Steer' : 'Send'; el('c-send').className = on ? 'wr' : 'pri';
}
function finishActiveStream() {
  if (S.activeRunTimer) { clearInterval(S.activeRunTimer); S.activeRunTimer = null; }
  S.activeRunId = ''; S.activeRunSeq = 0; S.activeSegs = []; S.activeSteers = []; setComposerStreaming(false);
}
async function stopActiveChatRun() { if (!S.activeRunId) return; await stopRunById(S.activeRunId); if (S.curThread) openThread(S.curThread); }
async function sendOrSteer() {
  window.bbNotify?.askOnce();
  const prompt = el('c-in').value.trim(); if (!prompt && (S.activeRunId || !S.pendingAtts.length)) return;
  if (S.uploading && !S.activeRunId) { toast('Wait for the upload to finish'); return; }
  if (S.activeRunId) {
    el('c-in').value = '';
    const r = await api('/api/chat/steer', { method: 'POST', body: JSON.stringify({ run_id: S.activeRunId, thread_id: S.curThread, content: prompt }) });
    if (r.ok === false) { toast(r.error || 'Steer failed'); return; }
    S.activeSteers.push(prompt); toast('Steer queued for active run');
    const sb = el('stream-steers'); if (sb) sb.innerHTML = S.activeSteers.map((st) => `<span class="badge wr">steer: ${esc(st)}</span>`).join(' ');
    return;
  }
  const th = S.threads.find((x) => x.id === S.curThread), ag = th?.agent_id || el('c-agent').value || S.agents[0]?.id;
  if (!ag) { toast('Select or create an agent first'); return; }
  if (!S.curThread) await newThread();
  el('c-in').value = '';
  // Name a fresh chat after its first message, as OpenBot does.
  const cur = S.threads.find((x) => x.id === S.curThread);
  if (S.curThread && (!cur || cur.title === 'New chat' || /^Thread \d/.test(cur.title || ''))) {
    const title = (prompt || S.pendingAtts[0]?.filename || 'Files').replace(/[*_`#>~]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60) + (prompt.length > 60 ? '…' : '');
    api(`/api/threads/${encodeURIComponent(S.curThread)}/rename`, { method: 'POST', body: JSON.stringify({ title }) }).then(() => { el('c-head').textContent = title; });
  }
  const agObj = S.agents.find((x) => x.id === ag);
  const sent = S.pendingAtts.filter((a) => a.thread_id === S.curThread);
  const r = await api('/api/chat/send', { method: 'POST', body: JSON.stringify({ agent_id: ag, thread_id: S.curThread, prompt, attachment_ids: sent.map((a) => a.id), async: true }) });
  if (r.ok === false) { el('c-in').value = prompt; toast('Run error: ' + (r.error || 'failed')); return; }
  S.pendingAtts = []; renderPending();
  const run = r.run; if (!run || !run.id) { await loadThreads(); return; }
  if (run.thread_id) S.curThread = run.thread_id;
  S.activeRunId = run.id; S.activeRunSeq = 0; S.activeTick = 0; S.activeSegs = []; S.activeSteers = []; setComposerStreaming(true);
  const box = el('c-msgs');
  box.insertAdjacentHTML('beforeend', `<div class="msg user"><div class="meta"><strong>You</strong><span>${fmtT(Date.now())}</span></div>${prompt ? `<div class="utext">${esc(prompt)}</div>` : ''}${attChips(sent)}</div><div class="msg stream" id="stream-msg"><div class="meta"><span class="stream-dot"></span><strong>${esc(agObj ? agObj.name : 'Agent')}</strong><span class="muted" id="stream-st">working…</span></div><div id="stream-steers" class="row" style="margin-bottom:4px"></div><div id="stream-body" class="muted">Thinking…</div></div>`);
  box.scrollTop = box.scrollHeight;
  S.activeRunTimer = setInterval(pollActiveRun, 250);
}
// A tool call as a collapsible card: name, input, output and a status dot.
function toolCard(t) {
  const st = t.status === 'error' ? 'error' : t.status === 'running' ? 'running' : 'ok';
  const io = (label, v) => v ? `<div class="tc-lbl">${label}</div><pre>${esc(v)}</pre>` : '';
  return `<details class="toolcard tc-${st}"><summary><span class="tc-dot"></span><strong>${esc(t.name || 'tool')}</strong><span class="tc-in mono">${esc(String(t.input || '').slice(0, 90))}</span><span class="tc-st">${st === 'running' ? 'running…' : st}</span></summary>${io('Input', t.input)}${io('Output', t.output)}</details>`;
}
// Saved tool calls of a finished reply, as the same cards the live stream shows.
function msgToolCards(m) {
  let calls = []; try { calls = JSON.parse(m.tool_calls_json || '[]'); } catch { calls = []; }
  return Array.isArray(calls) ? calls.map((t) => toolCard({ name: t.name, input: t.input_preview, output: t.output_preview, status: t.status })).join('') : '';
}
function parseMeta(m) { try { return m ? JSON.parse(m) : {}; } catch { return {}; } }
// Fold one run event into the live segments (text runs and tool cards, in order).
function foldStreamEvent(segs, ev) {
  const addText = (t) => { const last = segs[segs.length - 1]; if (last && last.t === 'text') last.s += t; else segs.push({ t: 'text', s: t }); };
  if (ev.kind === 'delta' || ev.kind === 'chunk' || ev.kind === 'reply') addText(ev.text || '');
  else if (ev.kind === 'tool_start') { const m = parseMeta(ev.meta); segs.push({ t: 'tool', id: m.id || '', name: m.name || ev.text, input: m.input || '', output: '', status: 'running' }); }
  else if (ev.kind === 'tool_done') {
    const m = parseMeta(ev.meta);
    const card = segs.find((x) => x.t === 'tool' && m.id && x.id === m.id) || [...segs].reverse().find((x) => x.t === 'tool' && x.status === 'running');
    if (card) { card.status = m.status || ev.text || 'ok'; card.output = m.output || ''; if (m.input) card.input = m.input; }
    else segs.push({ t: 'tool', id: m.id || '', name: m.name || 'tool', input: m.input || '', output: m.output || '', status: m.status || 'ok' });
  }
  else if (ev.kind === 'tool') segs.push({ t: 'tool', name: ev.text || ev.meta, status: 'ok' });
  else if (ev.kind === 'error') addText(`\n**Error:** ${ev.text}\n`);
}
// One child per segment; only segments that changed are redrawn, so open tool cards stay open.
// Swap only the top-level markdown blocks whose source html changed, so a
// finished chart, diagram or html frame is not rebuilt (or reloaded) every tick.
function patchMarkdown(node, parts) {
  let cur = node.firstElementChild;
  if (!cur || cur.className !== 'md') { node.textContent = ''; cur = document.createElement('div'); cur.className = 'md'; node.appendChild(cur); }
  const tpl = document.createElement('template');
  parts.forEach((src, i) => {
    const old = cur.children[i];
    if (old && old._src === src) return;
    tpl.innerHTML = src;
    let c = tpl.content.firstElementChild;
    if (!c || tpl.content.childNodes.length !== 1) { c = document.createElement('div'); c.append(...tpl.content.childNodes); }
    c._src = src;
    if (old) old.replaceWith(c); else cur.appendChild(c);
  });
  while (cur.children.length > parts.length) cur.lastElementChild.remove();
}
function renderStreamSegs(body, segs) {
  if (!body.dataset.live) { body.textContent = ''; body.dataset.live = '1'; body.classList.remove('muted'); }
  segs.forEach((x, i) => {
    const key = x.t === 'text' ? 'T' + x.s.length : 'C' + x.status + (x.output || '').length;
    let node = body.children[i];
    if (!node) { node = document.createElement('div'); body.appendChild(node); }
    if (node.dataset.k === key) return;
    node.dataset.k = key;
    if (x.t === 'text') { patchMarkdown(node, renderMarkdownParts(x.s)); return; }
    const wasOpen = !!node.querySelector('details[open]');
    node.innerHTML = toolCard(x);
    if (wasOpen) node.querySelector('details').open = true;
  });
}
async function pollActiveRun() {
  if (!S.activeRunId || S.activePolling) return;
  const rid = S.activeRunId; S.activePolling = true;
  try {
    // Events every tick; the run row only when an end event shows up (or every 2 s as a fallback).
    const evs = await api(`/api/runs/${encodeURIComponent(rid)}/events?after=${S.activeRunSeq}`);
    S.activeTick = (S.activeTick || 0) + 1;
    const ended = Array.isArray(evs) && evs.some((ev) => ev.kind === 'done' || ev.kind === 'error' || ev.kind === 'cancelled');
    const run = ended || S.activeTick % 8 === 0 ? await api(`/api/runs/${encodeURIComponent(rid)}`) : null;
    if (rid !== S.activeRunId) return;
    if (Array.isArray(evs) && evs.length) {
      let reacted = false, askDone = false;
      evs.forEach((ev) => {
        if (ev.seq > S.activeRunSeq) S.activeRunSeq = ev.seq;
        if (ev.kind === 'status' && el('stream-st')) el('stream-st').textContent = ev.text || ev.kind;
        else foldStreamEvent(S.activeSegs, ev);
        if (ev.kind === 'tool_start' && ASK_TOOLS.test(parseMeta(ev.meta).name || ev.text || '')) S.askWatch = Date.now();
        if (ev.kind === 'tool_done') {
          const id = parseMeta(ev.meta).id;
          reacted = reacted || reactToolDone(S.activeSegs, id);
          askDone = askDone || askToolDone(S.activeSegs, id);
        }
      });
      // The agent reacted: fetch reactions now (no polling while it doesn't).
      if (reacted) refreshReacts();
      // An ask tool returned: drop its answered card.
      if (askDone) { S.askWatch = 0; refreshCards(); }
      const body = el('stream-body');
      if (body && S.activeSegs.length) renderStreamSegs(body, S.activeSegs);
      el('c-msgs').scrollTop = el('c-msgs').scrollHeight;
    }
    // An ask tool is running: look for its card each tick until it shows (30 s at most).
    if (S.askWatch) {
      if (Date.now() - S.askWatch > 30000 || await refreshCards()) S.askWatch = 0;
    }
    if (run && run.status && run.status !== 'running' && run.status !== 'queued') {
      finishActiveStream(); await loadThreads(true);
    }
  } finally { S.activePolling = false; }
}

// 3. GROUP CHANNELS
async function loadChannelsTab() {
  const [chs, ags] = await Promise.all([api('/api/channels'), api('/api/agents')]);
  S.channels = Array.isArray(chs) ? chs : []; S.agents = Array.isArray(ags) ? ags : [];
  el('b-chn').textContent = S.channels.length;
  el('ch-author').innerHTML = '<option value="founder">founder</option>' + S.agents.map((a) => `<option value="${esc(a.name)}">${esc(a.name)}</option>`).join('');
  el('ch-list').innerHTML = S.channels.length ? S.channels.map((c) => `<div class="item" style="cursor:pointer;border-color:${c.id === S.curChannel ? 'var(--ac)' : 'var(--bd)'}" onclick="openChannel(${ja(c.id)})"><strong>#${esc(String(c.name || '').replace(/^#+/, ''))}</strong><div class="muted">${esc(c.description || c.members_csv || 'Shared channel')}</div></div>`).join('') : '<div class="muted">No group channels yet. Click + New.</div>';
  if (S.curChannel && S.channels.some((c) => c.id === S.curChannel)) openChannel(S.curChannel);
  else if (S.channels[0]) openChannel(S.channels[0].id);
}
function openChannelModal() { showModal(`<h3>Create Group Channel</h3><input id="nc-name" placeholder="Channel name (e.g. war-room)"><input id="nc-desc" placeholder="Description"><input id="nc-mem" placeholder="Members CSV (e.g. founder,ops,builder)"><div class="row sp"><button onclick="closeModal()">Cancel</button><button class="pri" onclick="saveChannel()">Create</button></div>`); }
async function saveChannel() {
  const name = el('nc-name').value.trim(); if (!name) { toast('Channel name required'); return; }
  const c = await api('/api/channels', { method: 'POST', body: JSON.stringify({ name, description: el('nc-desc').value, members_csv: el('nc-mem').value }) });
  closeModal(); S.curChannel = c.id; toast('Channel created'); loadChannelsTab();
}
async function openChannel(id) {
  S.curChannel = id; const ch = S.channels.find((c) => c.id === id);
  el('ch-head').textContent = ch ? '#' + String(ch.name || '').replace(/^#+/, '') : id; el('ch-members').textContent = ch?.members_csv ? 'members: ' + ch.members_csv : '';
  await loadChannelMsgs();
}
async function loadChannelMsgs() {
  if (!S.curChannel) return;
  const msgs = await api(`/api/channels/${encodeURIComponent(S.curChannel)}/messages`);
  el('ch-msgs').innerHTML = msgs.length ? msgs.map((m) => `<div class="msg ${m.author === 'founder' ? 'user' : ''}"><div class="meta"><strong>${esc(m.author)}</strong><span>${fmtT(m.created_ms)}</span></div>${renderMarkdown(m.body)}</div>`).join('') : '<div class="muted">No messages in this channel yet.</div>';
  el('ch-msgs').scrollTop = el('ch-msgs').scrollHeight;
}
async function postChannelMsg() {
  if (!S.curChannel) { toast('Select a channel first'); return; }
  const body = el('ch-in').value.trim(); if (!body) return;
  el('ch-in').value = '';
  await api(`/api/channels/${encodeURIComponent(S.curChannel)}/messages`, { method: 'POST', body: JSON.stringify({ author: el('ch-author').value || 'founder', body }) });
  loadChannelMsgs();
}

// 4. AGENTS (Grouped by Section)
async function loadAgents() {
  S.agents = await api('/api/agents'); el('b-ag').textContent = S.agents.length;
  if (!S.agents.length) { el('ag-grid').innerHTML = '<div class="muted">No agents configured yet. Create one above or apply a Team Template.</div>'; return; }
  const groups = {}; S.agents.forEach((a) => { (groups[a.section || 'general'] ??= []).push(a); });
  el('ag-grid').innerHTML = Object.keys(groups).sort().map((sec) => `<div class="col"><div class="sec-hdr">${esc(sec)} (${groups[sec].length})</div><div class="grid g3">${groups[sec].map((a) => `<div class="card"><div class="row sp"><strong>${esc(a.name)}</strong><span class="badge ${a.paused ? 'wr' : 'ok'}">${a.paused ? 'paused' : esc(a.provider)}</span></div><div class="muted">${esc(a.title || 'General Agent')}</div><div class="mono muted">id: ${esc(a.id)}<br>ws: ${esc(a.workspace)}<br>browser: ${a.browser_enabled ? 'on' : 'off'}</div><div class="row"><button class="sm" onclick="togglePause(${ja(a.id)})">${a.paused ? 'Resume' : 'Pause'}</button><button class="sm" onclick="openMemories(${ja(a.id)})">Memories</button><button class="sm bad" onclick="delAgent(${ja(a.id)})">Delete</button></div></div>`).join('')}</div></div>`).join('');
}
async function saveAgent() {
  const name = el('af-name').value.trim(); if (!name) { toast('Agent name required'); return; }
  await api('/api/agents', { method: 'POST', body: JSON.stringify({ name, title: el('af-title').value, section: el('af-sec').value || 'general', provider: el('af-prov').value, model: el('af-model').value, workspace: el('af-ws').value || '.', instructions: el('af-inst').value, browser_enabled: el('af-br').checked }) });
  el('af-name').value = ''; el('af-title').value = ''; el('af-inst').value = ''; toast('Agent saved'); loadAgents();
}
async function togglePause(id) { const a = S.agents.find((x) => x.id === id); if (!a) return; await api('/api/agents', { method: 'POST', body: JSON.stringify({ ...a, paused: !a.paused }) }); toast(a.paused ? 'Agent resumed' : 'Agent paused'); loadAgents(); }
async function delAgent(id) { await api(`/api/agents/${encodeURIComponent(id)}`, { method: 'DELETE' }); toast('Agent deleted'); loadAgents(); }
async function openMemories(aid) {
  const mems = await api(`/api/memories?agent_id=${encodeURIComponent(aid)}`);
  showModal(`<h3>Memories — ${esc(aid)}</h3><div class="row nw"><input id="mm-lbl" placeholder="Label" style="max-width:130px"><input id="mm-txt" placeholder="Remember fact…"><button class="sm pri" onclick="addMem(${ja(aid)})">Add</button></div><div class="col">${mems.length ? mems.map((m) => `<div class="item"><div class="row sp"><strong>${esc(m.label || m.scope)}</strong><button class="xs bad" onclick="delMem(${ja(aid)},${ja(m.id)})">×</button></div><div>${esc(m.content)}</div></div>`).join('') : '<div class="muted">No memories yet.</div>'}</div><button onclick="closeModal()">Close</button>`);
}
async function addMem(aid) { await api('/api/memories', { method: 'POST', body: JSON.stringify({ agent_id: aid, label: el('mm-lbl').value, content: el('mm-txt').value }) }); openMemories(aid); }
async function delMem(aid, id) { await api(`/api/memories/${encodeURIComponent(id)}`, { method: 'DELETE' }); openMemories(aid); }

// 5-9. WORK BOARD, USAGE, TRACES, TABLES, SKILLS
function setBoardFilter(st, btn) { S.boardStatus = st; el('b-filters').querySelectorAll('button').forEach((b) => b.classList.remove('on')); if (btn) btn.classList.add('on'); loadBoard(); }
async function loadBoard() { renderBoard(await api('/api/board' + (S.boardStatus ? `?status=${encodeURIComponent(S.boardStatus)}` : ''))); }
async function searchBoard() { const q = el('b-q').value.trim(); if (!q) return loadBoard(); renderBoard(await api(`/api/board/search?q=${encodeURIComponent(q)}`)); }
function renderBoard(tasks) {
  el('b-brd').textContent = tasks.filter((t) => t.status !== 'done').length;
  el('b-list').innerHTML = tasks.length ? tasks.map((t) => `<div class="card"><div class="row sp"><div><strong>${esc(t.title)}</strong> <span class="mono muted">${esc(t.id)}</span></div><span class="badge ${t.status === 'done' ? 'ok' : t.status === 'in_progress' ? 'in' : 'wr'}">${esc(t.status)}</span></div><div class="muted">${esc(t.why || t.proof_plan || '')}</div><div class="row sp"><span class="mono muted">owner: ${esc(t.owner || '—')} · ${esc(t.project)} · ${esc(t.tags_csv)} · P${t.priority}</span><div class="row">${t.status === 'open' ? `<button class="sm" onclick="claimTask(${ja(t.id)})">Claim</button>` : ''}${t.status !== 'done' ? `<button class="sm ok" onclick="openDoneModal(${ja(t.id)})">Complete</button>` : ''}<button class="sm" onclick="showTree(${ja(t.id)})">Lineage</button></div></div>${t.result ? `<div class="mono muted">Result: ${esc(t.result)} · Proof: ${esc(t.proof_ref)}</div>` : ''}</div>`).join('') : '<div class="card muted">No tasks match this filter.</div>';
}
async function openTask() {
  const title = el('bt-title').value.trim(); if (!title) { toast('Title required'); return; }
  await api('/api/board', { method: 'POST', body: JSON.stringify({ title, owner: el('bt-owner').value, project: el('bt-proj').value || 'default', tags_csv: el('bt-tags').value || 'always', priority: Number(el('bt-prio').value || 50), parent_id: el('bt-parent').value, why: el('bt-why').value, proof_plan: el('bt-proof').value }) });
  el('bt-title').value = ''; el('b-open-card').style.display = 'none'; toast('Task opened'); loadBoard();
}
async function claimTask(id) { const owner = prompt('Claim as owner:', S.agents[0]?.id || 'founder'); if (!owner) return; await api(`/api/board/${encodeURIComponent(id)}/claim`, { method: 'POST', body: JSON.stringify({ owner }) }); toast('Task claimed'); loadBoard(); }
function openDoneModal(id) { showModal(`<h3>Complete Task ${esc(id)}</h3><input id="dn-res" placeholder="Result summary *"><input id="dn-prf" placeholder="Proof ref *"><input id="dn-chg" placeholder="What changed *"><input id="dn-unc" placeholder="Unchecked *"><input id="dn-les" placeholder="Lesson learned *"><input id="dn-spd" placeholder="Speed note"><div class="row sp"><button onclick="closeModal()">Cancel</button><button class="pri" onclick="submitDone(${ja(id)})">Mark Done</button></div>`); }
async function submitDone(id) {
  const r = await api(`/api/board/${encodeURIComponent(id)}/done`, { method: 'POST', body: JSON.stringify({ result: el('dn-res').value, proof_ref: el('dn-prf').value, what_changed: el('dn-chg').value, unchecked: el('dn-unc').value, lesson: el('dn-les').value, speed_note: el('dn-spd').value }) });
  if (!r.ok) { toast(r.error || 'Missing proof fields'); return; }
  closeModal(); toast('Task completed'); loadBoard();
}
async function showTree(id) {
  const nodes = await api(`/api/board/${encodeURIComponent(id)}/tree`);
  showModal(`<h3>Task Lineage — ${esc(id)}</h3><div class="col">${nodes.map((n) => `<div class="item"><div class="row sp"><strong>${esc(n.title)}</strong><span class="badge">${esc(n.status)}</span></div><div class="mono muted">${esc(n.id)} ${n.parent_id ? '← ' + esc(n.parent_id) : '(root)'}</div></div>`).join('')}</div><button onclick="closeModal()">Close</button>`);
}

function svgBars(items, labelFn, valFn, subFn) {
  if (!items.length) return '<div class="muted">No usage recorded yet.</div>';
  const max = Math.max(1, ...items.map(valFn)), h = items.length * 36 + 8;
  return `<svg width="100%" viewBox="0 0 520 ${h}" style="display:block">${items.map((it, i) => { const y = i * 36 + 4, w = Math.max(6, Math.round((valFn(it) / max) * 280)); return `<text x="0" y="${y + 15}" fill="#eef0f6" font-size="12" font-family="sans-serif">${esc(labelFn(it))}</text><rect x="130" y="${y + 4}" width="280" height="14" rx="4" fill="#090a0f"/><rect x="130" y="${y + 4}" width="${w}" height="14" rx="4" fill="#dc1f3a"/><text x="418" y="${y + 15}" fill="#969db2" font-size="11" font-family="monospace">${esc(subFn(it))}</text>`; }).join('')}</svg>`;
}
async function loadUsage() {
  const d = await api('/api/usage'), s = d.summary || {}, ev = d.events || [];
  el('b-usg').textContent = s.total_turns || 0;
  el('u-kpis').innerHTML = [['Turns', fmtN(s.total_turns)], ['Input', fmtN(s.total_input_tokens)], ['Cached', fmtN(s.total_cached_tokens)], ['Output', fmtN(s.total_output_tokens)], ['Time', `${Math.round((s.total_duration_ms || 0) / 1000)}s`]].map(([l, v]) => `<div class="card kpi"><div class="muted">${l}</div><div class="val">${v}</div></div>`).join('');
  el('u-prov-svg').innerHTML = svgBars(s.by_provider || [], (x) => x.provider, (x) => x.input_tokens + x.output_tokens, (x) => `${fmtN(x.input_tokens + x.output_tokens)} · ${x.turns}t`);
  el('u-ag-svg').innerHTML = svgBars(s.by_agent || [], (x) => x.agent_name || x.agent_id, (x) => x.input_tokens + x.output_tokens, (x) => `${fmtN(x.input_tokens + x.output_tokens)} · ${x.turns}t`);
  el('u-rows').innerHTML = ev.map((e) => `<tr><td class="mono">${fmtT(e.created_ms)}</td><td>${esc(e.agent_id)}</td><td><span class="badge in">${esc(e.provider)}</span></td><td class="mono">${esc(e.model || '—')}</td><td class="mono">${fmtN(e.input_tokens)} / ${fmtN(e.cached_tokens)} / ${fmtN(e.output_tokens)}</td><td class="mono">${e.duration_ms}ms</td><td><span class="badge ${e.status === 'ok' ? 'ok' : 'red'}">${esc(e.status)}</span></td></tr>`).join('') || '<tr><td colspan="7" class="muted">No events yet.</td></tr>';
}

function jumpTrace(tid) { go('traces'); el('t-tid').value = tid; loadTraces(); }
async function loadTraces() {
  const p = new URLSearchParams();
  if (el('t-tid').value.trim()) p.set('trace_id', el('t-tid').value.trim());
  if (el('t-aid').value.trim()) p.set('agent_id', el('t-aid').value.trim());
  const spans = await api('/api/traces' + (p.toString() ? '?' + p : ''));
  S.traces = spans; el('b-trc').textContent = spans.length;
  const grp = {}; spans.forEach((s) => { (grp[s.trace_id] ??= []).push(s); });
  const ids = Object.keys(grp);
  el('t-list').innerHTML = ids.length ? ids.map((tid) => {
    const arr = grp[tid], minT = Math.min(...arr.map((x) => x.started_ms || 0));
    const maxT = Math.max(minT + 1, ...arr.map((x) => x.ended_ms || (x.started_ms + Math.max(1, x.duration_ms)))), spanT = Math.max(1, maxT - minT);
    return `<div class="card"><h3><span class="mono">${esc(tid)}</span><span class="muted">${arr.length} spans · ${spanT}ms</span></h3><div class="col">${arr.map((sp) => { const left = ((sp.started_ms - minT) / spanT) * 100, w = Math.max(3, (Math.max(1, sp.duration_ms) / spanT) * 100), cls = sp.status !== 'ok' ? 'err' : (sp.kind === 'provider' ? 'provider' : sp.kind === 'tool' ? 'tool' : 'turn'); return `<div class="item" style="cursor:pointer" onclick="inspectSpan(${ja(sp.id)})"><div class="row sp"><span><span class="badge ${sp.status === 'ok' ? 'ok' : 'red'}">${esc(sp.kind)}</span> <strong>${esc(sp.name)}</strong></span><span class="mono muted">${sp.duration_ms}ms</span></div><div class="barwrap"><div class="bar ${cls}" style="left:${left.toFixed(1)}%;width:${Math.min(100 - left, w).toFixed(1)}%"></div></div></div>`; }).join('')}</div></div>`;
  }).join('') : '<div class="card muted">No trace spans found yet.</div>';
}
function inspectSpan(id) {
  const s = S.traces.find((x) => x.id === id); if (!s) return;
  el('t-detail').innerHTML = `<h3><span>${esc(s.name)}</span><span class="badge ${s.status === 'ok' ? 'ok' : 'red'}">${esc(s.status)}</span></h3><div class="mono muted">span: ${esc(s.id)}<br>trace: ${esc(s.trace_id)}<br>agent: ${esc(s.agent_id)} · ${s.duration_ms}ms</div><strong>Input</strong><pre class="code">${esc(s.input_preview || '—')}</pre><strong>Output</strong><pre class="code">${esc(s.output_preview || '—')}</pre>${s.error_msg ? `<strong>Error</strong><pre class="code" style="border-color:var(--ac)">${esc(s.error_msg)}</pre>` : ''}`;
}

async function loadTables() {
  const tbls = await api('/api/tables' + (el('tb-sys').checked ? '?system=1' : ''));
  el('b-tbl').textContent = tbls.length;
  el('tb-list').innerHTML = tbls.length ? tbls.map((t) => `<div class="item" style="cursor:pointer;border-color:${t.name === S.selTable ? 'var(--ac)' : 'var(--bd)'}" onclick="pickTable(${ja(t.name)},${t.is_system})"><div class="row sp"><strong class="mono">${esc(t.name)}</strong><span class="badge">${t.row_count}</span></div><div class="muted mono">${esc((t.columns || []).slice(0, 5).join(', '))}</div></div>`).join('') : '<div class="muted">No user tables yet. Toggle bb_* or run CREATE TABLE.</div>';
}
function pickTable(name, isSys) { S.selTable = name; el('tb-sel').textContent = name + (isSys ? ' (system)' : ' (user)'); el('tb-drop').style.display = isSys ? 'none' : 'inline-flex'; el('tb-sql').value = `SELECT * FROM "${name}" LIMIT 100`; runSql(false); }
async function runSql(exec) {
  const sql = el('tb-sql').value.trim(); if (!sql) return;
  const r = await api(exec ? '/api/tables/exec' : '/api/tables/query', { method: 'POST', body: JSON.stringify({ sql }) });
  if (!r.ok) { el('tb-msg').textContent = 'Error: ' + r.error; el('tb-res').innerHTML = ''; return; }
  if (exec) { el('tb-msg').textContent = `Executed OK (${r.changes || 0} rows affected)`; loadTables(); return; }
  el('tb-msg').textContent = `${(r.rows || []).length} rows returned`;
  const cols = r.columns || [], rows = r.rows || [];
  el('tb-res').innerHTML = cols.length ? `<table><thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((rw) => `<tr>${rw.map((v) => `<td class="mono">${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '<div class="muted" style="padding:10px">No columns.</div>';
}
async function dropTable() {
  if (!S.selTable || !confirm('Drop table ' + S.selTable + '?')) return;
  const r = await api(`/api/tables/${encodeURIComponent(S.selTable)}`, { method: 'DELETE' });
  toast(r.ok ? 'Table dropped' : 'Error: ' + r.error); S.selTable = ''; el('tb-drop').style.display = 'none'; loadTables();
}

async function loadSkills() {
  S.skills = await api('/api/skills'); el('b-skl').textContent = S.skills.length;
  el('sk-list').innerHTML = S.skills.length ? S.skills.map((s, i) => `<div class="card" style="cursor:pointer" onclick="pickSkill(${i})"><div class="row sp"><strong>${esc(s.name)}</strong><span class="badge in">${esc(s.scope)}</span></div><div class="muted">${esc(s.description || 'No description')}</div><div class="mono muted">${esc(s.source_path)}</div></div>`).join('') : '<div class="card muted">No SKILL.md files discovered yet.</div>';
  if (S.skills[0]) pickSkill(0);
}
function pickSkill(i) { const s = S.skills[i]; if (!s) return; el('sk-name').textContent = s.name; el('sk-scope').textContent = s.scope; el('sk-path').textContent = s.source_path; el('sk-body').textContent = s.body || '(empty)'; }

// 10. ROUTINES, WEBHOOKS & MAILBOX
function copyWebhook(id) { const url = `${location.origin}/api/webhooks/${encodeURIComponent(id)}`; navigator.clipboard?.writeText(url).then(() => toast('Copied webhook: ' + url)).catch(() => prompt('Webhook URL:', url)); }
async function triggerWebhookUI(id) { const r = await api(`/api/webhooks/${encodeURIComponent(id)}`, { method: 'POST', body: JSON.stringify({ trigger: 'manual-ui' }) }); toast(r.ok === false ? (r.error || 'Webhook error') : 'Triggered run ' + r.id); }
async function loadRoutinesTab() {
  const [rtns, ags] = await Promise.all([api('/api/routines'), api('/api/agents')]);
  S.agents = ags; el('b-rtn').textContent = rtns.length;
  el('rf-ag').innerHTML = ags.map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('') || '<option value="default">default</option>';
  el('r-list').innerHTML = rtns.length ? rtns.map((r) => `<div class="item"><div class="row sp"><strong>${esc(r.name)}</strong><span class="badge ${r.enabled ? 'ok' : 'wr'}">${esc(r.schedule)}</span></div><div class="muted">${esc(r.prompt)}</div><div class="row sp"><span class="mono muted">agent: ${esc(r.agent_id)} · gate: ${esc(r.gate_cmd || 'none')} · runs: ${r.run_count}</span><div class="row"><button class="xs" onclick="copyWebhook(${ja(r.id)})">Copy Webhook</button><button class="xs pri" onclick="triggerWebhookUI(${ja(r.id)})">Trigger</button></div></div></div>`).join('') : '<div class="muted">No cron routines configured yet.</div>';
  loadMailbox(); loadMission();
}
async function saveRoutine() { await api('/api/routines', { method: 'POST', body: JSON.stringify({ name: el('rf-name').value || 'Routine', agent_id: el('rf-ag').value, schedule: el('rf-sched').value || '*/30 * * * *', gate_cmd: el('rf-gate').value, prompt: el('rf-prompt').value, enabled: true }) }); el('rf-name').value = ''; el('rf-prompt').value = ''; toast('Routine saved'); loadRoutinesTab(); }
async function runDueRoutines() { const r = await api('/api/routines/run-due', { method: 'POST', body: '{}' }); toast(`Checked routines — ${(r.ran || []).length} ran`); loadRoutinesTab(); }
async function loadMailbox() { const msgs = await api('/api/mailbox'); el('mb-list').innerHTML = msgs.length ? msgs.map((m) => `<div class="item"><div class="row sp"><strong>${esc(m.subject || '(no subject)')}</strong><span class="badge">${esc(m.status)}</span></div><div class="muted">${esc(m.from_agent)} → ${esc(m.to_agent)}</div><div>${esc(m.body)}</div></div>`).join('') : '<div class="muted">Mailbox empty.</div>'; }
async function sendMail() { await api('/api/mailbox', { method: 'POST', body: JSON.stringify({ from_agent: el('mb-from').value || 'founder', to_agent: el('mb-to').value, subject: el('mb-sub').value, body: el('mb-body').value }) }); el('mb-sub').value = ''; el('mb-body').value = ''; toast('Mail sent'); loadMailbox(); }

// 11. VAULT, EXTERNAL MCP SERVERS & COMPANION NODES
async function loadVaultTab() {
  const [vault, mcps, comps] = await Promise.all([api('/api/vault'), api('/api/mcp'), api('/api/companions')]);
  const vArr = Array.isArray(vault) ? vault : [], mArr = Array.isArray(mcps) ? mcps : [], cArr = Array.isArray(comps) ? comps : [];
  el('b-vlt').textContent = vArr.length + mArr.length + cArr.length;
  el('vl-list').innerHTML = vArr.length ? vArr.map((v) => `<div class="item"><div class="row sp"><strong>${esc(v.name)}</strong><div class="row"><span class="badge in">${esc(v.kind)}</span><span class="badge">${esc(v.scope)}</span><button class="xs bad" onclick="delVault(${ja(v.id)})">×</button></div></div><div class="mono muted">hint: ${esc(v.hint || '****')} · updated ${fmtT(v.updated_ms)}</div></div>`).join('') : '<div class="muted">No secrets stored yet. Values are encrypted at rest and never returned by GET.</div>';
  el('mc-list').innerHTML = mArr.length ? mArr.map((m) => `<div class="item"><div class="row sp"><strong>${esc(m.name)}</strong><div class="row"><span class="badge ${m.enabled ? 'ok' : 'wr'}">${m.enabled ? 'enabled' : 'disabled'}</span><button class="xs" onclick="toggleMcp(${ja(m.id)},${!m.enabled})">${m.enabled ? 'Disable' : 'Enable'}</button><button class="xs bad" onclick="delMcp(${ja(m.id)})">×</button></div></div><div class="mono muted">${esc(m.command)} ${esc(m.args_json)} · env: ${esc(m.env_keys_json)}</div></div>`).join('') : '<div class="muted">No external MCP servers configured yet.</div>';
  el('cm-list').innerHTML = cArr.length ? cArr.map((c) => `<div class="item"><div class="row sp"><strong>${esc(c.name)}</strong><div class="row"><span class="badge in">${esc(c.os_name)}</span><span class="badge ok">${esc(c.status)}</span><button class="xs bad" onclick="delCompanion(${ja(c.id)})">×</button></div></div><div class="mono muted">${esc(c.host)}:${c.port} · token ${esc(c.token_hint || '****')}</div><div class="row nw"><input id="cm-cmd-${esc(c.id)}" placeholder="Remote command (e.g. uname -a)"><button class="sm pri" onclick="runCompanion(${ja(c.id)})">Run</button></div><pre class="code" id="cm-out-${esc(c.id)}" style="display:none;max-height:140px"></pre></div>`).join('') : '<div class="muted">No companion nodes paired yet. Pair a Mac or cloud box above.</div>';
}
async function saveVault() {
  const name = el('vl-name').value.trim(), value = el('vl-val').value; if (!name || !value) { toast('Name and secret value required'); return; }
  await api('/api/vault', { method: 'POST', body: JSON.stringify({ name, kind: el('vl-kind').value, scope: el('vl-scope').value || 'global', value }) });
  el('vl-name').value = ''; el('vl-val').value = ''; toast('Secret encrypted & saved'); loadVaultTab();
}
async function delVault(id) { await api(`/api/vault/${encodeURIComponent(id)}`, { method: 'DELETE' }); toast('Secret deleted'); loadVaultTab(); }
async function saveMcp() {
  const name = el('mc-name').value.trim(), command = el('mc-cmd').value.trim(); if (!name || !command) { toast('Server name and command required'); return; }
  await api('/api/mcp', { method: 'POST', body: JSON.stringify({ name, command, args_json: el('mc-args').value || '[]', env_keys_json: el('mc-env').value || '[]', enabled: true }) });
  el('mc-name').value = ''; el('mc-cmd').value = ''; toast('MCP server saved'); loadVaultTab();
}
async function toggleMcp(id, enabled) { await api(`/api/mcp/${encodeURIComponent(id)}/toggle`, { method: 'POST', body: JSON.stringify({ enabled }) }); loadVaultTab(); }
async function delMcp(id) { await api(`/api/mcp/${encodeURIComponent(id)}`, { method: 'DELETE' }); toast('MCP server deleted'); loadVaultTab(); }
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

// SSE Live Pulse & Boot
function refreshAll() { go(S.tab); }
function startSSE() {
  let lastPulse = 0;
  const es = new EventSource('/api/events');
  es.onopen = () => { el('sse-dot').classList.add('live'); el('sse-txt').textContent = 'Live pulse active'; };
  es.addEventListener('pulse', (e) => { lastPulse = Date.now(); el('sse-dot').classList.add('live'); el('sse-txt').textContent = 'Live pulse active'; try { renderPulse(JSON.parse(e.data)); } catch {} });
  es.onerror = () => { if (Date.now() - lastPulse > 10000) { el('sse-dot').classList.remove('live'); el('sse-txt').textContent = 'Reconnecting…'; } };
}
loadChatTab();
wireComposerFiles();
startSSE();
// After `bloodbot update` or a rebuild, an open window would keep showing
// the old UI. Watch the server version and reload when it changes; if the
// user has a draft typed, ask with the version label instead of reloading.
function hasDraft() { return [...document.querySelectorAll('textarea,input:not([type]),input[type=text],input[type=search]')].some((t) => t.value.trim() && t.value !== t.defaultValue); }
function checkVersion() {
  Promise.all([api('/api/health'), api('/api/ui-tag').catch(() => null)]).then(([h, u]) => {
    if (!h || !h.version) { if (!bootVersion) setTimeout(checkVersion, 3000); return; }
    const ui = (u && u.ui) || '';
    if (!bootVersion) { bootVersion = h.version; bootUi = ui; el('ver').textContent = 'pure blood · v' + h.version; return; }
    if (!bootUi) bootUi = ui;
    // Same version but new UI files (a rebuild) also counts as an update.
    if (h.version === bootVersion && (!ui || ui === bootUi)) return;
    if (!hasDraft()) { location.reload(); return; }
    const v = el('ver');
    v.textContent = 'v' + h.version + ' ready · click to reload';
    v.style.cursor = 'pointer';
    v.onclick = () => location.reload();
  }).catch(() => { if (!bootVersion) setTimeout(checkVersion, 3000); });
}
checkVersion();
setInterval(checkVersion, 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkVersion(); });
