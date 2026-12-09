/* DXP back-office console (reference implementation). Vanilla JS, talks to /api/console/v1. */
const API = '/api/console/v1';
const { h } = DXP;
DXP.injectCss();
const S = { token: sessionStorage.getItem('dxp.staff'), user: JSON.parse(sessionStorage.getItem('dxp.user') || 'null'), view: 'dashboard', widgets: [] };
const root = document.getElementById('root');
const ICON_NAMES = ['home', 'send', 'swap', 'card', 'receipt', 'wallet', 'user', 'logout', 'bolt', 'gift', 'info', 'lock', 'chart', 'phone', 'star'];

async function api(path, opts = {}) {
  const r = await fetch(API + path, { ...opts, headers: { 'content-type': 'application/json', ...(S.token ? { authorization: 'Bearer ' + S.token } : {}) }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) { logout(); throw new Error('Please log in'); }
  if (!r.ok) { const e = new Error((j.error && j.error.message) || 'Request failed'); e.details = j.error && j.error.details; throw e; }
  return j;
}
function toast(m) { let t = document.querySelector('.toast'); if (!t) { t = h('div', { class: 'toast' }); document.body.append(t); } t.textContent = m; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 3200); }
const has = (...roles) => S.user && roles.some(r => S.user.roles.includes(r));
const fmt = (ts) => ts ? new Date(ts).toLocaleString() : '';
const tag = (txt, kind = '') => h('span', { class: 'tag ' + kind }, txt);
const statusTag = (s) => tag(s, { PUBLISHED: 'ok', SUCCEEDED: 'ok', ACTIVE: 'ok', PENDING: 'warn', SUBMITTED: 'warn', REJECTED: 'bad', FAILED: 'bad', LOCKED: 'bad' }[s] || 'grey');

// ---------------- auth ----------------
function loginView(err) {
  const u = h('input', { value: 'maker' }), p = h('input', { type: 'password', value: 'maker123' });
  const go = async () => {
    try { const r = await api('/auth/login', { method: 'POST', body: { username: u.value, password: p.value } }); S.token = r.token; S.user = r.user; sessionStorage.setItem('dxp.staff', r.token); sessionStorage.setItem('dxp.user', JSON.stringify(r.user)); boot(); }
    catch (e) { loginView(e.message); }
  };
  p.addEventListener('keydown', e => e.key === 'Enter' && go());
  root.replaceChildren(h('div', { class: 'login card' }, h('h1', {}, 'DXP Console'), h('p', { class: 'sub' }, 'Digital banking experience platform'),
    h('label', { class: 'f' }, 'Username', u), h('label', { class: 'f' }, 'Password', p), err ? h('div', { class: 'err' }, err) : null,
    h('button', { class: 'btn pri', onclick: go }, 'Sign in'),
    h('p', { class: 'muted', style: { fontSize: '12px', marginTop: '14px' } }, 'Demo: maker / maker123 (designer, maker) · checker / checker123 (approver) · admin / admin123')));
}
function logout() { S.token = null; S.user = null; sessionStorage.clear(); loginView(); }

// ---------------- shell ----------------
const NAV = [
  ['Operate', [['dashboard', 'Dashboard'], ['insights', 'Answers insights'], ['customers', 'Customers & 360']]],
  ['Experience Studio', [['screens', 'Screens'], ['journeys', 'Journeys'], ['themes', 'Branding & themes'], ['segments', 'Segments & menus'], ['widgets', 'Widget registry']]],
  ['Govern', [['releases', 'Releases'], ['entitlements', 'Entitlements'], ['access', 'Staff & audit']]],
];
async function boot() {
  if (!S.token) return loginView();
  try { S.widgets = await api('/widgets'); } catch { return; }
  try { S.flutter = (await (await fetch('/flutter-status')).json()).flutterWeb; } catch { S.flutter = false; }
  go(S.view);
}
function shell(content) {
  root.replaceChildren(h('div', { class: 'app' },
    h('nav', { class: 'side' }, h('div', { class: 'brand' }, 'DXP Console', h('small', {}, 'Bank One · reference build')),
      NAV.map(([g, items]) => [h('div', { class: 'grp' }, g), items.map(([k, l]) => h('button', { class: S.view === k ? 'on' : '', onclick: () => go(k) }, l))]),
      h('div', { class: 'me' }, `${S.user.name}`, h('br'), S.user.roles.join(', '), h('br'), h('a', { href: '#', onclick: (e) => { e.preventDefault(); logout(); } }, 'Sign out'), ' · ', h('a', { href: S.flutter ? '/app/' : '/simulator/', target: '_blank' }, S.flutter ? 'Web app (Flutter)' : 'Device simulator'))),
    h('main', { class: 'main' }, content)));
}
async function go(view, arg) {
  S.view = view;
  shell(h('div', { class: 'muted' }, 'Loading…'));
  try { shell(await VIEWS[view](arg)); } catch (e) { shell(h('div', { class: 'err' }, e.message)); }
}

// ---------------- dashboard ----------------
async function dashboard() {
  const m = await api('/metrics/overview');
  const k = (l, v) => h('div', { class: 'card kpi' }, h('div', { class: 'v' }, v), h('div', { class: 'l' }, l));
  const tx = Object.entries(m.transactions);
  const el = h('div', {}, h('h1', {}, 'Operations dashboard'), h('p', { class: 'sub' }, `Live configuration v${m.activeConfig.configVersion} (release ${m.activeConfig.releaseNo}) · ${m.connectedDevices} device(s) connected to the live channel`),
    h('div', { class: 'grid g4' }, k('Logins (24h)', m.last24h.logins), k('Active sessions', m.activeSessions), k('Journeys completed / started', `${m.last24h.journeysCompleted} / ${m.last24h.journeysStarted}`), k('Client errors (24h)', m.last24h.errors)),
    h('div', { class: 'grid g2', style: { marginTop: '12px' } },
      h('div', { class: 'card' }, h('h2', { style: { marginTop: 0 } }, 'Transactions'), tx.length ? h('table', {}, h('tr', {}, h('th', {}, 'Type'), h('th', {}, 'Total'), h('th', {}, 'Succeeded'), h('th', {}, 'Failed'), h('th', {}, 'Value')), tx.map(([t, b]) => h('tr', {}, h('td', {}, t), h('td', {}, b.total), h('td', {}, b.succeeded), h('td', {}, b.failed), h('td', {}, DXP.money(b.amount))))) : h('p', { class: 'muted' }, 'No transactions yet.'),
        h('h2', {}, 'Config adoption (customers per version)'), Object.keys(m.configAdoption).length ? h('div', { class: 'row' }, Object.entries(m.configAdoption).map(([v, n]) => tag(`v${v}: ${n}`))) : h('p', { class: 'muted' }, 'No devices have reported yet.')),
      h('div', { class: 'card' }, h('h2', { style: { marginTop: 0 } }, 'Latest events'), h('div', { class: 'timeline' }, m.recentEvents.map(e => h('div', {}, h('span', { class: 't' }, fmt(e.ts)), h('b', {}, e.type), ' ', h('span', { class: 'muted' }, [e.customerId, e.screen, e.journey && e.journey.id].filter(Boolean).join(' · ')))))))
  );
  return el;
}

// ---------------- answers insights (CONTRACT-OBDX §5.1) ----------------
// What customers answered to a journey's declared questions (e.g. the purpose of a loan
// repayment), counted from successful journeys only. Counts, never who answered.
async function insightsView(days = 30) {
  const d = await api(`/insights/answers?days=${days}`);
  const pct = (n, t) => t ? Math.round(n * 100 / t) : 0;
  const bar = (label, n, t, muted) => h('div', { style: { margin: '8px 0' } },
    h('div', { class: 'row', style: { justifyContent: 'space-between' } }, h('span', muted ? { class: 'muted' } : {}, label), h('b', {}, `${n} · ${pct(n, t)}%`)),
    h('div', { style: { background: 'var(--line, #e5e7eb)', borderRadius: '6px', height: '10px', marginTop: '4px' } },
      h('div', { style: { width: `${pct(n, t)}%`, background: muted ? '#9ca3af' : 'var(--pri, #2563eb)', height: '10px', borderRadius: '6px' } })));
  const field = (f) => {
    const answered = f.total - f.skipped;
    const sorted = [...f.choices].sort((a, b) => b.count - a.count);
    return h('div', { class: 'card' }, h('h2', { style: { marginTop: 0 } }, f.label),
      h('p', { class: 'sub' }, `${f.total} completed journey(s) · ${answered} answered`),
      f.total ? [sorted.map(c => bar(c.name, c.count, f.total)), bar('Not answered', f.skipped, f.total, true)] : h('p', { class: 'muted' }, 'No answers in this period yet.'));
  };
  return h('div', {}, h('h1', {}, 'Answers insights'),
    h('p', { class: 'sub' }, 'What customers chose when a journey asked them a question (declared under "answers" in the journey). Successful journeys only; no customer is identified.'),
    h('div', { class: 'row', style: { marginBottom: '12px' } }, [7, 30, 90].map(n => h('button', { class: n === d.days ? 'btn pri' : 'btn', onclick: () => go('insights', n) }, `Last ${n} days`))),
    d.journeys.length ? d.journeys.map(j => h('div', { style: { marginBottom: '16px' } },
      h('h2', {}, j.title, ' ', tag(j.live ? 'live' : 'draft')),
      h('div', { class: 'grid g2' }, j.fields.map(field))))
      : h('div', { class: 'card muted' }, 'No journey asks a question yet. Add "answers" to a journey to start collecting.'));
}

