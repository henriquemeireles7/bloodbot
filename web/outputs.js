// BloodBot Outputs (Dashboards + Static Sites), Routine Testing & Event Waits UI.
'use strict';

const OUT = {
  dashboards: [],
  sites: [],
  waits: [],
  routines: [],
  rtnTests: {},
};

function outFail(r) {
  if (r && r.ok === false) { toast(r.error || 'Request failed'); return true; }
  return false;
}

// ---------------------------------------------------------------------------
// 1. Dashboards View (v-dashboards)
// ---------------------------------------------------------------------------

function outChartFromCard(c) {
  const raw = String(c.chart_json || '').trim();
  if (!raw) return '<div class="muted">No chart data provided.</div>';
  if (typeof renderChartBlock !== 'function') return `<pre class="code">${esc(raw)}</pre>`;
  if (raw.startsWith('{')) {
    try {
      const obj = JSON.parse(raw);
      if (Array.isArray(obj.data) && obj.data.length) {
        const lines = [];
        if (obj.type) lines.push(`type: ${obj.type}`);
        if (obj.title) lines.push(`title: ${obj.title}`);
        if (obj.target != null) lines.push(`target: ${obj.target}`);
        for (const it of obj.data) {
          if (it && it.label != null) lines.push(`${String(it.label).replace(/,/g, ' ')}, ${Number(it.value || 0)}`);
        }
        return renderChartBlock(lines.join('\n'));
      }
      if (Array.isArray(obj.series) && Array.isArray(obj.labels)) {
        const lines = [];
        if (obj.type) lines.push(`type: ${obj.type}`);
        if (obj.title) lines.push(`title: ${obj.title}`);
        lines.push(['label', ...obj.series.map((s, i) => s.name || `S${i + 1}`)].join(', '));
        obj.labels.forEach((lbl, idx) => {
          lines.push([String(lbl).replace(/,/g, ' '), ...obj.series.map((s) => Number((s.values || [])[idx] || 0))].join(', '));
        });
        return renderChartBlock(lines.join('\n'));
      }
    } catch {}
  }
  return renderChartBlock(raw);
}

