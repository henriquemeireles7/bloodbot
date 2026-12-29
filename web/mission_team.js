// BloodBot getzenyOS — Tab 3: Team 3-Tier Hierarchy & Routing Config (/api/team)
'use strict';

const MT = {
  cfg: null,
  stats: null,
  repoCounts: {},
  dirty: false,
};

const MT_MODELS = ['astra-6.3', 'opus-5.5', 'neon-4', 'sonnet-5.6'];
const MT_PILLARS = ['value', 'margins', 'distribution', 'orchestrator'];
const MT_NODES = ['mac-henry', 'cloud-vps', 'openbot-main'];

async function mtLoadTeam() {
  const host = el('v-team');
  if (!host) return;
  const [cfg, stats, cards] = await Promise.all([
    api('/api/team'),
    api('/api/board/stats').catch(() => null),
    api('/api/board/cards').catch(() => []),
  ]);
  if (cfg && typeof cfg === 'object' && cfg.ok !== false) MT.cfg = cfg;
  MT.stats = stats;
  const counts = {};
  if (Array.isArray(cards)) {
    for (const c of cards) {
      if (c.repo && c.status !== 'done') counts[c.repo] = (counts[c.repo] || 0) + 1;
    }
  }
  MT.repoCounts = counts;
  MT.dirty = false;
  mtRender();
}

function mtLiveSlotsFor(nodeId) {
  const list = (MT.stats && MT.stats.by_node) || [];
  const hit = list.find((n) => n.worker_node === nodeId);
  return hit ? Number(hit.active || 0) : 0;
}

function mtEffectiveModel(rule) {
  const fbOn = !!(MT.cfg && MT.cfg.opus_fallback_enabled);
  const mac = ((MT.cfg && MT.cfg.machines) || []).find((m) => m.id === 'mac-henry');
  const macDown = mac && mac.status !== 'online';
  if (fbOn && (rule.preferred_node === 'mac-henry' || macDown && rule.primary_model === 'astra-6.3')) {
    return `${(MT.cfg && MT.cfg.fallback_model) || 'opus-5.5'} (fallback)`;
  }
  return rule.primary_model || 'opus-5.5';
}

function mtRenderOrchestrator(list) {
  return (list || []).map((o) => `
    <div class="tm-card">
      <div class="row sp">
        <span class="tm-card-title">${esc(o.name)}</span>
        <span class="kb-pill m-model">${esc(o.model || 'opus-5.5')}</span>
      </div>
      <div class="muted" style="font-size:12px;font-weight:600">${esc(o.role || '')}</div>
      <div class="muted" style="font-size:12px">${esc(o.scope || '')}</div>
    </div>
  `).join('');
}

function mtRenderPillars(p) {
  const val = (p && p.value) || { repos: [] };
  const dist = (p && p.distribution) || { niches: [] };
  const mrg = (p && p.margins) || { sub_goals: [] };
  return `
    <div class="tm-card">
      <div class="row sp"><span class="tm-card-title">Value · Repos</span><span class="badge in">${(val.repos || []).length} repos</span></div>
      <div class="tm-chips">
        ${(val.repos || []).map((r) => {
          const n = MT.repoCounts[r] || 0;
          return `<span class="tm-chip">${esc(r)}${n > 0 ? ` <span class="badge ok">${n}</span>` : ''}</span>`;
        }).join('')}
      </div>
    </div>
    <div class="tm-card">
      <div class="row sp"><span class="tm-card-title">Distribution · Niches</span><span class="badge wr">${(dist.niches || []).length} niches</span></div>
      <div class="tm-chips">
        ${(dist.niches || []).map((n) => `<span class="tm-chip">${esc(n)}</span>`).join('')}
      </div>
    </div>
    <div class="tm-card">
      <div class="row sp"><span class="tm-card-title">Margins · 8 Sub-Goals</span><span class="badge ok">${(mrg.sub_goals || []).length} goals</span></div>
      <ol class="tm-goals">
        ${(mrg.sub_goals || []).map((g, i) => `<li><span class="tm-goal-num">${i + 1}</span><span>${esc(g)}</span></li>`).join('')}
      </ol>
    </div>
  `;
}