// ---------------- Flutter preview (the real runtime, as an iframe) ----------------
// The Studio posts {screen, data, theme, selected, design} into the Flutter web build (?mode=preview);
// the preview posts back select / action / error messages. Same origin only.
function flutterPreview({ onSelect, onAction } = {}) {
  const frame = h('iframe', { class: 'pframe', src: '/app/?mode=preview', title: 'Flutter preview' });
  let ready = false, last = null;
  const send = (doc) => { last = doc; if (ready && frame.contentWindow) frame.contentWindow.postMessage(JSON.stringify({ type: 'dxp.preview', ...doc }), location.origin); };
  if (S.previewListener) window.removeEventListener('message', S.previewListener);
  S.previewListener = (e) => {
    if (e.origin !== location.origin || e.source !== frame.contentWindow) return;
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.type === 'dxp.preview.ready') { ready = true; if (last) send(last); }
    if (m.type === 'dxp.preview.select' && onSelect) onSelect(m.path);
    if (m.type === 'dxp.preview.action') (onAction || ((a) => toast(`Action: ${a.type} ${a.screen || a.journey || ''}`)))(m.action, m.state);
    if (m.type === 'dxp.preview.error') toast(`Preview: ${m.message}`);
  };
  window.addEventListener('message', S.previewListener);
  return { frame, send };
}

// ---------------- screens (visual builder) ----------------
const nodeAt = (rootNode, path) => path.split('.').slice(1).reduce((n, i) => n && n.children && n.children[Number(i)], rootNode);
const parentPath = (p) => p.split('.').slice(0, -1).join('.');
async function screensList() {
  const list = await api('/screens');
  const nid = h('input', { placeholder: 'new_screen_id' });
  return h('div', {}, h('h1', {}, 'Screens'), h('p', { class: 'sub' }, 'Compose screens from registered widgets. Changes are drafts until a release is approved.'),
    h('table', {}, h('tr', {}, h('th', {}, 'Screen'), h('th', {}, 'Live version'), h('th', {}, 'Draft'), h('th', {}, 'Last edit'), h('th', {})),
      list.map(s => h('tr', {}, h('td', {}, h('b', {}, s.id), ' ', h('span', { class: 'muted' }, s.title)), h('td', {}, s.liveVersion ? 'v' + s.liveVersion : tag('new', 'warn')), h('td', {}, s.hasDraftChanges ? tag('unreleased changes', 'warn') : tag('in sync', 'ok')), h('td', { class: 'muted' }, `${s.updatedBy} · ${fmt(s.updatedAt)}`), h('td', {}, h('button', { class: 'btn sm', onclick: () => go('screen', s.id) }, 'Open builder'))))),
    has('designer', 'admin') ? h('div', { class: 'row', style: { marginTop: '12px', maxWidth: '420px' } }, nid, h('button', { class: 'btn', onclick: async () => {
      const id = nid.value.trim().replace(/[^a-z0-9_]/gi, '_').toLowerCase(); if (!id) return;
      await api('/screens/' + id, { method: 'PUT', body: { json: { id, title: id, data: {}, root: { type: 'Column', props: { padding: 16, gap: 12, scroll: true }, children: [{ type: 'Text', props: { text: 'New screen', style: 'headline' } }] } } } });
      go('screen', id);
    } }, 'New screen')) : null);
}

// Grid (two columns on web, like the app's Home): its children go left, right, left …, and a "span": "full" child
// crosses both and starts a new row. A side is usually a Column holding that side's widgets.
function gridSides(grid) {
  let left = true;
  return (grid.children || []).map(c => { if (c.span === 'full') { left = true; return 'full'; } const s = left ? 'left' : 'right'; left = !left; return s; });
}
const sideColumn = () => ({ type: 'Column', props: { padding: 0, gap: 20 }, children: [] });