function outTableFromCard(c) {
  const md = String(c.body_md || '').trim();
  if (md && md.includes('|') && typeof renderMarkdown === 'function') return renderMarkdown(md);
  const raw = String(c.chart_json || '').trim();
  if (raw.startsWith('[') || raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw);
      const rows = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.rows) ? parsed.rows : []);
      if (rows.length && typeof rows[0] === 'object' && !Array.isArray(rows[0])) {
        const cols = Object.keys(rows[0]);
        return `<div class="tblwrap"><table><thead><tr>${cols.map((k) => `<th>${esc(k)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${cols.map((k) => `<td>${esc(r[k] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      }
      if (Array.isArray(parsed.columns) && Array.isArray(parsed.rows)) {
        return `<div class="tblwrap"><table><thead><tr>${parsed.columns.map((k) => `<th>${esc(k)}</th>`).join('')}</tr></thead><tbody>${parsed.rows.map((r) => `<tr>${(Array.isArray(r) ? r : []).map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      }
    } catch {}
  }
  return md ? (typeof renderMarkdown === 'function' ? renderMarkdown(md) : `<div class="utext">${esc(md)}</div>`) : '<div class="muted">No table rows yet.</div>';
}

function outDeltaClass(delta) {
  const s = String(delta || '').trim();
  if (!s) return '';
  if (s.startsWith('+') || /up|ok|healthy|pass/i.test(s)) return ' pos';
  if (s.startsWith('-') || /down|err|fail|warn/i.test(s)) return ' neg';
  return '';
}

function outStatusTone(val) {
  const s = String(val || '').toLowerCase();
  if (/fail|down|error|crit|red|offline/.test(s)) return ' err';
  if (/warn|degrad|pause|amber|wait/.test(s)) return ' warn';
  return '';
}

function outDashCardHtml(c) {
  const kind = c.kind || 'metric';
  let body = '';
  if (kind === 'metric') {
    const delta = c.delta_text ? `<span class="dash-delta${outDeltaClass(c.delta_text)}">${esc(c.delta_text)}</span>` : '';
    body = `<div class="dash-stat"><span class="dash-val">${esc(c.value_text || '—')}</span>${delta}</div>${c.body_md ? `<div class="muted">${typeof renderMarkdown === 'function' ? renderMarkdown(c.body_md) : esc(c.body_md)}</div>` : ''}`;
  } else if (kind === 'chart') {
    body = outChartFromCard(c) + (c.body_md ? `<div class="muted">${esc(c.body_md)}</div>` : '');
  } else if (kind === 'table') {
    body = outTableFromCard(c);
  } else if (kind === 'status') {
    const tone = outStatusTone(c.value_text || c.delta_text || '');
    body = `<div class="dash-status-box"><span class="dash-status-dot${tone}"></span><span>${esc(c.value_text || 'Healthy')}</span>${c.delta_text ? `<span class="badge" style="margin-left:auto">${esc(c.delta_text)}</span>` : ''}</div>${c.body_md ? (typeof renderMarkdown === 'function' ? renderMarkdown(c.body_md) : `<div class="muted">${esc(c.body_md)}</div>`) : ''}`;
  } else {
    body = c.body_md ? (typeof renderMarkdown === 'function' ? renderMarkdown(c.body_md) : `<div class="utext">${esc(c.body_md)}</div>`) : '<div class="muted">Empty card.</div>';
  }
  const ag = (S.agents || []).find((a) => a.id === c.agent_id);
  const byLbl = ag ? ag.name : (c.agent_id || 'fleet');
  return `<div class="dash-card${c.pinned ? ' pinned' : ''}" data-dash="${esc(c.id)}">
    <div class="row sp nw" style="align-items:flex-start;gap:8px">
      <div class="col" style="gap:2px;flex:1;min-width:0">
        <div class="row" style="gap:6px"><strong>${esc(c.title)}</strong><span class="badge in">${esc(kind)}</span>${c.pinned ? '<span class="badge ok">pinned</span>' : ''}</div>
        ${c.subtitle ? `<span class="muted">${esc(c.subtitle)}</span>` : ''}
      </div>
      <div class="row nw" style="gap:4px;flex:0 0 auto">
        <button class="xs" title="${c.pinned ? 'Unpin card' : 'Pin card'}" onclick="toggleDashboardPin(${ja(c.id)},${!c.pinned})">${c.pinned ? 'Unpin' : 'Pin'}</button>
        <button class="xs bad" title="Delete card" onclick="deleteDashboardCard(${ja(c.id)},${ja(c.title)})">×</button>
      </div>
    </div>
    ${body}
    <div class="row sp muted" style="font-size:11px;margin-top:auto">
      <span class="mono">${esc(c.slug)} · ${esc(byLbl)}</span>
      <span>${esc(typeof uiFmtChatTime === 'function' ? uiFmtChatTime(c.updated_ms) : fmtT(c.updated_ms))}</span>
    </div>
  </div>`;
}

function outToggleDashForm() {
  const f = el('dash-form');
  if (!f) return;
  const open = f.style.display === 'none';
  f.style.display = open ? 'flex' : 'none';
  if (open) el('df-title')?.focus();
}

async function loadDashboards() {
  if (OUT._dashP) return OUT._dashP;
  OUT._dashP = (async () => {
    const cards = await api('/api/dashboards').catch(() => []);
    OUT.dashboards = Array.isArray(cards) ? cards : [];
    const grid = el('dash-grid');
    if (!grid) return;
    const cnt = el('dash-cnt');
    if (cnt) cnt.textContent = `${OUT.dashboards.length} card${OUT.dashboards.length === 1 ? '' : 's'}`;
    const html = OUT.dashboards.length
      ? OUT.dashboards.map(outDashCardHtml).join('')
      : '<div class="card muted">No dashboard cards yet. Click "+ New Card" or let agents publish KPIs via the <code>dashboard</code> MCP tool.</div>';
    if (typeof setHtml === 'function') setHtml(grid, html); else grid.innerHTML = html;
  })().finally(() => { OUT._dashP = null; });
  return OUT._dashP;
}

async function createDashboardCard() {
  const title = (el('df-title')?.value || '').trim();
  if (!title) { toast('Card title required'); return; }
  let chart_json = (el('df-chart')?.value || '').trim();
  if (chart_json && !chart_json.startsWith('{') && !chart_json.startsWith('[')) {
    const rows = chart_json.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
      const p = l.split(/[,:|]/).map((s) => s.trim());
      return p.length >= 2 && !Number.isNaN(Number(p[1])) ? { label: p[0], value: Number(p[1]) } : null;
    }).filter(Boolean);
    if (rows.length) chart_json = JSON.stringify({ type: 'bar', data: rows });
  }
  const payload = {
    title,
    subtitle: (el('df-sub')?.value || '').trim(),
    kind: el('df-kind')?.value || 'metric',
    value_text: (el('df-val')?.value || '').trim(),
    delta_text: (el('df-delta')?.value || '').trim(),
    body_md: el('df-md')?.value || '',
    chart_json,
    pinned: !!el('df-pin')?.checked,
  };
  const r = await api('/api/dashboards', { method: 'POST', body: JSON.stringify(payload) });
  if (outFail(r)) return;
  ['df-title', 'df-sub', 'df-val', 'df-delta', 'df-md', 'df-chart'].forEach((id) => { if (el(id)) el(id).value = ''; });
  if (el('df-pin')) el('df-pin').checked = false;
  if (el('dash-form')) el('dash-form').style.display = 'none';
  toast('Dashboard card saved');
  loadDashboards();
}

async function toggleDashboardPin(id, pinned) {
  const card = OUT.dashboards.find((c) => c.id === id);
  if (!card) return;
  const r = await api('/api/dashboards', { method: 'POST', body: JSON.stringify({ id: card.id, slug: card.slug, title: card.title, pinned }) });
  if (outFail(r)) return;
  toast(pinned ? 'Card pinned' : 'Card unpinned');
  loadDashboards();
}

async function deleteDashboardCard(id, title) {
  if (!confirm(`Delete dashboard card "${title || id}"?`)) return;
  const r = await api(`/api/dashboards/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (outFail(r)) return;
  toast('Dashboard card deleted');
  loadDashboards();
}

// ---------------------------------------------------------------------------
// 2. Static Sites View (v-sites)
// ---------------------------------------------------------------------------

function outSiteCardHtml(s) {
  const liveUrl = (typeof s.url === 'string' && s.url.startsWith('/sites/')) ? s.url : `/sites/${encodeURIComponent(s.slug)}/`;
  const ag = (S.agents || []).find((a) => a.id === s.agent_id);
  const byLbl = ag ? ag.name : (s.agent_id || 'user');
  const sizeStr = typeof fmtBytes === 'function' ? fmtBytes(s.total_bytes || 0) : `${s.total_bytes || 0} B`;
  return `<div class="site-card" data-site="${esc(s.slug)}">
    <div class="row sp" style="align-items:flex-start">
      <div class="col" style="gap:2px">
        <div class="row" style="gap:6px"><strong>${esc(s.title || s.slug)}</strong><span class="badge ok">v${Number(s.version || 1)}</span></div>
        <span class="mono muted">${esc(s.slug)}</span>
      </div>
      <a class="btn" href="${esc(liveUrl)}" target="_blank" rel="noopener">Open Live Site ↗</a>
    </div>
    ${s.description ? `<div class="muted">${esc(s.description)}</div>` : ''}
    <a class="site-url" href="${esc(liveUrl)}" target="_blank" rel="noopener">${esc(liveUrl)}</a>
    <div class="row sp muted" style="font-size:11.5px">
      <span class="mono">${Number(s.file_count || 0)} file${s.file_count === 1 ? '' : 's'} · ${esc(sizeStr)}</span>
      <span>${esc(byLbl)} · ${esc(typeof uiFmtChatTime === 'function' ? uiFmtChatTime(s.updated_ms) : fmtT(s.updated_ms))}</span>
    </div>
    <div class="row" style="margin-top:auto">
      <button class="sm" onclick="openReplaceSiteModal(${ja(s.slug)})">Replace HTML / Files</button>
      <button class="sm bad" onclick="deleteSiteUI(${ja(s.slug)})">Delete</button>
    </div>
  </div>`;
}

function outToggleSiteForm() {
  const f = el('site-form');
  if (!f) return;
  const open = f.style.display === 'none';
  f.style.display = open ? 'flex' : 'none';
  if (open) el('sf-slug')?.focus();
}

async function loadSites() {
  if (OUT._sitesP) return OUT._sitesP;
  OUT._sitesP = (async () => {
    const sites = await api('/api/sites').catch(() => []);
    OUT.sites = Array.isArray(sites) ? sites : [];
    const grid = el('sites-grid');
    if (!grid) return;
    const cnt = el('sites-cnt');
    if (cnt) cnt.textContent = `${OUT.sites.length} site${OUT.sites.length === 1 ? '' : 's'}`;
    const html = OUT.sites.length
      ? OUT.sites.map(outSiteCardHtml).join('')
      : '<div class="card muted">No published sites yet. Click "+ Publish Site" to host a sandboxed static HTML site at <code>/sites/&lt;slug&gt;/</code>.</div>';
    if (typeof setHtml === 'function') setHtml(grid, html); else grid.innerHTML = html;
  })().finally(() => { OUT._sitesP = null; });
  return OUT._sitesP;
}

function outBuildSitePayload(slug, title, desc, htmlVal, filesVal) {
  const body = { slug, title, description: desc };
  const fRaw = (filesVal || '').trim();
  if (fRaw) {
    try { body.files = JSON.parse(fRaw); }
    catch { toast('Files JSON must be valid JSON object or [{path,content}]'); return null; }
  } else {
    body.html = htmlVal || '';
  }
  return body;
}

async function publishSiteUI() {
  const slug = (el('sf-slug')?.value || '').trim().toLowerCase();
  if (!slug) { toast('Site slug required (lowercase letters, digits, hyphens)'); return; }
  const body = outBuildSitePayload(slug, (el('sf-title')?.value || '').trim(), (el('sf-desc')?.value || '').trim(), el('sf-html')?.value || '', el('sf-files')?.value || '');
  if (!body) return;
  if (!body.files && !body.html.trim()) { toast('Provide HTML or Files JSON'); return; }
  const r = await api('/api/sites', { method: 'POST', body: JSON.stringify(body) });
  if (outFail(r)) return;
  ['sf-slug', 'sf-title', 'sf-desc', 'sf-html', 'sf-files'].forEach((id) => { if (el(id)) el(id).value = ''; });
  if (el('site-form')) el('site-form').style.display = 'none';
  toast(`Published /sites/${r.slug}/`);
  loadSites();
}

function openReplaceSiteModal(slug) {
  const s = OUT.sites.find((x) => x.slug === slug);
  showModal(`<h3>Replace Site — ${esc(slug)}</h3>
    <div class="muted">Atomically replace files and bump version from v${Number(s?.version || 1)} to v${Number(s?.version || 1) + 1}.</div>
    <input id="rs-title" placeholder="Title" value="${esc(s?.title || '')}">
    <input id="rs-desc" placeholder="Description" value="${esc(s?.description || '')}">
    <textarea id="rs-html" style="min-height:140px;font-family:var(--mono);font-size:12px" placeholder="<!doctype html><html><body><h1>Updated!</h1></body></html>"></textarea>
    <textarea id="rs-files" style="min-height:70px;font-family:var(--mono);font-size:12px" placeholder='Optional multi-file JSON: {"index.html":"...","style.css":"..."}'></textarea>
    <div class="row sp"><button onclick="closeModal()">Cancel</button><button class="pri" onclick="submitReplaceSite(${ja(slug)})">Replace &amp; Publish</button></div>`);
}

async function submitReplaceSite(slug) {
  const body = outBuildSitePayload(slug, (el('rs-title')?.value || '').trim(), (el('rs-desc')?.value || '').trim(), el('rs-html')?.value || '', el('rs-files')?.value || '');
  if (!body) return;
  if (!body.files && !body.html.trim()) { toast('Provide replacement HTML or Files JSON'); return; }
  const r = await api(`/api/sites/${encodeURIComponent(slug)}/replace`, { method: 'POST', body: JSON.stringify(body) });
  if (outFail(r)) return;
  closeModal();
  toast(`Replaced /sites/${slug}/ (v${r.version})`);
  loadSites();
}

async function deleteSiteUI(slug) {
  if (!confirm(`Delete static site "${slug}" and its hosted files?`)) return;
  const r = await api(`/api/sites/${encodeURIComponent(slug)}`, { method: 'DELETE' });
  if (outFail(r)) return;
  toast(`Deleted site ${slug}`);
  loadSites();
}

// ---------------------------------------------------------------------------
// 3. Routine CRUD (Create/Edit/Toggle/Test/Delete/Webhook) & Event Waits
// ---------------------------------------------------------------------------

function outRoutineOutcomeBadge(r) {
  const st = String(r.last_status || '').trim();
  if (!st || st === 'never') return '';
  const low = st.toLowerCase();
  const cls = low === 'ok' ? 'ok'
    : (low === 'failed' || low === 'error') ? 'red'
    : low.startsWith('skipped') ? 'wr'
    : 'in';
  const rel = r.last_run_ms && typeof uiFmtRelTime === 'function' ? ` · ${uiFmtRelTime(r.last_run_ms)}` : '';
  return `<span class="badge ${cls}" title="Last outcome: ${esc(st)}${esc(rel)}">${esc(st)}</span>`;
}

function outRenderRoutines(rtns) {
  OUT.routines = Array.isArray(rtns) ? rtns : [];
  const box = el('r-list');
  if (!box) return;
  if (!OUT.routines.length) {
    box.innerHTML = '<div class="muted">No cron routines configured yet.</div>';
    return;
  }
  const relFn = typeof uiFmtRelTime === 'function' ? uiFmtRelTime : fmtT;
  box.innerHTML = OUT.routines.map((r) => {
    const ag = (S.agents || []).find((a) => a.id === r.agent_id);
    const agName = ag ? ag.name : r.agent_id;
    const isWebhook = String(r.schedule || '').trim().toLowerCase() === 'webhook';
    const whPath = `/api/webhooks/${encodeURIComponent(r.id)}`;
    const whBar = isWebhook
      ? `<div class="rtn-wh-bar"><span class="mono" title="${esc(location.origin + whPath)}">${esc(whPath)}</span><button class="xs" onclick="copyWebhook(${ja(r.id)})">Copy URL</button></div>`
      : '';
    const lastMeta = r.last_run_ms ? ` · last ${relFn(r.last_run_ms)}` : '';
    return `<div class="item" data-rtn="${esc(r.id)}">
      <div class="row sp">
        <div class="row" style="gap:6px">
          <strong>${esc(r.name)}</strong>
          <span class="badge ${r.enabled ? 'ok' : 'wr'}">${esc(r.schedule)}</span>
          ${outRoutineOutcomeBadge(r)}
        </div>
        <label class="switch" title="${r.enabled ? 'Enabled — click to disable' : 'Disabled — click to enable'}"><input type="checkbox"${r.enabled ? ' checked' : ''} onchange="toggleRoutineEnabledUI(${ja(r.id)},this.checked)"><span class="switch-track"></span></label>
      </div>
      <div class="muted">${esc(r.prompt)}</div>
      ${whBar}
      <div class="row sp">
        <span class="mono muted">agent: ${esc(agName)} · gate: ${esc(r.gate_cmd || 'none')} · runs: ${r.run_count}${esc(lastMeta)}</span>
        <div class="row" style="gap:4px">
          <button class="xs" onclick="openEditRoutineModal(${ja(r.id)})">Edit</button>
          <button class="xs" onclick="testRoutineUI(${ja(r.id)})">Test Now</button>
          ${isWebhook ? '' : `<button class="xs" onclick="copyWebhook(${ja(r.id)})">Webhook</button>`}
          <button class="xs pri" onclick="triggerWebhookUI(${ja(r.id)})">Trigger</button>
          <button class="xs bad" onclick="deleteRoutineUI(${ja(r.id)},${ja(r.name)})">Delete</button>
        </div>
      </div>
      <div id="rtn-test-${esc(r.id)}">${outRenderRoutineTest(r.id)}</div>
    </div>`;
  }).join('');
}

async function toggleRoutineEnabledUI(id, enabled) {
  const r = await api(`/api/routines/${encodeURIComponent(id)}/patch`, { method: 'POST', body: JSON.stringify({ enabled: !!enabled }) });
  if (outFail(r)) { if (typeof loadRoutinesTab === 'function') loadRoutinesTab(); return; }
  toast(enabled ? 'Routine enabled' : 'Routine disabled');
  if (typeof loadRoutinesTab === 'function') loadRoutinesTab();
}

function openEditRoutineModal(id) {
  const r = OUT.routines.find((x) => x.id === id);
  if (!r) { toast('Routine not found'); return; }
  const agOpts = (S.agents || []).map((a) => `<option value="${esc(a.id)}"${a.id === r.agent_id ? ' selected' : ''}>${esc(a.name)}</option>`).join('');
  showModal(`<h3>Edit Routine — ${esc(r.name)}</h3>
    <div class="col">
      <input id="er-name" placeholder="Routine name *" value="${esc(r.name)}">
      <select id="er-ag">${agOpts || `<option value="${esc(r.agent_id)}">${esc(r.agent_id)}</option>`}</select>
      <input id="er-sched" placeholder="Cron (e.g. */15 * * * *) or webhook" value="${esc(r.schedule)}">
      <input id="er-gate" placeholder="$0 gate (empty or board)" value="${esc(r.gate_cmd || '')}">
      <textarea id="er-prompt" placeholder="Prompt when due or triggered…">${esc(r.prompt || '')}</textarea>
      <label class="row muted"><input type="checkbox" id="er-en"${r.enabled ? ' checked' : ''} style="width:auto"> Enabled</label>
    </div>
    <div class="row sp"><button onclick="closeModal()">Cancel</button><button class="pri" onclick="submitEditRoutine(${ja(r.id)})">Save Routine</button></div>`);
  setTimeout(() => el('er-name')?.focus(), 30);
}

async function submitEditRoutine(id) {
  const payload = {
    name: (el('er-name')?.value || '').trim(),
    agent_id: el('er-ag')?.value || '',
    schedule: (el('er-sched')?.value || '').trim(),
    gate_cmd: (el('er-gate')?.value || '').trim(),
    prompt: (el('er-prompt')?.value || '').trim(),
    enabled: !!el('er-en')?.checked,
  };
  if (!payload.name || !payload.schedule || !payload.prompt) {
    toast('Name, schedule, and prompt are required');
    return;
  }
  const r = await api(`/api/routines/${encodeURIComponent(id)}/patch`, { method: 'POST', body: JSON.stringify(payload) });
  if (outFail(r)) return;
  closeModal();
  toast('Routine updated');
  if (typeof loadRoutinesTab === 'function') loadRoutinesTab();
}

// ---------------------------------------------------------------------------
// 4. Folder Grant Approval Cards (add_folders / add_agent_folders)
// ---------------------------------------------------------------------------

function outRenderFolderApprovalCard(a, compact) {
  let payload = {};
  try { const p = JSON.parse(a.options_json || '{}'); if (p && typeof p === 'object' && !Array.isArray(p)) payload = p; } catch {}
  const targetId = payload.agent_id || a.agent_id || '';
  const ag = (S.agents || []).find((x) => x.id === targetId);
  const agName = ag ? ag.name : (targetId || 'agent');
  let folders = Array.isArray(payload.folders) ? payload.folders.filter((f) => typeof f === 'string' && f.trim()) : [];
  if (!folders.length && a.detail) {
    folders = String(a.detail).split('\n').map((l) => l.trim()).filter((l) => l.startsWith('- /')).map((l) => l.slice(2).trim());
  }
  let reason = '';
  if (a.detail) {
    const m = /Reason:\s*([\s\S]+)$/i.exec(String(a.detail));
    if (m) reason = m[1].trim();
    else if (!String(a.detail).startsWith('Requested folders:')) reason = String(a.detail).trim();
  }
  const chips = folders.length
    ? `<div class="chip-list apr-folders">${folders.map((f) => `<span class="chip" title="${esc(f)}"><span>${esc(f)}</span></span>`).join('')}</div>`
    : `<div class="muted">${esc(a.detail || 'Folder access request')}</div>`;
  const actions = `<div class="row" style="gap:6px"><button class="sm ok" onclick="decideApr(${ja(a.id)},'approved','Approved folder access')">Approve</button><button class="sm bad" onclick="decideApr(${ja(a.id)},'rejected','Rejected folder access')">Reject</button></div>`;
  return `<div class="${compact ? 'inline-card' : 'item'}" data-apr="${esc(a.id)}">
    <div class="row sp"><strong>${esc(a.title || `Grant folder access to ${agName}`)}</strong><div class="row" style="gap:4px"><span class="badge in">add_folders</span><span class="badge ${a.risk === 'high' ? 'red' : 'wr'}">${esc(a.risk || 'medium')}</span></div></div>
    <div class="muted">Agent: <strong style="color:var(--tx)">${esc(agName)}</strong> <span class="mono">(${esc(targetId)})</span></div>
    ${chips}
    ${reason ? `<div class="muted">Reason: ${esc(reason)}</div>` : ''}
    <div class="row sp"><span class="mono muted">${esc(targetId)} · ${fmtT(a.created_ms)}</span>${actions}</div>
  </div>`;
}

function outRenderRoutineTest(id) {
  const t = OUT.rtnTests[id];
  if (!t) return '';
  if (t.running) return '<div class="rtn-test-out muted">Testing routine gate…</div>';
  if (t.error) return `<div class="rtn-test-out" style="color:var(--bad-tx)">✗ ${esc(t.error)}</div>`;
  const gateBadge = t.gate_passed ? 'PASS' : 'FAIL';
  const tone = t.gate_passed ? 'var(--ok-tx)' : 'var(--bad-tx)';
  const outTxt = [t.status, t.gate_output, t.output].filter(Boolean).join(' · ');
  return `<div class="rtn-test-out"><span style="color:${tone};font-weight:600">Gate ${gateBadge}</span> · would_fire=${t.would_fire ? 'yes' : 'no'}${t.gate_ran ? ` · exit=${t.gate_exit_code}` : ''}${outTxt ? `\n${esc(outTxt)}` : ''}</div>`;
}

async function testRoutineUI(id) {
  OUT.rtnTests[id] = { running: true };
  const box = el('rtn-test-' + id);
  if (box) box.innerHTML = outRenderRoutineTest(id);
  const r = await api(`/api/routines/${encodeURIComponent(id)}/test`, { method: 'POST', body: JSON.stringify({ dry_run: true }) });
  OUT.rtnTests[id] = r && r.ok === false && r.gate_passed === undefined ? { error: r.error || 'Test failed' } : r;
  if (box) box.innerHTML = outRenderRoutineTest(id);
}

async function deleteRoutineUI(id, name) {
  if (!confirm(`Delete routine "${name || id}"?`)) return;
  const r = await api(`/api/routines/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (outFail(r)) return;
  delete OUT.rtnTests[id];
  toast('Routine deleted');
  if (typeof loadRoutinesTab === 'function') loadRoutinesTab();
}

async function loadWaits() {
  const rows = await api('/api/waits?status=open').catch(() => []);
  OUT.waits = Array.isArray(rows) ? rows : [];
  const box = el('w-list');
  if (!box) return;
  const cnt = el('w-cnt');
  if (cnt) cnt.textContent = `${OUT.waits.length} open`;
  box.innerHTML = OUT.waits.length ? OUT.waits.map((w) => {
    const ag = (S.agents || []).find((a) => a.id === w.agent_id);
    const agLbl = ag ? ag.name : w.agent_id;
    const exp = w.expires_ms ? ` · expires ${typeof uiFmtChatTime === 'function' ? uiFmtChatTime(w.expires_ms) : fmtT(w.expires_ms)}` : '';
    return `<div class="item">
      <div class="row sp">
        <div class="row" style="gap:6px"><span class="badge in">${esc(w.event_kind)}</span><strong>${esc(w.match_key || '*')}</strong><span class="badge wr">${esc(w.status)}</span></div>
        <button class="xs bad" onclick="closeWaitUI(${ja(w.id)})">Close</button>
      </div>
      ${w.reason ? `<div class="muted">${esc(w.reason)}</div>` : ''}
      <div class="mono muted">agent: ${esc(agLbl)} · id: ${esc(w.id)}${esc(exp)}</div>
    </div>`;
  }).join('') : '<div class="muted">No open event waits. Agents register wake triggers via <code>await_event</code> or emit one below.</div>';
}

async function closeWaitUI(id) {
  const r = await api(`/api/waits/${encodeURIComponent(id)}/close`, { method: 'POST', body: JSON.stringify({ note: 'Closed in UI' }) });
  if (outFail(r)) return;
  toast('Wait closed');
  loadWaits();
  if (typeof uiRefreshFleetStatus === 'function') uiRefreshFleetStatus();
}

async function emitWaitEventUI() {
  const event_kind = (el('we-kind')?.value || '').trim();
  const match_key = (el('we-key')?.value || '').trim();
  if (!event_kind) { toast('Event kind required (e.g. webhook, custom)'); return; }
  const payload_json = (el('we-payload')?.value || '').trim() || '{}';
  const r = await api('/api/waits/emit', { method: 'POST', body: JSON.stringify({ event_kind, match_key, payload_json }) });
  if (outFail(r)) return;
  toast(`Emitted ${event_kind}:${match_key || '*'} — woke ${r.woken_count || 0} wait(s)`);
  if (el('we-key')) el('we-key').value = '';
  loadWaits();
  if (typeof uiRefreshFleetStatus === 'function') uiRefreshFleetStatus();
}

// Living page updates from the shared event stream.
// Many changes during a source's refresh window require just one read.
function rkPageSignal(version) {
  if (version && version === RK.pageVersion) return;
  RK.pageVersion = version || '';
  if (!rkPageVisible() || RK.pageTimer) return;
  const sources = _rkJson(RK.curPage.live_sources_json, []);
  if (!Array.isArray(sources) || !sources.length) return;
  const minSecs = Math.max(15, Math.min(...sources.map(s => Number(s.refresh_secs) || 60)));
  const delay = Math.max(0, RK.pageReadAt + minSecs * 1000 - Date.now());
  RK.pageTimer = setTimeout(() => {
    RK.pageTimer = null;
    if (rkPageVisible()) rkRefreshPageLive(true);
  }, delay);
}

async function rkRefreshPageLive(silent) {
  const page = RK.curPage;
  if (!page) return;
  clearTimeout(RK.pageTimer);
  RK.pageTimer = null;
  const read = ++RK.pageRead;
  RK.pageReadAt = Date.now();
  const r = await api(`/api/pages/${encodeURIComponent(page.id)}/refresh`).catch(() => null);
  if (RK.curPage !== page || read !== RK.pageRead) return;
  const slot = _rkEl('rk-pg-live');
  if (!r?.ok || r.error || r.page_id !== page.id || r.rev_num !== page.rev_num) {
    const msg = r?.ok && !r.error ? 'Page changed. Reopen it for the latest revision.' : 'Refresh failed. Showing the last saved data.';
    if (slot) slot.innerHTML = '<div class="rk-page-banner">' + msg + '</div>' + rkRenderLiveSources();
    if (!silent) _rkToast(msg);
    return;
  }
  const previous = new Map((RK.pageRefresh?.sources || []).map(s => [s.id, s]));
  r.sources = (r.sources || []).map(s => {
    const prior = previous.get(s.id);
    return !s.ok && prior?.ok ? { ...prior, stale: true, error: s.error } : s;
  });
  RK.pageRefresh = r;
  // Leave notes, record forms and the selected historical revision untouched.
  if (slot) slot.innerHTML = rkRenderLiveSources();
  if (!silent) _rkToast(r.used_fallback ? 'Showing the last available data' : 'Live sources refreshed');
}