function mtRenderMachines(machines) {
  return (machines || []).map((m, idx) => {
    const live = mtLiveSlotsFor(m.id);
    const used = Math.max(live, Number(m.active_slots || 0));
    const max = Math.max(1, Number(m.max_slots || 4));
    const pct = Math.min(100, Math.round((used / max) * 100));
    const badgeCls = m.status === 'online' ? 'ok' : m.status === 'signing-in' ? 'wr' : 'red';
    return `<div class="tm-card">
      <div class="row sp">
        <span class="tm-card-title">${esc(m.name)}</span>
        <button class="xs" onclick="mtCycleMachineStatus(${idx})" title="Click to toggle machine status"><span class="badge ${badgeCls}">${esc(m.status)}</span></button>
      </div>
      <div class="muted" style="font-size:12px">${esc(m.role || '')}</div>
      <div class="row sp" style="font-size:11.5px">
        <span class="mono">Slots: <strong>${used}/${max}</strong>${live > 0 ? ` (${live} live)` : ''}</span>
        <span class="mono muted">${esc(m.id)}</span>
      </div>
      <div class="tm-slot-bar"><div class="tm-slot-fill" style="width:${pct}%"></div></div>
      <div class="tm-chips">${(m.models || []).map((mod) => `<span class="kb-pill m-model">${esc(mod)}</span>`).join('')}</div>
      <div class="muted" style="font-size:11.5px">${esc(m.notes || '')}</div>
    </div>`;
  }).join('');
}

function mtRenderRoutingRows(rules) {
  return (rules || []).map((r, i) => {
    const eff = mtEffectiveModel(r);
    const isFb = eff.includes('(fallback)');
    return `<tr>
      <td><select onchange="mtUpdateRule(${i},'pillar',this.value)">${MT_PILLARS.map((p) => `<option value="${p}"${r.pillar === p ? ' selected' : ''}>${p}</option>`).join('')}</select></td>
      <td><input value="${esc(r.task_kind || '')}" onchange="mtUpdateRule(${i},'task_kind',this.value)"></td>
      <td><select onchange="mtUpdateRule(${i},'primary_model',this.value)">${MT_MODELS.map((m) => `<option value="${m}"${r.primary_model === m ? ' selected' : ''}>${m}</option>`).join('')}</select></td>
      <td><select onchange="mtUpdateRule(${i},'fallback_model',this.value)">${MT_MODELS.map((m) => `<option value="${m}"${r.fallback_model === m ? ' selected' : ''}>${m}</option>`).join('')}</select></td>
      <td><select onchange="mtUpdateRule(${i},'preferred_node',this.value)">${MT_NODES.map((n) => `<option value="${n}"${r.preferred_node === n ? ' selected' : ''}>${n}</option>`).join('')}</select></td>
      <td><span class="badge ${isFb ? 'wr' : 'ok'}">${esc(eff)}</span></td>
      <td><input class="tm-num" type="number" value="${Number(r.max_tokens || 120000)}" data-rule-idx="${i}" data-rule-field="max_tokens" onchange="mtUpdateRuleNum(this)"></td>
      <td><input class="tm-num" type="number" value="${Number(r.max_loc || 500)}" data-rule-idx="${i}" data-rule-field="max_loc" onchange="mtUpdateRuleNum(this)"></td>
      <td><button class="xs bad" onclick="mtRemoveRule(${i})" title="Remove rule">×</button></td>
    </tr>`;
  }).join('');
}

function mtRender() {
  const host = el('v-team');
  const cfg = MT.cfg;
  if (!host || !cfg) return;
  const fbOn = !!cfg.opus_fallback_enabled;
  host.innerHTML = `
    <div class="tm-hdr">
      <div class="kb-title-wrap">
        <h2>Team &amp; Routing</h2>
        <span class="badge in">3-tier getzenyOS</span>
        ${MT.dirty ? '<span class="badge wr">Unsaved changes</span>' : '<span class="badge ok">Synced to SQLite</span>'}
      </div>
      <div class="row">
        <button class="sm" onclick="mtOpenJsonModal()">Edit JSON</button>
        <button class="sm" onclick="mtLoadTeam()">↻ Refresh</button>
        <button class="sm pri" onclick="mtSaveTeam()">Save Team Config</button>
      </div>
    </div>

    <div class="tm-fallback-bar${fbOn ? ' active' : ''}">
      <div class="col" style="gap:2px">
        <strong>Opus 5.5 Fallback Override ${fbOn ? '(ACTIVE)' : '(OFF)'}</strong>
        <span class="muted">${esc(cfg.fallback_note || 'Route Mac-Henry / Astra 6.3 workloads to Opus 5.5 while Mac-Henry signs in')}</span>
      </div>
      <label class="row" style="cursor:pointer;font-weight:600">
        <span class="mono">${fbOn ? 'ON → opus-5.5' : 'OFF'}</span>
        <label class="switch"><input type="checkbox" id="tm-fb-toggle"${fbOn ? ' checked' : ''} onchange="mtToggleFallback(this.checked)"><span class="switch-track"></span></label>
      </label>
    </div>

    <section class="tm-tier">
      <div class="tm-tier-hdr">
        <span class="tm-tier-tag">Tier 1 · Orchestrator</span>
        <span class="muted">Superadmin + 3 Pillar Leads</span>
      </div>
      <div class="tm-orch-grid">${mtRenderOrchestrator(cfg.orchestrator)}</div>
    </section>

    <div class="tm-arrow">↓ routes into pillars</div>

    <section class="tm-tier">
      <div class="tm-tier-hdr">
        <span class="tm-tier-tag">Tier 2 · Pillars</span>
        <span class="muted">Value repos · Distribution niches · Margins 8 sub-goals</span>
      </div>
      <div class="tm-pillar-grid">${mtRenderPillars(cfg.pillars)}</div>
    </section>

    <div class="tm-arrow">↓ executed by stateless worker pool</div>

    <section class="tm-tier">
      <div class="tm-tier-hdr">
        <span class="tm-tier-tag">Tier 3 · Stateless Worker Pool</span>
        <span class="muted">Click status pill to toggle online / signing-in / offline</span>
      </div>
      <div class="tm-node-grid">${mtRenderMachines(cfg.machines)}</div>
      <div class="row sp" style="margin-top:6px">
        <span class="tm-tier-tag">Model Routing Table (GET/PUT /api/team)</span>
        <button class="xs" onclick="mtAddRule()">+ Add Routing Rule</button>
      </div>
      <div class="tm-tbl-wrap">
        <table class="tm-tbl">
          <thead><tr><th>Pillar</th><th>Task Kind</th><th>Primary</th><th>Fallback</th><th>Node</th><th>Effective</th><th>Max Tok</th><th>Max LOC</th><th></th></tr></thead>
          <tbody>${mtRenderRoutingRows(cfg.routing_rules)}</tbody>
        </table>
      </div>
    </section>
  `;
}