async function screenBuilder(id) {
  const [item, customers, screensL, journeysL] = await Promise.all([api('/screens/' + id), api('/customers'), api('/screens'), api('/journeys')]);
  const B = { json: item.draft, sel: 'root', customer: customers[0] && customers[0].id, asCustomer: false, warnings: [], dirty: false, preview: null, wide: false };
  const byType = Object.fromEntries(S.widgets.map(w => [w.type, w]));
  const el = h('div', {});
  const stage = h('div', { class: 'stage' }), insp = h('div', { class: 'insp card' }), header = h('div', {});

  async function refreshPreview() {
    try { B.preview = await api('/preview', { method: 'POST', body: { json: B.json, customerId: B.customer } }); } catch (e) { B.preview = null; toast(e.message); }
    drawStage();
  }
  let pt; const schedulePreview = () => { clearTimeout(pt); pt = setTimeout(refreshPreview, 350); };
  function changed() { B.dirty = true; drawHeader(); drawStage(); drawInspector(); schedulePreview(); }

  function drawHeader() {
    header.replaceChildren(h('div', { class: 'row' }, h('button', { class: 'btn sm', onclick: () => go('screens') }, '‹ Screens'), h('h1', { style: { margin: 0 } }, `Screen: ${id}`), item.liveVersion ? tag('live v' + item.liveVersion, 'ok') : tag('not live', 'warn'), B.dirty ? tag('unsaved', 'warn') : null, h('span', { class: 'sp' }),
      h('label', { class: 'row muted' }, 'Preview as', h('select', { style: { width: '200px' }, onchange: (e) => { B.customer = e.target.value; refreshPreview(); } }, customers.map(c => h('option', { value: c.id, selected: c.id === B.customer }, `${c.name} (${c.segment})`)))),
      h('label', { class: 'row muted' }, h('input', { type: 'checkbox', style: { width: 'auto' }, checked: B.asCustomer, onchange: (e) => { B.asCustomer = e.target.checked; drawStage(); } }), 'As customer sees it'),
      S.flutter ? h('label', { class: 'row muted', title: 'Preview at web width (two-column Grids show side by side)' }, h('input', { type: 'checkbox', style: { width: 'auto' }, checked: B.wide, onchange: (e) => { B.wide = e.target.checked; drawStage(); } }), 'Wide (web)') : null,
      has('designer', 'admin') ? h('button', { class: 'btn pri', onclick: save }, 'Save draft') : null),
    ...(B.warnings.length ? [h('div', { class: 'err' }, h('b', {}, 'Validation: '), B.warnings.join(' · '))] : []));
  }
  async function save() {
    try { const r = await api('/screens/' + id, { method: 'PUT', body: { json: B.json } }); B.warnings = r.warnings || []; B.dirty = false; drawHeader(); toast(B.warnings.length ? 'Saved with warnings' : 'Draft saved. Submit a release to publish.'); }
    catch (e) { toast(e.message); }
  }
  // Wide (web) preview: the app renders at 1100 px and is scaled down to whatever width the stage has,
  // so the whole screen (left side included) is always visible.
  function fitWide() {
    const ph = stage.querySelector('.phone'); if (!ph) return;
    const scr = ph.querySelector('.scr');
    ph.classList.toggle('wide', B.wide);
    if (!B.wide) { ph.style.width = ph.style.height = scr.style.transform = ''; return; }
    const avail = stage.clientWidth - 28 - 16;   // stage padding, phone padding
    const s = Math.max(0.1, Math.min(0.6, avail / 1100));
    scr.style.transform = `scale(${s})`;
    ph.style.width = Math.floor(1100 * s + 16) + 'px';
    ph.style.height = Math.floor(766 * s + 16) + 'px';
  }
  new ResizeObserver(() => { if (B.wide) fitWide(); }).observe(stage);
  const fp = S.flutter ? flutterPreview({ onSelect: (p) => { B.sel = p; drawInspector(); drawStage(); } }) : null;
  function drawStage() {
    if (fp) {
      if (!stage.contains(fp.frame)) stage.replaceChildren(h('div', { class: 'phone' }, h('div', { class: 'scr' }, fp.frame)), h('p', { class: 'muted', style: { fontSize: '12px' } }, 'Live preview runs the real Flutter runtime. Click an element to select it; switch on "As customer sees it" for the resolved screen.'));
      fitWide();
      if (B.preview) fp.send({ screen: B.asCustomer ? B.preview.screen : B.json, data: B.preview.data, theme: B.preview.theme, selected: B.sel, design: !B.asCustomer });
      return;
    }
    const scr = h('div', { class: 'scr dx-root' });
    if (B.preview) {
      DXP.applyTheme(scr, B.preview.theme);
      const ctx = { ...B.preview.data, state: {}, theme: B.preview.theme };
      const env = { state: {}, setState() {}, rerender() {}, act: (a) => toast(`Action: ${a.type} ${a.screen || a.journey || ''}`), design: !B.asCustomer, selected: B.sel, onSelect: (p) => { B.sel = p; drawStage(); drawInspector(); } };
      const node = B.asCustomer ? B.preview.screen.root : B.json.root;
      scr.append(h('div', { style: { padding: '14px 16px 6px', fontWeight: 600 } }, B.json.title || ''), DXP.renderNode(node, ctx, env));
    } else scr.append(h('div', { style: { padding: '40px', color: '#888' } }, 'Loading preview…'));
    stage.replaceChildren(h('div', { class: 'phone' }, scr), h('p', { class: 'muted', style: { fontSize: '12px' } }, B.asCustomer ? 'Resolved for this customer: segment and entitlement rules applied.' : 'Design mode: click any element to select it. Elements with visibility rules are still shown.'));
  }
  function addWidget(type) {
    const w = byType[type];
    const node = { type, props: {} };
    for (const [k, spec] of Object.entries(w.props)) if (spec.default !== undefined) node.props[k] = JSON.parse(JSON.stringify(spec.default));
    if (w.container) node.children = [];
    const selNode = nodeAt(B.json.root, B.sel);
    if (selNode && byType[selNode.type] && byType[selNode.type].container) { (selNode.children = selNode.children || []).push(node); B.sel = `${B.sel}.${selNode.children.length - 1}`; }
    else { const pp = parentPath(B.sel); const parent = nodeAt(B.json.root, pp); const idx = Number(B.sel.split('.').pop()); parent.children.splice(idx + 1, 0, node); B.sel = `${pp}.${idx + 1}`; }
    changed();
  }
  function move(delta) {
    if (B.sel === 'root') return; const pp = parentPath(B.sel); const parent = nodeAt(B.json.root, pp); const i = Number(B.sel.split('.').pop()); const j = i + delta;
    if (j < 0 || j >= parent.children.length) return; [parent.children[i], parent.children[j]] = [parent.children[j], parent.children[i]]; B.sel = `${pp}.${j}`; changed();
  }
  function remove() { if (B.sel === 'root') return; const pp = parentPath(B.sel); nodeAt(B.json.root, pp).children.splice(Number(B.sel.split('.').pop()), 1); B.sel = pp; changed(); }
  function dup() { if (B.sel === 'root') return; const pp = parentPath(B.sel); const parent = nodeAt(B.json.root, pp); const i = Number(B.sel.split('.').pop()); parent.children.splice(i + 1, 0, JSON.parse(JSON.stringify(parent.children[i]))); B.sel = `${pp}.${i + 1}`; changed(); }

  function jsonField(label, value, onOk, rows = 4) {
    const ta = h('textarea', { rows }, value === undefined ? '' : JSON.stringify(value, null, 1));
    ta.addEventListener('blur', () => { const t = ta.value.trim(); if (!t) return onOk(undefined); try { onOk(JSON.parse(t)); ta.style.borderColor = ''; } catch { ta.style.borderColor = '#f04438'; toast('Invalid JSON in ' + label); } });
    return h('label', { class: 'f' }, label, ta);
  }
  function drawInspector() {
    const node = nodeAt(B.json.root, B.sel);
    const w = node && byType[node.type];
    const tree = h('div', { class: 'tree' });
    const walk = (n, p, d, side) => { tree.append(h('div', { class: p === B.sel ? 'on' : '', style: { paddingLeft: 6 + d * 12 + 'px' }, onclick: () => { B.sel = p; drawStage(); drawInspector(); } }, n.type, side ? h('b', { class: 'gside' }, side === 'full' ? ' (full width)' : ` (${side})`) : null, n.visibleIf ? ' ◐' : '', n.props && n.props.name ? h('span', { class: 'muted' }, '  ' + n.props.name) : n.props && n.props.text ? h('span', { class: 'muted' }, '  ' + String(n.props.text).slice(0, 22)) : n.props && n.props.label ? h('span', { class: 'muted' }, '  ' + n.props.label) : null)); const sides = n.type === 'Grid' ? gridSides(n) : []; (n.children || []).forEach((c, i) => walk(c, `${p}.${i}`, d + 1, sides[i])); };
    walk(B.json.root, 'root', 0);
    const fields = [];
    if (node && w) {
      for (const [k, spec] of Object.entries(w.props)) {
        const set = (v) => { if (v === '' || v === undefined) delete node.props[k]; else node.props[k] = v; changed(); };
        const cur = (node.props || {})[k];
        node.props = node.props || {};
        if (spec.type === 'binding') { fields.push(h('label', { class: 'f' }, `${k} (data binding)`, h('input', { value: (node.bind || {})[k] || '', placeholder: 'e.g. accounts', onchange: (e) => { node.bind = node.bind || {}; if (e.target.value) node.bind[k] = e.target.value; else delete node.bind[k]; changed(); } }))); continue; }
        if (spec.type === 'enum') fields.push(h('label', { class: 'f' }, k, h('select', { onchange: (e) => set(e.target.value) }, h('option', { value: '' }, '(default)'), spec.values.map(v => h('option', { value: v, selected: cur === v }, v)))));
        else if (spec.type === 'icon') fields.push(h('label', { class: 'f' }, k, h('select', { onchange: (e) => set(e.target.value) }, h('option', { value: '' }, '(none)'), ICON_NAMES.map(v => h('option', { value: v, selected: cur === v }, `${DXP.icon(v)}  ${v}`)))));
        else if (spec.type === 'number') fields.push(h('label', { class: 'f' }, k, h('input', { type: 'number', value: cur ?? '', onchange: (e) => set(e.target.value === '' ? '' : Number(e.target.value)) })));
        else if (spec.type === 'boolean') fields.push(h('label', { class: 'f row' }, h('input', { type: 'checkbox', style: { width: 'auto' }, checked: !!cur, onchange: (e) => set(e.target.checked) }), k));
        else if (spec.type === 'json') fields.push(jsonField(k, cur, set, 8));
        else fields.push(h('label', { class: 'f' }, k, h('input', { value: cur ?? '', oninput: (e) => { node.props[k] = e.target.value; B.dirty = true; drawHeader(); drawStage(); schedulePreview(); } })));
      }
      if (w.events.includes('tap')) fields.push(jsonField('On tap → action', (node.on || {}).tap, (v) => { node.on = node.on || {}; if (v) node.on.tap = v; else delete node.on.tap; changed(); }, 3),
        h('div', { class: 'row', style: { flexWrap: 'wrap', marginTop: '-4px', marginBottom: '8px' } }, h('span', { class: 'muted', style: { fontSize: '11px' } }, 'Quick:'),
          h('select', { class: 'sm', style: { width: '48%' }, onchange: (e) => { if (!e.target.value) return; node.on = { ...(node.on || {}), tap: { type: 'navigate', screen: e.target.value } }; changed(); } }, h('option', { value: '' }, 'navigate to…'), screensL.map(s => h('option', { value: s.id }, s.id))),
          h('select', { class: 'sm', style: { width: '48%' }, onchange: (e) => { if (!e.target.value) return; node.on = { ...(node.on || {}), tap: { type: 'startJourney', journey: e.target.value } }; changed(); } }, h('option', { value: '' }, 'start journey…'), journeysL.map(s => h('option', { value: s.id }, s.id)))));
      fields.push(jsonField('Visible if (entitlement / segment)', node.visibleIf, (v) => { if (v) node.visibleIf = v; else delete node.visibleIf; changed(); }, 2));
      // Inside a Grid: this block may cross both columns (on wide screens; phones show one column anyway).
      const parent = B.sel !== 'root' ? nodeAt(B.json.root, parentPath(B.sel)) : null;
      if (parent && parent.type === 'Grid') {
        fields.push(h('label', { class: 'f row' }, h('input', { type: 'checkbox', style: { width: 'auto' }, checked: node.span === 'full', onchange: (e) => { if (e.target.checked) node.span = 'full'; else delete node.span; changed(); } }), 'Full width (both columns on web)'));
        // A card directly in the Grid: swap it with its neighbour in the same row to change sides.
        const i = Number(B.sel.split('.').pop()), sides = gridSides(parent), side = sides[i];
        const j = side === 'left' ? i + 1 : side === 'right' ? i - 1 : -1;
        const canSwap = j >= 0 && j < parent.children.length && sides[j] === (side === 'left' ? 'right' : 'left');
        if (side === 'left' || side === 'right') fields.push(h('div', { class: 'row', style: { margin: '6px 0 10px' } }, h('span', { class: 'muted', style: { fontSize: '12px' } }, `On web: ${side} column.`),
          h('button', { class: 'btn sm', disabled: !canSwap, title: canSwap ? 'Swap with the card beside it' : 'Nothing beside it in this row', onclick: () => { [parent.children[i], parent.children[j]] = [parent.children[j], parent.children[i]]; B.sel = `${parentPath(B.sel)}.${j}`; changed(); } }, side === 'left' ? 'Move to right column →' : '← Move to left column')));
      }
      if (node.type === 'Grid') fields.push(h('div', { class: 'muted', style: { fontSize: '12px', margin: '4px 0 8px' } }, 'On web: cards fill the screen left to right, two per row (1st left, 2nd right, 3rd left …). A full-width card takes a whole row. Use ↑ ↓ to reorder, or select a card and use "Move to right/left column". Phones show one column in this order.'));
      // A widget inside a Grid side: move it to the other side of the same row.
      const gp = parent && parentPath(B.sel) !== 'root' ? parentPath(parentPath(B.sel)) : null;
      const grid = gp !== null && parent.type === 'Column' ? nodeAt(B.json.root, gp) : null;
      if (grid && grid.type === 'Grid') {
        const ci = Number(parentPath(B.sel).split('.').pop()), sides = gridSides(grid), side = sides[ci];
        const otherIdx = side === 'left' ? ci + 1 : side === 'right' ? ci - 1 : -1;
        const target = otherIdx >= 0 && sides[otherIdx] === (side === 'left' ? 'right' : 'left') ? grid.children[otherIdx] : null;
        const moveTo = () => {
          let dest = target;
          if (!dest) { dest = sideColumn(); grid.children.splice(side === 'left' ? ci + 1 : ci, 0, dest); }
          const i = Number(B.sel.split('.').pop());
          const [moved] = parent.children.splice(i, 1);
          dest.children = dest.children || [];
          dest.children.push(moved);
          const di = grid.children.indexOf(dest);
          B.sel = `${gp}.${di}.${dest.children.length - 1}`; changed();
        };
        if (side === 'left' || side === 'right') fields.push(h('div', { class: 'row', style: { margin: '6px 0 10px' } }, h('span', { class: 'muted', style: { fontSize: '12px' } }, `On web: ${side} side.`),
          h('button', { class: 'btn sm', onclick: moveTo }, side === 'left' ? 'Move to right side →' : '← Move to left side')));
      }
    }
    insp.replaceChildren(
      h('div', { class: 'row' }, h('b', {}, node ? node.type : ''), h('span', { class: 'sp' }), h('button', { class: 'btn sm', onclick: () => move(-1) }, '↑'), h('button', { class: 'btn sm', onclick: () => move(1) }, '↓'), h('button', { class: 'btn sm', onclick: dup }, 'Duplicate'), h('button', { class: 'btn sm dan', onclick: remove }, 'Delete')),
      h('h2', {}, 'Properties'), ...fields,
      h('h2', {}, 'Outline'), tree,
      h('h2', {}, 'Screen settings'),
      h('label', { class: 'f' }, 'Title', h('input', { value: B.json.title || '', oninput: (e) => { B.json.title = e.target.value; B.dirty = true; drawHeader(); drawStage(); } })),
      jsonField('Data sources', B.json.data || {}, (v) => { B.json.data = v || {}; changed(); }, 3),
      h('details', {}, h('summary', { class: 'muted' }, 'Full screen JSON'), jsonField('', B.json, (v) => { if (v && v.root) { B.json = v; B.sel = 'root'; changed(); } }, 18)));
  }
  const cats = {};
  S.widgets.forEach(w => (cats[w.category] = cats[w.category] || []).push(w));
  const pal = h('div', { class: 'pal' }, h('b', {}, 'Widgets'), h('p', { class: 'muted', style: { fontSize: '11.5px', margin: '4px 0' } }, 'Adds into the selected container, or after the selected widget.'),
    Object.entries(cats).map(([c, ws]) => [h('div', { class: 'cat' }, c), ws.map(w => h('button', { disabled: !has('designer', 'admin'), onclick: () => addWidget(w.type) }, w.type))]));
  el.append(header, h('div', { class: 'studio', style: { marginTop: '10px' } }, pal, stage, insp));
  drawHeader(); drawStage(); drawInspector(); refreshPreview();
  return el;
}

