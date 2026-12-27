// Skills: list, read, create, revise, switch on/off and uninstall SKILL.md files.
// Agents do the same by MCP (create_skill, revise_skill, set_skill_enabled, uninstall_skill).

const SK = { sel: '', isNew: false, wired: false };

function skFail(r) { if (!r || r.ok === false || r.error) { toast((r && r.error) || 'Request failed'); return true; } return false; }

function skRow(s) {
  const on = s.enabled !== false;
  return `<div class="card sk-row${s.id === SK.sel && !SK.isNew ? ' sel' : ''}" data-id="${esc(s.id)}"><div class="row sp"><strong>${esc(s.name)}</strong><div class="row"><span class="badge ${on ? 'ok' : 'wr'}">${on ? 'on' : 'off'}</span><span class="badge in">${esc(s.scope)}</span></div></div><div class="muted">${esc(s.description || 'No description')}</div></div>`;
}

function skWire() {
  if (SK.wired) return;
  SK.wired = true;
  el('sk-list').addEventListener('click', (e) => {
    const row = e.target.closest('.sk-row');
    const s = row && (S.skills || []).find((x) => x.id === row.dataset.id);
    if (s) { skShow(s); skPaintList(); }
  });
}

function skPaintList() {
  const list = S.skills || [];
  el('sk-list').innerHTML = list.length ? list.map(skRow).join('') : '<div class="card muted">No skills yet. Press + New skill, or ask an agent to save a workflow with create_skill.</div>';
}

async function loadSkills(refresh) {
  skWire();
  // The open skill's body loads in parallel with the list.
  const want = SK.isNew ? '' : SK.sel;
  const [r, pre] = await Promise.all([api('/api/skills?heads=1' + (refresh ? '&refresh=1' : '')), want ? api(`/api/skills/${encodeURIComponent(want)}`) : null]);
  S.skills = Array.isArray(r) ? r : [];
  el('b-skl').textContent = S.skills.length;
  if (!SK.isNew) {
    const cur = S.skills.find((s) => s.id === SK.sel) || S.skills[0];
    if (cur) skShow(cur, pre && pre.id === cur.id ? pre : null); else newSkill();
  }
  skPaintList();
}

function skForm(s, isNew) {
  SK.isNew = isNew; SK.sel = isNew ? '' : s.id; el('sk-body').disabled = false;
  el('sk-title').textContent = isNew ? 'New skill' : s.name;
  el('sk-scope').textContent = isNew ? 'global' : s.scope;
  el('sk-nm').value = isNew ? '' : s.name; el('sk-nm').readOnly = !isNew;
  el('sk-desc').value = isNew ? '' : (s.description || '');
  el('sk-body').value = isNew ? '' : (s.body || '');
  el('sk-path').textContent = isNew ? 'Saved to the global skills folder. Every agent gets it from its next turn.' : s.source_path;
  const on = !isNew && s.enabled !== false;
  el('sk-tog').style.display = isNew ? 'none' : '';
  el('sk-tog').textContent = on ? 'Turn off' : 'Turn on';
  el('sk-del').style.display = isNew || s.scope === 'repo' ? 'none' : '';
}

// The list carries heads only; the body loads when a skill is opened.
async function skShow(s, ready) {
  skForm(s, false);
  const b = el('sk-body'); b.value = ''; b.disabled = true; b.placeholder = 'Loading…';
  const full = ready || await api(`/api/skills/${encodeURIComponent(s.id)}`);
  if (SK.isNew || SK.sel !== s.id) return;
  b.disabled = false; b.placeholder = 'Markdown steps the agent follows';
  if (!skFail(full)) b.value = full.body || '';
}
function newSkill() { skForm({}, true); skPaintList(); el('sk-nm').focus(); }

async function saveSkill() {
  if (el('sk-body').disabled) return toast('Still loading the skill');
  const body = { name: el('sk-nm').value.trim(), description: el('sk-desc').value.trim(), body: el('sk-body').value };
  const url = SK.isNew ? '/api/skills' : `/api/skills/${encodeURIComponent(SK.sel)}/save`;
  const r = await api(url, { method: 'POST', body: JSON.stringify(body) });
  if (skFail(r)) return;
  toast(SK.isNew ? `Skill ${r.name} created` : `Skill ${r.name} saved`);
  SK.isNew = false; SK.sel = r.id; loadSkills();
}

async function toggleSkill() {
  const s = (S.skills || []).find((x) => x.id === SK.sel); if (!s) return;
  const on = s.enabled === false;
  const r = await api(`/api/skills/${encodeURIComponent(s.id)}/enabled`, { method: 'POST', body: JSON.stringify({ enabled: on }) });
  if (skFail(r)) return;
  toast(on ? `${s.name} is on` : `${s.name} is off for every agent`); loadSkills();
}

async function delSkill() {
  const s = (S.skills || []).find((x) => x.id === SK.sel); if (!s) return;
  if (!confirm(`Uninstall the skill ${s.name}? Its folder is deleted.`)) return;
  const r = await api(`/api/skills/${encodeURIComponent(s.id)}/delete`, { method: 'POST', body: '{}' });
  if (skFail(r)) return;
  toast(`Skill ${s.name} removed`); SK.sel = ''; loadSkills();
}
