// File library: every upload and agent file from every chat, sorted into folders.
// Needs app.js (el, esc, ja, api, toast, showModal, closeModal, fmtBytes, attIcon, go, openThread).
const LIB = { folder: '*', q: '', data: null, sel: new Set(), prev: '', qt: 0, sig: '', wired: false };
const LIB_TEXT_RE = /^text\/|json|xml|yaml|csv|javascript|x-sh|sql|toml/;
const LIB_TEXT_EXT = /\.(txt|md|csv|tsv|json|jsonl|ya?ml|toml|xml|html|css|js|ts|tsx|py|sh|sql|log|ini|blood|go|rs|c|h)$/i;
const LIB_PREVIEW_BYTES = 8192;
const libRaw = (id) => '/api/attachments/' + encodeURIComponent(id);
const libIsImg = (m) => /^image\/(png|jpeg|gif|webp)$/.test(m || '');
const libIsText = (it) => LIB_TEXT_RE.test(it.mime_type || '') || LIB_TEXT_EXT.test(it.filename || '');

async function loadLibrary() {
  const qs = new URLSearchParams({ limit: '300' });
  if (LIB.q) qs.set('q', LIB.q);
  if (LIB.folder !== '*') qs.set('folder', LIB.folder);
  const d = await api('/api/library?' + qs);
  if (!d || !Array.isArray(d.items)) { el('lib-grid').innerHTML = `<div class="muted">${esc(d?.error || 'Library unavailable')}</div>`; return; }
  LIB.data = d; el('b-lib').textContent = d.total; libWire();
  const shown = new Set(d.items.map((i) => i.id));
  for (const id of [...LIB.sel]) if (!shown.has(id)) LIB.sel.delete(id);
  renderLibFolders(); renderLibGrid();
}

function libFolderRow(key, label, count, named) {
  const on = LIB.folder === key ? ' on' : '';
  const tools = named ? `<span class="lib-tools"><button class="sm" title="Rename" onclick="event.stopPropagation();libRename(${ja(key)})">✎</button><button class="sm" title="Delete folder (files go to Unsorted)" onclick="event.stopPropagation();libDelete(${ja(key)})">×</button></span>` : '';
  const drop = key === '*' ? '' : ` ondragover="event.preventDefault();this.classList.add('drop')" ondragleave="this.classList.remove('drop')" ondrop="libDrop(event,${ja(key)})"`;
  return `<div class="lib-f${on}" onclick="libOpen(${ja(key)})"${drop}><span class="lib-fn">${esc(label)}</span><span class="badge">${count}</span>${tools}</div>`;
}

function renderLibFolders() {
  const d = LIB.data;
  const rows = [libFolderRow('*', 'All files', d.total, false), libFolderRow('', 'Unsorted', d.unsorted, false)];
  for (const f of d.folders) rows.push(libFolderRow(f.name, '📁 ' + f.name, f.count, true));
  el('lib-folders').innerHTML = rows.join('');
  const opts = ['<option value="">Move to…</option>', '<option value="u">Unsorted</option>'];
  for (const f of d.folders) opts.push(`<option value="f:${esc(f.name)}">${esc(f.name)}</option>`);
  opts.push('<option value="n">+ New folder…</option>');
  el('lib-move').innerHTML = opts.join('');
}

function libCard(it) {
  const pic = libIsImg(it.mime_type) ? `<img loading="lazy" src="${libRaw(it.id)}" alt="">` : `<span class="lib-ic">${attIcon(it.mime_type || '')}</span>`;
  const sel = LIB.sel.has(it.id) ? ' sel' : '', cur = LIB.prev === it.id ? ' cur' : '';
  const who = it.from_agent ? 'agent' : 'you';
  const where = it.folder ? '📁 ' + esc(it.folder) : 'Unsorted';
  return `<div class="lib-card${sel}${cur}" draggable="true" data-id="${esc(it.id)}">
<input type="checkbox" ${sel ? 'checked' : ''} title="Select">
<div class="lib-pic">${pic}</div><div class="lib-nm" title="${esc(it.filename)}">${esc(it.filename)}</div>
<div class="muted lib-meta">${fmtBytes(it.size_bytes || 0)} · ${who} · ${new Date(it.created_ms).toLocaleDateString()}</div><div class="muted lib-meta">${where}</div></div>`;
}