// ---------------- journeys ----------------
// A journey (CONTRACT-OBDX §5) runs in the app: screen steps from here, task steps are the app's own code against
// OBDX. The editor edits the steps as a form (or as JSON); the walk-through plays the draft journey with the draft
// screens and sample data, and lets the designer pick each task's outcome (success / error / OTP challenge).
// replaceChildren() would turn a null into the text 'null'.
const fill = (el, ...kids) => el.replaceChildren(...kids.flat(Infinity).filter(k => k != null && k !== false));
const EDGES = [['next', 'next'], ['onSuccess', 'ok'], ['onError', 'error'], ['onChallenge', 'OTP']];
async function journeysView(selId) {
  const [list, screensL, tasks, customers] = await Promise.all([api('/journeys'), api('/screens'), api('/tasks'), api('/customers')]);
  const id = selId || (list[0] && list[0].id);
  const item = id ? await api('/journeys/' + id) : null;
  const canEdit = has('designer', 'admin');
  const J = { json: item && item.draft, sel: null, dirty: false, warnings: [] };
  const screenIds = screensL.map(s => s.id);

  const header = h('div', {}), flow = h('div', {}), editor = h('div', {}), jsonBox = h('div', {}), errBox = h('div', {});
  const walk = h('div', { class: 'card wpanel' });

  // ---- validation (the same checks as at publish), while editing
  let vt;
  const validate = () => { clearTimeout(vt); vt = setTimeout(async () => {
    try { const r = await api('/validate', { method: 'POST', body: { kind: 'journey', json: J.json } }); J.warnings = r.errors || []; } catch (e) { J.warnings = [e.message]; }
    fill(errBox, J.warnings.length ? h('div', { class: 'err' }, h('b', {}, 'Validation: '), J.warnings.join(' · ')) : h('div', { class: 'muted', style: { fontSize: '12px', margin: '6px 0' } }, '✓ Passes the publish checks'));
  }, 300); };
  function changed({ text = true } = {}) { J.dirty = true; drawHeader(); drawFlow(); drawEditor(); if (text) drawJson(); validate(); }

  async function save() {
    try { const r = await api('/journeys/' + id, { method: 'PUT', body: { json: J.json } }); J.warnings = r.warnings || []; J.dirty = false; drawHeader(); validate(); toast(J.warnings.length ? 'Saved with warnings' : 'Journey draft saved. Submit a release to publish.'); }
    catch (e) { toast(e.message); }
  }
  function drawHeader() {
    fill(header, h('div', { class: 'row' }, h('b', { style: { fontSize: '15px' } }, id),
      item.liveVersion ? tag('live v' + item.liveVersion, 'ok') : tag('not live', 'warn'),
      item.hasDraftChanges ? tag('unreleased changes', 'warn') : null, J.dirty ? tag('unsaved', 'warn') : null, h('span', { class: 'sp' }),
      h('label', { class: 'row muted' }, 'Title', h('input', { style: { width: '200px' }, value: J.json.title || '', disabled: !canEdit, oninput: (e) => { J.json.title = e.target.value; J.dirty = true; drawJson(); } })),
      canEdit && !item.latestVersion ? h('button', { class: 'btn dan', onclick: async () => { if (await deleteDraft('journey', id)) go('journeys'); } }, 'Delete journey') : null,
      canEdit && item.hasDraftChanges && (item.liveVersion || item.latestVersion) ? h('button', { class: 'btn dan', onclick: async () => { if (await discardDraft('journey', id)) go('journeys', id); } }, 'Discard changes') : null,
      canEdit ? h('button', { class: 'btn pri', onclick: save }, 'Save draft') : null));
  }

  // ---- storyboard: steps in flow order, with every outgoing edge
  function order() {
    const out = [], seen = new Set(), steps = J.json.steps || {};
    const visit = (n) => { if (!n || seen.has(n) || !steps[n]) return; seen.add(n); out.push(n); EDGES.forEach(([k]) => visit(steps[n][k])); };
    visit(J.json.start); Object.keys(steps).forEach(visit);
    return out;
  }
  function drawFlow() {
    const steps = J.json.steps || {};
    fill(flow, h('div', { class: 'steps' }, order().map(n => {
      const s = steps[n];
      const on = W.step === n ? ' live' : '';
      return h('div', { class: 'step' + (s.task ? ' task' : '') + (s.terminal ? ' term' : '') + (J.sel === n ? ' on' : '') + on, onclick: () => { J.sel = n; drawFlow(); drawEditor(); } },
        h('div', { class: 'n' }, n, n === J.json.start ? ' ▶' : '', s.terminal ? ' ■' : ''),
        h('div', { class: 't' }, s.screen ? `screen · ${s.screen}` : `task · ${s.task}`),
        EDGES.filter(([k]) => s[k]).map(([k, l]) => h('div', { class: 't e' }, `${l} → ${s[k]}`)));
    })), h('p', { class: 'muted', style: { fontSize: '11.5px', margin: '6px 0 0' } }, '▶ start · ■ terminal · dashed = task (runs in the app, against OBDX) · click a step to edit it'));
  }

  // ---- step editor (form)
  const sel = (value, options, onchange, { blank = '—', disabled = !canEdit } = {}) =>
    h('select', { disabled, onchange: (e) => onchange(e.target.value || undefined) }, h('option', { value: '' }, blank), options.map(o => h('option', { value: o, selected: o === value }, o)));
  function renameStep(from, to) {
    const steps = J.json.steps; if (!to || to === from || steps[to]) return toast(steps[to] ? `A step "${to}" already exists` : 'Enter a name');
    const next = {}; for (const [k, v] of Object.entries(steps)) next[k === from ? to : k] = v;
    for (const s of Object.values(next)) EDGES.forEach(([k]) => { if (s[k] === from) s[k] = to; });
    J.json.steps = next; if (J.json.start === from) J.json.start = to; J.sel = to; changed();
  }
  function drawEditor() {
    const steps = J.json.steps || {}, names = Object.keys(steps);
    const n = J.sel, s = n && steps[n];
    const add = h('input', { placeholder: 'new_step', style: { width: '140px' } });
    const addBar = canEdit ? h('div', { class: 'row', style: { marginTop: '10px' } }, add,
      h('button', { class: 'btn sm', onclick: () => { const k = add.value.trim().replace(/[^a-z0-9_]/gi, '_').toLowerCase(); if (!k || steps[k]) return toast(k ? 'That step exists' : 'Enter a name'); steps[k] = { screen: screenIds[0], terminal: true }; J.json.steps = steps; J.sel = k; changed(); } }, '+ Screen step'),
      h('button', { class: 'btn sm', onclick: () => { const k = add.value.trim().replace(/[^a-z0-9_]/gi, '_').toLowerCase(); if (!k || steps[k]) return toast(k ? 'That step exists' : 'Enter a name'); steps[k] = { task: Object.keys(tasks)[0], onSuccess: names[0], onError: names[0] }; J.json.steps = steps; J.sel = k; changed(); } }, '+ Task step')) : null;
    if (!s) return fill(editor, h('p', { class: 'muted' }, 'Select a step in the storyboard to edit it.'), addBar);
    const name = h('input', { value: n, disabled: !canEdit, style: { width: '160px' } });
    const isTask = !!s.task;
    const set = (k, v) => { if (v === undefined || v === false) delete s[k]; else s[k] = v; changed(); };
    const info = isTask && tasks[s.task];
    fill(editor, 
      h('div', { class: 'row' }, h('b', {}, 'Step'), name, canEdit ? h('button', { class: 'btn sm', onclick: () => renameStep(n, name.value.trim().replace(/[^a-z0-9_]/gi, '_').toLowerCase()) }, 'Rename') : null, h('span', { class: 'sp' }),
        n === J.json.start ? tag('start step', 'ok') : canEdit ? h('button', { class: 'btn sm', onclick: () => { J.json.start = n; changed(); } }, 'Make start') : null,
        canEdit ? h('button', { class: 'btn sm dan', onclick: () => { delete steps[n]; for (const x of Object.values(steps)) EDGES.forEach(([k]) => { if (x[k] === n) delete x[k]; }); J.sel = null; changed(); } }, 'Delete') : null),
      h('div', { class: 'grid g2', style: { marginTop: '10px' } },
        h('label', { class: 'f' }, 'Kind', sel(isTask ? 'task' : 'screen', ['screen', 'task'], (v) => {
          if (v === 'task' && !isTask) { J.json.steps[n] = { task: Object.keys(tasks)[0], onSuccess: s.next || names[0], onError: names[0] }; changed(); }
          if (v === 'screen' && isTask) { J.json.steps[n] = { screen: screenIds[0], next: s.onSuccess }; changed(); }
        }, { blank: undefined })),
        isTask
          ? h('label', { class: 'f' }, 'Task (runs in the app)', sel(s.task, Object.keys(tasks), (v) => set('task', v)))
          : h('label', { class: 'f' }, 'Screen', h('div', { class: 'row' }, sel(s.screen, screenIds, (v) => set('screen', v)), s.screen ? h('button', { class: 'btn sm', onclick: () => go('screen', s.screen) }, 'Edit') : null))),
      info ? h('div', { class: 'muted', style: { fontSize: '12px', marginBottom: '8px' } }, info.description, h('br'), h('b', {}, 'Reads: '), info.reads.join(', '), ' · ', h('b', {}, 'Gives state: '), info.gives.join(', ')) : null,
      isTask
        ? h('div', { class: 'grid g3' },
            h('label', { class: 'f' }, 'On success →', sel(s.onSuccess, names, (v) => set('onSuccess', v))),
            h('label', { class: 'f' }, 'On error →', sel(s.onError, names, (v) => set('onError', v))),
            h('label', { class: 'f' }, 'On OTP challenge →', sel(s.onChallenge, names.filter(k => steps[k].screen), (v) => set('onChallenge', v), { blank: '(same as error)' })))
        : h('div', { class: 'grid g2' },
            h('label', { class: 'f' }, 'Next →', sel(s.next, names, (v) => set('next', v), { disabled: !canEdit || !!s.terminal })),
            h('label', { class: 'row', style: { fontSize: '12px', marginTop: '18px' } }, h('input', { type: 'checkbox', style: { width: 'auto' }, checked: !!s.terminal, disabled: !canEdit, onchange: (e) => { if (e.target.checked) delete s.next; set('terminal', e.target.checked || undefined); } }), 'Terminal (ends the journey; its screen offers "finish")')),
      addBar);
  }

  // ---- JSON (advanced), kept in step with the form
  const ta = h('textarea', { rows: 16, disabled: !canEdit });
  ta.addEventListener('input', () => { try { J.json = JSON.parse(ta.value); ta.style.borderColor = ''; if (J.sel && !(J.json.steps || {})[J.sel]) J.sel = null; changed({ text: false }); } catch { ta.style.borderColor = '#f04438'; } });
  const drawJson = () => { if (document.activeElement !== ta) ta.value = JSON.stringify(J.json, null, 2); };
  jsonBox.append(h('details', {}, h('summary', { class: 'muted', style: { cursor: 'pointer', margin: '10px 0 6px' } }, 'Definition (JSON)'), ta));

  // ---- walk-through: the draft journey on the draft screens, with sample data and chosen task outcomes
  const W = { step: null, history: [], state: {}, args: { id: 'l1' }, trail: [], ended: null, customer: customers[0] && customers[0].id, preview: null, banner: null };
  const fp = S.flutter ? flutterPreview({ onAction: (a, st) => { if (st) Object.assign(W.state, st); onAction(a); } }) : null;
  const phone = h('div', { class: 'phone' }), side = h('div', {});
  function onAction(a) {
    const s = W.step && J.json.steps[W.step];
    switch (a.type) {
      case 'next': return s && s.next ? goTo(s.next) : toast('This step has no "next"');
      case 'back': return back();
      case 'finish': case 'cancelJourney': return end(a.type === 'finish' && s && s.terminal ? `finished on "${W.step}"` : `abandoned on "${W.step}"`);
      case 'setState': { const v = a.value; W.state[a.key] = typeof v === 'string' ? interpolate(v) : v; return showScreen(); }
      default: toast(`In the app: ${a.type} ${a.screen || a.route || a.journey || ''}`);
    }
  }
  const interpolate = (t) => { const m = /^\{\{\s*([^}|]+?)\s*\}\}$/.exec(t); if (!m) return t; return m[1].split('.').reduce((o, k) => (o == null ? undefined : o[k]), { ...(W.preview && W.preview.data), state: W.state, args: W.args }) ?? t; };
  function start() { W.state = {}; W.history = []; W.trail = []; W.ended = null; W.banner = null; goTo(J.json.start); }
  function end(why) { W.ended = why; W.step = null; drawWalk(); drawFlow(); }
  function back() { if (W.history.length < 2) return end(`abandoned on "${W.step}"`); W.history.pop(); W.step = W.history[W.history.length - 1]; W.banner = null; W.trail.push(`← ${W.step}`); showScreen(); }
  function goTo(name, message) {
    const s = (J.json.steps || {})[name];
    if (!s) { toast(`Step "${name}" does not exist`); return; }
    W.step = name; W.trail.push(name); W.banner = message || null;
    if (s.task) { drawWalk(); drawFlow(); return; }
    if (W.history[W.history.length - 1] !== name) W.history.push(name);
    showScreen();
  }
  function runOutcome(kind, data, message) {
    const s = J.json.steps[W.step];
    delete W.state.errorMessage;
    Object.assign(W.state, data || {});
    if (kind === 'error') W.state.errorMessage = message || '';
    const target = kind === 'success' ? s.onSuccess : kind === 'challenge' ? (s.onChallenge || s.onError) : s.onError;
    W.trail.push(`  ${s.task}: ${kind}`);
    if (!target) return toast(`No ${kind} target`);
    if (target === W.history[W.history.length - 1]) W.history.pop();
    goTo(target, kind === 'success' ? null : message);
  }
  async function showScreen() {
    const s = J.json.steps[W.step];
    try { W.preview = await api('/preview', { method: 'POST', body: { screenId: s.screen, customerId: W.customer, args: W.args } }); }
    catch (e) { W.preview = null; toast(e.message); }
    drawWalk(); drawFlow();
  }
  function drawPhone() {
    if (!W.step || !J.json.steps[W.step] || J.json.steps[W.step].task || !W.preview) {
      const msg = W.ended ? `Journey ended: ${W.ended}.` : W.step ? 'Task step: choose its outcome →' : 'Press "Start" to walk through the journey.';
      return fill(phone, h('div', { class: 'scr', style: { background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '30px', textAlign: 'center', color: '#667085' } }, msg));
    }
    const screen = W.preview.screen;
    if (fp) {
      if (!phone.contains(fp.frame)) fill(phone, h('div', { class: 'scr' }, fp.frame));
      fp.send({ screen, data: W.preview.data, theme: W.preview.theme, state: { ...W.state }, design: false });
      return;
    }
    const scr = h('div', { class: 'scr dx-root' }); DXP.applyTheme(scr, W.preview.theme);
    const env = { state: W.state, setState: (k, v) => { W.state[k] = v; drawState(); }, rerender: () => drawPhone(), act: (a) => onAction(a) };
    scr.append(h('div', { style: { padding: '14px 16px 6px', fontWeight: 600 } }, screen.title || ''), DXP.renderNode(screen.root, { ...W.preview.data, state: W.state, args: W.args, theme: W.preview.theme }, env));
    fill(phone, scr);
  }
  const stateTa = h('textarea', { rows: 7 });
  stateTa.addEventListener('change', () => { try { W.state = JSON.parse(stateTa.value || '{}'); stateTa.style.borderColor = ''; drawPhone(); } catch { stateTa.style.borderColor = '#f04438'; } });
  const drawState = () => { if (document.activeElement !== stateTa) stateTa.value = JSON.stringify(W.state, null, 1); };
  function drawWalk() {
    const s = W.step && J.json.steps[W.step];
    const argsIn = h('input', { value: JSON.stringify(W.args), class: 'mono', style: { width: '120px' }, onchange: (e) => { try { W.args = JSON.parse(e.target.value); } catch { toast('args must be JSON'); } } });
    let taskPanel = null;
    if (s && s.task) {
      const cat = tasks[s.task] || { outcomes: { success: { data: {} }, error: { message: 'Something went wrong.' } } };
      const outcomes = Object.entries(cat.outcomes);
      if (s.onChallenge && !cat.outcomes.challenge) outcomes.push(['challenge', { data: {} }]);
      taskPanel = h('div', { class: 'tpanel' }, h('div', {}, h('b', {}, `Task · ${s.task}`)), h('div', { class: 'muted', style: { fontSize: '12px', margin: '4px 0 8px' } }, (cat.title || '') + '. In the app this calls OBDX; here, pick what it answers.'),
        outcomes.map(([kind, o]) => {
          const dataTa = h('textarea', { rows: 3, class: 'mono' }, JSON.stringify(o.data || {}, null, 0));
          const msg = h('input', { value: o.message || '', placeholder: 'message shown to the customer' });
          const target = kind === 'success' ? s.onSuccess : kind === 'challenge' ? (s.onChallenge || s.onError) : s.onError;
          return h('div', { class: 'outcome ' + kind },
            h('div', { class: 'row' }, h('b', {}, { success: 'Success', error: 'Error', challenge: 'OTP challenge' }[kind] || kind), h('span', { class: 'muted' }, `→ ${target || '(none)'}`), h('span', { class: 'sp' }),
              h('button', { class: 'btn sm ' + (kind === 'success' ? 'pri' : ''), onclick: () => { let d; try { d = JSON.parse(dataTa.value || '{}'); } catch { return toast('Data must be JSON'); } runOutcome(kind, d, msg.value); } }, 'Answer')),
            kind === 'success' ? null : msg, h('label', { class: 'f', style: { marginTop: '4px' } }, 'gives state', dataTa));
        }));
    }
    fill(side, 
      h('div', { class: 'row' }, h('button', { class: 'btn pri sm', onclick: start }, W.step || W.ended ? 'Restart' : 'Start'),
        h('button', { class: 'btn sm', disabled: !s || !!s.task, onclick: back }, '‹ Back'),
        h('button', { class: 'btn sm', disabled: !s || !!s.task || !s.next, onclick: () => goTo(s.next) }, 'Next ›'),
        h('span', { class: 'sp' }), h('span', { class: 'muted' }, 'args'), argsIn),
      h('label', { class: 'row muted', style: { marginTop: '6px', fontSize: '12px' } }, 'Sample customer', h('select', { onchange: (e) => { W.customer = e.target.value; if (s && s.screen) showScreen(); } }, customers.map(c => h('option', { value: c.id, selected: c.id === W.customer }, `${c.name} (${c.segment})`)))),
      W.banner ? h('div', { class: 'err' }, W.banner) : null,
      taskPanel,
      h('label', { class: 'f', style: { marginTop: '8px' } }, 'state (what the customer entered + what tasks gave; edit to try other values)', stateTa),
      h('div', { class: 'muted mono trail' }, W.trail.length ? W.trail.join('\n') : 'No steps yet'));
    drawState(); drawPhone();
  }
  walk.append(h('h2', { style: { marginTop: 0 } }, 'Walk through'), h('p', { class: 'muted', style: { fontSize: '12px', marginTop: '-4px' } }, 'Plays this draft journey on the draft screens with sample data. Buttons on the screens work: next, back, finish. Task steps stop here so you can choose what OBDX answers.'),
    h('div', { class: 'wgrid' }, phone, side));

  const nid = h('input', { placeholder: 'new_journey_id', style: { width: '180px' } });
  const page = h('div', {}, h('h1', {}, 'Journeys'),
    h('p', { class: 'sub' }, 'A journey is a flow of screen steps and task steps. It runs in the app: screens come from here, tasks are the app\'s own code against OBDX (the platform never sees the customer\'s data). A payment (submit) task can only be reached through its validate task; a review screen is optional.'),
    h('div', { class: 'row', style: { marginBottom: '10px', flexWrap: 'wrap' } }, list.map(j => h('button', { class: 'btn' + (j.id === id ? ' pri' : ''), onclick: () => go('journeys', j.id) }, j.id, j.hasDraftChanges ? ' •' : '')), h('span', { class: 'sp' }),
      canEdit ? [nid, h('button', { class: 'btn', onclick: async () => {
        const nj = nid.value.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_'); if (!nj) return;
        const first = screenIds.includes('home') ? 'home' : screenIds[0];
        await api('/journeys/' + nj, { method: 'PUT', body: { json: { id: nj, title: nj, start: 'start', steps: { start: { screen: first, terminal: true } } } } }); go('journeys', nj);
      } }, 'New journey')] : null));
  if (!item) return h('div', {}, page, h('p', { class: 'muted' }, 'No journeys yet.'));
  J.json.steps = J.json.steps || {};
  // Released versions: load any of them into the draft (this journey only), then release it as usual.
  const versionsBox = (item.versions || []).length ? h('details', { style: { margin: '8px 0 0' } },
    h('summary', { class: 'muted', style: { cursor: 'pointer' } }, `Released versions (${item.versions.length})`),
    h('table', {}, [...item.versions].reverse().map(v => h('tr', {},
      h('td', {}, h('b', {}, 'v' + v.version), v.version === item.liveVersion ? [' ', tag('live', 'ok')] : null),
      h('td', { class: 'muted' }, `release ${v.releaseNo}${v.note ? ' · ' + v.note : ''}`),
      h('td', { class: 'muted' }, v.publishedAt ? new Date(v.publishedAt).toLocaleString() : ''),
      h('td', {}, canEdit ? h('button', { class: 'btn sm', onclick: async () => {
        if (J.dirty && !confirm('You have unsaved edits. Load v' + v.version + ' anyway?')) return;
        try { const r = await api(`/journeys/${id}/restore`, { method: 'POST', body: { version: v.version } }); toast(`v${v.version} loaded into the draft. Submit a release to make it live.${r.warnings.length ? ' (It has validation warnings.)' : ''}`); go('journeys', id); }
        catch (e) { toast(e.message); }
      } }, 'Load into draft') : null))))) : null;
  page.append(h('div', { class: 'card', style: { marginBottom: '12px' } }, header, versionsBox, h('h2', {}, 'Storyboard'), flow, errBox, h('h2', {}, 'Step'), editor, jsonBox), walk);
  drawHeader(); drawFlow(); drawEditor(); drawJson(); validate(); drawWalk();
  return page;
}