async function mtSaveTeam(quiet) {
  if (!MT.cfg) return;
  const r = await api('/api/team', { method: 'PUT', body: JSON.stringify(MT.cfg) });
  if (r && r.ok === false) { toast(r.error || 'Failed to save team config'); return; }
  MT.cfg = r;
  MT.dirty = false;
  mtRender();
  if (!quiet) toast('Team routing saved');
}

async function mtToggleFallback(enabled) {
  if (!MT.cfg) return;
  MT.cfg.opus_fallback_enabled = !!enabled;
  await mtSaveTeam(false);
}

async function mtCycleMachineStatus(idx) {
  const m = MT.cfg?.machines?.[idx];
  if (!m) return;
  const order = ['online', 'signing-in', 'offline'];
  m.status = order[(order.indexOf(m.status) + 1) % order.length];
  await mtSaveTeam(false);
}

function mtUpdateRule(idx, field, val) {
  if (!MT.cfg?.routing_rules?.[idx]) return;
  MT.cfg.routing_rules[idx][field] = val;
  MT.dirty = true;
  mtRender();
}

function mtUpdateRuleNum(inp) {
  mtUpdateRule(Number(inp.dataset.ruleIdx), inp.dataset.ruleField, Number(inp.value || 0));
}

function mtAddRule() {
  if (!MT.cfg) return;
  MT.cfg.routing_rules = MT.cfg.routing_rules || [];
  MT.cfg.routing_rules.push({
    pillar: 'value', task_kind: 'feature', primary_model: 'opus-5.5',
    fallback_model: 'sonnet-5.6', preferred_node: 'cloud-vps', max_tokens: 120000, max_loc: 500,
  });
  MT.dirty = true;
  mtRender();
}

function mtRemoveRule(idx) {
  if (!MT.cfg?.routing_rules) return;
  MT.cfg.routing_rules.splice(idx, 1);
  MT.dirty = true;
  mtRender();
}

function mtOpenJsonModal() {
  showModal(`
    <h3>Team Config JSON (PUT /api/team)</h3>
    <div class="muted">Direct 1-call JSON document shared by UI and AI agents.</div>
    <textarea id="tm-raw-json" style="min-height:320px;font-family:var(--mono);font-size:12px">${esc(JSON.stringify(MT.cfg || {}, null, 2))}</textarea>
    <div class="row sp">
      <button onclick="closeModal()">Cancel</button>
      <button class="pri" onclick="mtSaveRawJson()">Save JSON</button>
    </div>
  `);
}

async function mtSaveRawJson() {
  const raw = el('tm-raw-json').value.trim();
  try { JSON.parse(raw); } catch { toast('Invalid JSON syntax'); return; }
  const r = await api('/api/team', { method: 'PUT', body: raw });
  if (r && r.ok === false) { toast(r.error || 'Server rejected JSON'); return; }
  MT.cfg = r;
  MT.dirty = false;
  closeModal();
  mtRender();
  toast('Team JSON saved');
}

window.mtLoadTeam = mtLoadTeam;