const libSig = () => LIB.folder + '|' + LIB.q + '|' + LIB.prev + '|' + [...LIB.sel].join(',') + '|' + LIB.data.items.map((i) => i.id + i.folder).join(',');
function libHeader() {
  const n = LIB.data.items.length;
  el('lib-count').textContent = `${n} file${n === 1 ? '' : 's'}${LIB.sel.size ? ` · ${LIB.sel.size} selected` : ''}`;
  el('lib-move').style.display = LIB.sel.size ? '' : 'none';
}
// Cards carry only data-id; one listener per event on the grid serves all of them.
function libWire() {
  if (LIB.wired) return;
  LIB.wired = true;
  const g = el('lib-grid'), idOf = (e) => e.target.closest('.lib-card')?.dataset.id;
  g.addEventListener('click', (e) => { const id = idOf(e); if (!id) return; e.target.tagName === 'INPUT' ? libToggle(id) : libPreview(id); });
  g.addEventListener('dragstart', (e) => { const id = idOf(e); if (id) libDrag(e, id); });
}
const libCardEl = (id) => [...el('lib-grid').children].find((c) => c.dataset.id === id);
// Changes one card in place instead of redrawing the grid, then records the new state.
function libMark(id, cls, on) {
  const c = id && libCardEl(id);
  if (c) { c.classList.toggle(cls, on); if (cls === 'sel') c.querySelector('input').checked = on; }
}

function renderLibGrid() {
  const items = LIB.data.items, sig = libSig();
  libHeader();
  if (sig === LIB.sig) return;
  LIB.sig = sig;
  el('lib-grid').innerHTML = items.length ? items.map(libCard).join('') : `<div class="muted">${LIB.q ? 'No files match.' : 'No files here yet. Files you or your agents attach in chats show up here.'}</div>`;
}

function libOpen(folder) { LIB.folder = folder; LIB.sel.clear(); loadLibrary(); }
function libSearch(v) { clearTimeout(LIB.qt); LIB.qt = setTimeout(() => { LIB.q = v.trim(); loadLibrary(); }, 200); }
function libToggle(id) {
  const on = !LIB.sel.has(id);
  on ? LIB.sel.add(id) : LIB.sel.delete(id);
  libMark(id, 'sel', on); libHeader(); LIB.sig = libSig();
}
function libDrag(ev, id) {
  const ids = LIB.sel.has(id) ? [...LIB.sel] : [id];
  ev.dataTransfer.setData('text/x-bb-files', JSON.stringify(ids)); ev.dataTransfer.effectAllowed = 'move';
}
function libDrop(ev, folder) {
  ev.preventDefault(); ev.currentTarget.classList.remove('drop');
  let ids = []; try { ids = JSON.parse(ev.dataTransfer.getData('text/x-bb-files') || '[]'); } catch {}
  if (ids.length) libMove(ids, folder);
}

async function libPost(path, body) {
  const r = await api(path, { method: 'POST', body: JSON.stringify(body) });
  if (!r || r.ok === false || r.error) { toast(r?.error || 'Library update failed'); return null; }
  return r;
}
async function libMove(ids, folder) {
  const r = await libPost('/api/library/move', { ids, folder });
  if (!r) return;
  toast(`Moved ${r.moved} file${r.moved === 1 ? '' : 's'} to ${folder || 'Unsorted'}`);
  LIB.sel.clear(); loadLibrary();
}
// Move menu values: u = Unsorted, n = new folder, f:<name> = that folder.
function libMoveSel(v) {
  el('lib-move').value = '';
  if (!v || !LIB.sel.size) return;
  if (v === 'n') return libAskName('New folder for the selected files', '', (n) => libMove([...LIB.sel], n));
  libMove([...LIB.sel], v === 'u' ? '' : v.slice(2));
}