// ---------------- themes ----------------
async function themesView(selId) {
  const [list, customers] = await Promise.all([api('/themes'), api('/customers')]);
  const id = selId || 'default';
  const item = await api('/themes/' + id);
  const t = item.draft;
  const prev = h('div', { class: 'phone' });
  const tfp = S.flutter ? flutterPreview() : null;
  let homeP = null;
  const drawPrev = async () => {
    if (tfp) {
      if (!homeP) homeP = await api('/preview', { method: 'POST', body: { screenId: 'home', customerId: customers[0].id, themeId: id } });
      if (!prev.contains(tfp.frame)) prev.replaceChildren(h('div', { class: 'scr' }, tfp.frame));
      tfp.send({ screen: { ...homeP.screen, title: t.brandName }, data: homeP.data, theme: t, design: false });
      return;
    }
    const p = await api('/preview', { method: 'POST', body: { screenId: 'home', customerId: customers[0].id, themeId: id } });
    const scr = h('div', { class: 'scr dx-root' }); DXP.applyTheme(scr, t);
    scr.append(h('div', { style: { padding: '14px 16px 4px', fontWeight: 700, color: 'var(--p)' } }, t.brandName), DXP.renderNode(p.screen.root, { ...p.data, state: {} }, { state: {}, setState() {}, rerender() {}, act() {} }));
    prev.replaceChildren(scr);
  };
  const colorRow = (k) => h('div', { class: 'swatch' }, h('input', { type: 'color', value: t.colors[k], oninput: (e) => { t.colors[k] = e.target.value.toUpperCase(); drawPrev(); } }), h('span', {}, k), h('span', { class: 'muted mono' }, t.colors[k]));
  drawPrev();
  return h('div', {}, h('h1', {}, 'Branding & themes'), h('p', { class: 'sub' }, 'Themes are token sets assigned to segments. A published theme recolours running apps immediately.'),
    h('div', { class: 'row', style: { marginBottom: '10px' } }, list.map(x => h('button', { class: 'btn' + (x.id === id ? ' pri' : ''), onclick: () => go('themes', x.id) }, x.title, x.hasDraftChanges ? ' •' : ''))),
    h('div', { class: 'grid', style: { gridTemplateColumns: '340px 1fr' } },
      h('div', { class: 'card' }, h('label', { class: 'f' }, 'Brand name', h('input', { value: t.brandName, oninput: (e) => { t.brandName = e.target.value; drawPrev(); } })),
        ['primary', 'onPrimary', 'background', 'surface', 'onSurface', 'muted', 'success', 'danger'].map(colorRow),
        h('label', { class: 'f' }, `Corner radius: ${t.radius}px`, h('input', { type: 'range', min: 0, max: 28, value: t.radius, oninput: (e) => { t.radius = Number(e.target.value); e.target.parentElement.firstChild.textContent = `Corner radius: ${t.radius}px`; drawPrev(); } })),
        has('designer', 'admin') ? h('button', { class: 'btn pri', onclick: async () => { await api('/themes/' + id, { method: 'PUT', body: { json: t } }); toast('Theme draft saved'); } }, 'Save draft') : null),
      h('div', { class: 'stage' }, prev)));
}

// ---------------- segments & menus ----------------
async function segmentsView() {
  const [segs, asg, themes, screens] = await Promise.all([api('/segments'), api('/assignments/default'), api('/themes'), api('/screens')]);
  const A = asg.draft;
  const rows = segs.map(s => {
    const a = A.segments[s.code] = A.segments[s.code] || {};
    const sel = (key, opts) => h('select', { onchange: (e) => { if (e.target.value) a[key] = e.target.value; else delete a[key]; } }, h('option', { value: '' }, s.code === 'DEFAULT' ? '(required)' : '(inherit)'), opts.map(o => h('option', { value: o.id, selected: a[key] === o.id }, o.id)));
    const menu = h('textarea', { rows: 4 }, a.menu ? JSON.stringify(a.menu) : '');
    menu.addEventListener('blur', () => { const v = menu.value.trim(); if (!v) { delete a.menu; return; } try { a.menu = JSON.parse(v); menu.style.borderColor = ''; } catch { menu.style.borderColor = '#f04438'; } });
    return h('tr', {}, h('td', {}, h('b', {}, s.code), h('div', { class: 'muted' }, s.name), h('div', { class: 'muted', style: { fontSize: '11px' } }, s.fallback ? `falls back to ${s.fallback}` : 'root')), h('td', {}, sel('theme', themes)), h('td', {}, sel('home', screens)), h('td', { style: { width: '45%' } }, menu));
  });
  return h('div', {}, h('h1', {}, 'Segments & menus'), h('p', { class: 'sub' }, 'Which theme, home screen and bottom menu each segment receives. Empty = inherit from the fallback segment.'),
    h('table', {}, h('tr', {}, h('th', {}, 'Segment'), h('th', {}, 'Theme'), h('th', {}, 'Home screen'), h('th', {}, 'Menu (JSON: [{label, icon, action}])')), rows),
    has('designer', 'admin') ? h('button', { class: 'btn pri', style: { marginTop: '10px' }, onclick: async () => { await api('/assignments/default', { method: 'PUT', body: { json: A } }); toast('Assignment draft saved'); } }, 'Save draft') : null);
}