function libAskName(title, value, done) {
  showModal(`<h3>${esc(title)}</h3><input id="lib-name" maxlength="60" placeholder="Folder name" value="${esc(value)}"><div class="row sp"><button onclick="closeModal()">Cancel</button><button class="pri" id="lib-ok">Save</button></div>`);
  const inp = el('lib-name'), ok = () => { const n = inp.value.trim(); if (!n) return toast('Type a folder name'); closeModal(); done(n); };
  el('lib-ok').onclick = ok; inp.onkeydown = (e) => { if (e.key === 'Enter') ok(); }; inp.focus(); inp.select();
}
function libNewFolder() {
  libAskName('New folder', '', async (name) => { if (await libPost('/api/library/folders', { name })) { LIB.folder = name; loadLibrary(); } });
}
function libRename(name) {
  libAskName(`Rename ${name}`, name, async (to) => {
    const r = await libPost('/api/library/folders/rename', { name, to });
    if (r) { if (LIB.folder === name) LIB.folder = r.folder; loadLibrary(); }
  });
}
function libDelete(name) {
  showModal(`<h3>Delete folder ${esc(name)}?</h3><div class="muted">Its files stay in the library and move to Unsorted.</div><div class="row sp"><button onclick="closeModal()">Cancel</button><button class="bad" id="lib-del">Delete folder</button></div>`);
  el('lib-del').onclick = async () => {
    closeModal();
    if (await libPost('/api/library/folders/delete', { name })) { if (LIB.folder === name) LIB.folder = '*'; loadLibrary(); }
  };
}

// Reads only the first bytes of a text file, so a big log never loads whole.
async function libHead(id) {
  const r = await fetch(libRaw(id));
  if (!r.ok || !r.body) return '';
  const rd = r.body.getReader(), parts = [];
  let n = 0;
  while (n < LIB_PREVIEW_BYTES) { const { value, done } = await rd.read(); if (done) break; parts.push(value); n += value.length; }
  rd.cancel().catch(() => {});
  const buf = new Uint8Array(Math.min(n, LIB_PREVIEW_BYTES)); let o = 0;
  for (const p of parts) { const take = Math.min(p.length, buf.length - o); buf.set(p.subarray(0, take), o); o += take; if (o >= buf.length) break; }
  return new TextDecoder().decode(buf);
}

async function libPreview(id) {
  const it = LIB.data?.items.find((i) => i.id === id); if (!it) return;
  libMark(LIB.prev, 'cur', false); LIB.prev = id; libMark(id, 'cur', true); LIB.sig = libSig();
  const chat = it.thread_id ? `<button class="sm" onclick="libChat(${ja(it.thread_id)})">Open chat${it.thread_title ? ': ' + esc(it.thread_title) : ''}</button>` : '';
  const head = `<h3><span class="lib-nm">${esc(it.filename)}</span><span class="badge">${esc(it.mime_type || 'file')}</span></h3>
<div class="row"><a class="btn sm" href="${libRaw(it.id)}" download="${esc(it.filename)}">Download</a><a class="btn sm" href="${libRaw(it.id)}" target="_blank" rel="noopener">Open</a>${chat}</div>
<div class="muted">${fmtBytes(it.size_bytes || 0)} · from ${it.from_agent ? 'an agent' : 'you'} · ${new Date(it.created_ms).toLocaleString()}</div>`;
  const box = el('lib-prev');
  if (libIsImg(it.mime_type)) { box.innerHTML = head + `<img class="lib-big" src="${libRaw(it.id)}" alt="">`; return; }
  if (!libIsText(it)) { box.innerHTML = head + '<div class="muted">No preview for this type. Use Open or Download.</div>'; return; }
  box.innerHTML = head + '<pre class="code lib-txt">Loading…</pre>';
  const txt = await libHead(it.id);
  if (LIB.prev !== id) return;
  const more = (it.size_bytes || 0) > LIB_PREVIEW_BYTES ? '\n…' : '';
  box.querySelector('.lib-txt').textContent = txt + more;
}
function libChat(tid) { go('chat'); openThread(tid); }