// ---------------- widgets ----------------
async function widgetsView() {
  const ws = await api('/widgets');
  const ta = h('textarea', { rows: 10 }, JSON.stringify({ type: 'FxRateTicker', major: 1, category: 'Banking', events: ['tap'], props: { pairs: { type: 'json', default: ['USD/KWD', 'EUR/KWD'] }, title: { type: 'string', default: 'Live FX' } }, minRuntime: '1.1.0' }, null, 2));
  return h('div', {}, h('h1', {}, 'Widget registry'), h('p', { class: 'sub' }, 'Widgets are built by developers into the app runtime (one store release), then registered here. From then on business users can use them in any screen with no further release.'),
    h('table', {}, h('tr', {}, h('th', {}, 'Type'), h('th', {}, 'Version'), h('th', {}, 'Category'), h('th', {}, 'Props'), h('th', {}, 'Events'), h('th', {}, 'Min runtime'), h('th', {}, 'Status')),
      ws.map(w => h('tr', {}, h('td', {}, h('b', {}, w.type)), h('td', {}, w.version), h('td', {}, w.category), h('td', { class: 'mono' }, Object.keys(w.props).join(', ')), h('td', {}, w.events.join(', ')), h('td', {}, w.minRuntime), h('td', {}, statusTag(w.status === 'active' ? 'ACTIVE' : w.status))))),
    has('admin') ? h('div', { class: 'card', style: { marginTop: '12px' } }, h('h2', { style: { marginTop: 0 } }, 'Register a widget manifest'), ta, h('button', { class: 'btn pri', style: { marginTop: '8px' }, onclick: async () => { try { await api('/widgets', { method: 'POST', body: JSON.parse(ta.value) }); S.widgets = await api('/widgets'); toast('Widget registered'); go('widgets'); } catch (e) { toast(e.message); } } }, 'Register')) : null);
}

// Discard draft changes: the draft goes back to the last released version (nothing live changes).
const PLURAL = { screen: 'screens', journey: 'journeys', theme: 'themes', assignments: 'assignments' };
async function discardDraft(kind, id) {
  if (!confirm(`Discard the unreleased changes to ${kind} "${id}"? It goes back to its last released version. This cannot be undone.`)) return false;
  try { await api(`/${PLURAL[kind]}/${id}/discard`, { method: 'POST' }); toast('Draft changes discarded'); return true; }
  catch (e) { toast(e.message); return false; }
}

async function deleteDraft(kind, id) {
  if (!confirm(`Delete ${kind} "${id}"? It has never been released. This cannot be undone.`)) return false;
  try { await api(`/${PLURAL[kind]}/${id}`, { method: 'DELETE' }); toast(`${kind} "${id}" deleted`); return true; }
  catch (e) { toast(e.message); return false; }
}

// ---------------- releases ----------------
async function releasesView() {
  const [changes, rels] = await Promise.all([api('/changes'), api('/releases')]);
  const note = h('input', { placeholder: 'What changed and why' });
  const errBox = h('div', {});
  const pending = rels.find(r => r.status === 'PENDING');
  return h('div', {}, h('h1', {}, 'Releases'), h('p', { class: 'sub' }, 'Maker submits draft changes; a different checker approves. Approval publishes atomically, bumps the config version and signals every connected app.'),
    h('div', { class: 'grid g2' },
      h('div', { class: 'card' }, h('h2', { style: { marginTop: 0 } }, 'Unreleased draft changes'), changes.length ? h('table', {}, changes.map(c => h('tr', {}, h('td', {}, tag(c.kind, 'grey')), h('td', {}, h('b', {}, c.id)), h('td', { class: 'muted' }, 'by ' + c.by), h('td', {}, has('designer', 'admin') && !pending ? (c.released === false
          ? h('button', { class: 'btn sm dan', onclick: async () => { if (await deleteDraft(c.kind, c.id)) go('releases'); } }, 'Delete')
          : h('button', { class: 'btn sm dan', onclick: async () => { if (await discardDraft(c.kind, c.id)) go('releases'); } }, 'Discard')) : null)))) : h('p', { class: 'muted' }, 'Nothing to release.'),
        has('maker', 'admin') && changes.length && !pending ? h('div', {}, h('label', { class: 'f', style: { marginTop: '10px' } }, 'Release note', note), errBox, h('button', { class: 'btn pri', onclick: async () => { try { const r = await api('/releases', { method: 'POST', body: { note: note.value } }); toast(`Release ${r.no} submitted for approval`); go('releases'); } catch (e) { errBox.replaceChildren(h('div', { class: 'err' }, e.message, e.details ? h('ul', {}, e.details.map(d => h('li', {}, d))) : null)); } } }, 'Submit for approval')) : null,
        pending ? h('p', { class: 'muted' }, `Release ${pending.no} is awaiting approval.`) : null),
      h('div', { class: 'card' }, h('h2', { style: { marginTop: 0 } }, 'Awaiting approval'), pending ? h('div', {}, h('p', {}, h('b', {}, `Release ${pending.no}`), ` by ${pending.submittedBy} · ${fmt(pending.submittedAt)}`), h('p', { class: 'muted' }, pending.note || '(no note)'), h('ul', {}, pending.changes.map(c => h('li', {}, `${c.kind}: ${c.id}`))),
        has('approver', 'admin') ? h('div', { class: 'row' }, h('button', { class: 'btn pri', onclick: async () => { try { const r = await api(`/releases/${pending.no}/approve`, { method: 'POST' }); toast(`Published config v${r.configVersion}. ${r.notifiedDevices} device(s) notified.`); go('releases'); } catch (e) { toast(e.message); } } }, 'Approve & publish'), h('button', { class: 'btn dan', onclick: async () => { await api(`/releases/${pending.no}/reject`, { method: 'POST', body: { reason: prompt('Reason?') || '' } }); go('releases'); } }, 'Reject')) : h('p', { class: 'muted' }, 'Sign in as an approver (checker / checker123) to approve.')) : h('p', { class: 'muted' }, 'No release pending.'))),
    h('h2', {}, 'History'),
    h('table', {}, h('tr', {}, h('th', {}, 'No'), h('th', {}, 'Status'), h('th', {}, 'Config'), h('th', {}, 'Note'), h('th', {}, 'Items'), h('th', {}, 'Maker → checker'), h('th', {}, 'Published'), h('th', {})),
      rels.map(r => h('tr', {}, h('td', {}, r.no), h('td', {}, statusTag(r.status)), h('td', {}, r.configVersion ? 'v' + r.configVersion : ''), h('td', {}, r.note), h('td', { class: 'mono' }, r.changes.map(c => `${c.kind}:${c.id}`).join(', ')), h('td', {}, `${r.submittedBy} → ${r.approvedBy || r.rejectedBy || '…'}`), h('td', { class: 'muted' }, fmt(r.publishedAt)),
        h('td', {}, r.status === 'PUBLISHED' && has('approver', 'admin') ? h('button', { class: 'btn sm', onclick: async () => { if (!confirm(`Roll back live config to release ${r.no}?`)) return; const x = await api(`/releases/${r.no}/rollback`, { method: 'POST' }); toast(`Rolled back. Config v${x.configVersion} is live.`); go('releases'); } }, 'Roll back to this') : null)))));
}

// ---------------- customers & 360 ----------------
async function customersView() {
  const q = h('input', { placeholder: 'Search name, CIF, username, mobile' });
  const tbody = h('tbody', {});
  const load = async () => { const list = await api('/customers?q=' + encodeURIComponent(q.value)); tbody.replaceChildren(...list.map(c => h('tr', {}, h('td', {}, h('a', { href: '#', onclick: (e) => { e.preventDefault(); go('c360', c.id); } }, c.name)), h('td', { class: 'mono' }, c.cif), h('td', {}, c.username), h('td', {}, c.segment), h('td', {}, statusTag(c.status)), h('td', { class: 'muted' }, fmt(c.lastLogin)), h('td', {}, c.devices)))); };
  q.addEventListener('input', load); load();
  return h('div', {}, h('h1', {}, 'Customers'), h('p', { class: 'sub' }, 'Digital customers, their status and a 360 view of everything they did on digital channels.'), h('div', { style: { maxWidth: '420px', marginBottom: '10px' } }, q),
    h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Name'), h('th', {}, 'CIF'), h('th', {}, 'Username'), h('th', {}, 'Segment'), h('th', {}, 'Status'), h('th', {}, 'Last login'), h('th', {}, 'Devices'))), tbody));
}
async function c360(id) {
  const d = await api(`/customers/${id}/360`);
  const p = d.profile;
  const lockBtn = has('csr', 'admin') ? h('button', { class: 'btn ' + (p.status === 'ACTIVE' ? 'dan' : 'pri'), onclick: async () => { const reason = prompt('Reason (required, audited)'); if (!reason) return; await api(`/customers/${id}/${p.status === 'ACTIVE' ? 'lock' : 'unlock'}`, { method: 'POST', body: { reason } }); go('c360', id); } }, p.status === 'ACTIVE' ? 'Lock digital access' : 'Unlock') : null;
  const filterSel = h('select', { style: { width: '220px' } }, h('option', { value: '' }, 'All events'), ['SESSION_', 'TXN_', 'JOURNEY_', 'SCREEN_VIEW', 'UI_ACTION', 'CONFIG_APPLIED', 'SERVICE_REQUEST', 'ERROR', 'LOGIN_FAILED', 'DEVICE_'].map(x => h('option', { value: x }, x)));
  const tl = h('div', { class: 'timeline' });
  const drawTl = () => tl.replaceChildren(...d.events.filter(e => !filterSel.value || e.type.startsWith(filterSel.value)).slice(0, 150).map(e => h('div', {}, h('span', { class: 't' }, fmt(e.ts)), h('b', {}, e.type), ' ', h('span', { class: 'muted' }, [e.screen, e.journey && `${e.journey.id}${e.journey.step ? '/' + e.journey.step : ''}`, e.payload && (e.payload.amount !== undefined ? `${e.payload.amount} ${e.payload.currency || ''}` : e.payload.action || e.payload.request || e.payload.configVersion), e.platform, e.source].filter(x => x !== undefined && x !== null && x !== '').join(' · ')))));
  filterSel.addEventListener('change', drawTl); drawTl();
  return h('div', {},
    h('div', { class: 'row' }, h('button', { class: 'btn sm', onclick: () => go('customers') }, '‹ Customers'), h('h1', { style: { margin: 0 } }, p.name), statusTag(p.status), tag(p.segment), h('span', { class: 'sp' }), lockBtn),
    h('p', { class: 'sub' }, `CIF ${p.cif} · ${p.username} · ${p.mobile} · ${p.email} · KYC ${p.kycStatus} · risk ${p.riskRating} · RM ${p.rm}`),
    h('div', { class: 'grid g3' },
      h('div', { class: 'card' }, h('h2', { style: { marginTop: 0 } }, 'Digital profile'), h('div', {}, `Last login: ${fmt(p.lastLogin) || 'never'}`), h('div', {}, `Failed logins: ${p.failedLogins || 0}`), h('h2', {}, 'Devices'), d.devices.length ? d.devices.map(v => h('div', { class: 'mono' }, `${v.deviceId} · ${v.platform} · runtime ${v.runtime}`)) : h('div', { class: 'muted' }, 'None')),
      h('div', { class: 'card' }, h('h2', { style: { marginTop: 0 } }, 'Active entitlements'), Object.entries(d.entitlements).map(([f, e]) => h('div', {}, h('b', {}, f), e.perTxnLimit ? h('span', { class: 'muted' }, ` · ${e.perTxnLimit}/txn · ${e.dailyLimit}/day ${e.currency}`) : null, e.subjectType === 'customer' ? tag('override', 'warn') : h('span', { class: 'muted' }, ` (${e.subjectId})`)))),
      h('div', { class: 'card' }, h('h2', { style: { marginTop: 0 } }, 'Journey funnel'), Object.keys(d.funnel).length ? h('table', {}, h('tr', {}, h('th', {}, 'Journey'), h('th', {}, 'Started'), h('th', {}, 'Completed'), h('th', {}, 'Abandoned')), Object.entries(d.funnel).map(([j, f]) => h('tr', {}, h('td', {}, j), h('td', {}, f.started), h('td', {}, f.completed), h('td', {}, f.abandoned)))) : h('div', { class: 'muted' }, 'No journeys yet'))),
    h('h2', {}, 'Customer-initiated transactions'),
    d.transactions.length ? h('table', {}, h('tr', {}, h('th', {}, 'Time'), h('th', {}, 'Type'), h('th', {}, 'Amount'), h('th', {}, 'To'), h('th', {}, 'Status'), h('th', {}, 'Downstream ref'), h('th', {}, 'Journey')), d.transactions.map(t => h('tr', {}, h('td', {}, fmt(t.createdAt)), h('td', {}, t.type), h('td', {}, `${DXP.money(t.amount)} ${t.currency}`), h('td', {}, t.toLabel || t.to), h('td', {}, statusTag(t.status), t.errorCode ? h('span', { class: 'muted' }, ' ' + t.errorCode) : null), h('td', { class: 'mono' }, t.downstreamRef || ''), h('td', { class: 'mono' }, t.journeyInstance)))) : h('p', { class: 'muted' }, 'No transactions from digital channels yet.'),
    h('div', { class: 'grid g2', style: { marginTop: '12px' } },
      h('div', { class: 'card' }, h('div', { class: 'row' }, h('h2', { style: { margin: 0 } }, 'Activity timeline'), h('span', { class: 'sp' }), filterSel), tl),
      h('div', { class: 'card' }, h('h2', { style: { marginTop: 0 } }, 'Products'), h('p', { class: 'muted', style: { fontSize: '11.5px' } }, `From core banking, as of ${fmt(d.products.asOf)}`), h('table', {}, d.products.accounts.map(a => h('tr', {}, h('td', {}, a.name, h('div', { class: 'muted mono' }, a.number)), h('td', {}, `${DXP.money(a.balance)} ${a.currency}`)))), h('h2', {}, 'Cards'), h('table', {}, d.products.cards.map(c => h('tr', {}, h('td', {}, c.name, h('div', { class: 'muted mono' }, c.number)), h('td', {}, statusTag(c.status))))))));
}

// ---------------- entitlements ----------------
async function entitlementsView() {
  const [ents, feats, segs] = await Promise.all([api('/entitlements'), api('/features'), api('/segments')]);
  const can = has('admin', 'maker');
  const row = (e) => {
    const save = async () => { await api('/entitlements/' + e.id, { method: 'PUT', body: e }); toast(`Saved ${e.id}. Connected apps refresh their entitlements.`); };
    const num = (k) => h('input', { type: 'number', value: e[k] ?? '', disabled: !can, style: { width: '110px' }, onchange: (x) => { e[k] = x.target.value === '' ? undefined : Number(x.target.value); } });
    return h('tr', {}, h('td', { class: 'mono' }, e.id), h('td', {}, `${e.subjectType}: `, h('b', {}, e.subjectId)), h('td', {}, e.feature), h('td', {}, h('input', { type: 'checkbox', style: { width: 'auto' }, checked: e.enabled, disabled: !can, onchange: (x) => { e.enabled = x.target.checked; } })), h('td', {}, num('perTxnLimit')), h('td', {}, num('dailyLimit')), h('td', {}, e.currency || ''), h('td', {}, can ? h('button', { class: 'btn sm', onclick: save }, 'Save') : null));
  };
  const subj = h('select', {}, segs.map(s => h('option', { value: 'segment:' + s.code }, 'segment: ' + s.code)), h('option', { value: 'customer:C1003' }, 'customer: C1003 (override)'));
  const feat = h('select', {}, feats.map(f => h('option', { value: f.code }, f.code)));
  return h('div', {}, h('h1', {}, 'Entitlements & limits'), h('p', { class: 'sub' }, 'Resolved per customer: customer override → segment → fallback segments. The same resolution hides UI in the app and enforces limits in the transaction gateway.'),
    h('table', {}, h('tr', {}, h('th', {}, 'Id'), h('th', {}, 'Subject'), h('th', {}, 'Feature'), h('th', {}, 'Enabled'), h('th', {}, 'Per txn'), h('th', {}, 'Daily'), h('th', {}, 'Ccy'), h('th', {})), ents.map(row)),
    can ? h('div', { class: 'row card', style: { marginTop: '12px', maxWidth: '640px' } }, subj, feat, h('button', { class: 'btn', onclick: async () => { const [t, sid] = subj.value.split(':'); await api('/entitlements/E' + Date.now().toString().slice(-6), { method: 'PUT', body: { subjectType: t, subjectId: sid, feature: feat.value, enabled: true, currency: 'KWD' } }); go('entitlements'); } }, 'Add rule')) : null);
}

// ---------------- staff & audit ----------------
async function accessView() {
  const [staff, audit] = await Promise.all([has('admin') ? api('/staff') : Promise.resolve(null), api('/audit')]);
  return h('div', {}, h('h1', {}, 'Staff & audit'), h('p', { class: 'sub' }, 'Console users (federated to the bank IdP in production) and the hash-chained audit trail.'),
    staff ? h('table', {}, h('tr', {}, h('th', {}, 'User'), h('th', {}, 'Name'), h('th', {}, 'Roles'), h('th', {}, 'Status')), staff.map(s => h('tr', {}, h('td', {}, s.username), h('td', {}, s.name), h('td', {}, s.roles.map(r => tag(r))), h('td', {}, statusTag(s.active ? 'ACTIVE' : 'DISABLED'))))) : h('p', { class: 'muted' }, 'Staff list requires the admin role.'),
    h('h2', {}, 'Audit trail'), h('table', {}, h('tr', {}, h('th', {}, 'Time'), h('th', {}, 'Actor'), h('th', {}, 'Action'), h('th', {}, 'Entity'), h('th', {}, 'Hash')), audit.map(a => h('tr', {}, h('td', {}, fmt(a.ts)), h('td', {}, a.actor), h('td', {}, a.action), h('td', { class: 'mono' }, a.entity), h('td', { class: 'mono muted' }, a.hash)))));
}

const VIEWS = { dashboard, insights: insightsView, customers: customersView, c360, screens: screensList, screen: screenBuilder, journeys: journeysView, themes: themesView, segments: segmentsView, widgets: widgetsView, releases: releasesView, entitlements: entitlementsView, access: accessView };
// keep sidebar highlight for sub-views
const _shell = shell;
shell = function (c) { const v = S.view; if (v === 'screen') S.view = 'screens'; if (v === 'c360') S.view = 'customers'; _shell(c); S.view = v; };
boot();
