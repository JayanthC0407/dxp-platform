// Brings an existing Studio's Home up to the two-column web layout, without
// `--reset`:
//   1. registers the `Grid` block (two columns on wide screens, one on phones,
//      like the app's own web Home);
//   2. saves a DRAFT of `home` as a flat `Grid` of independent cards. On web
//      the cards fill left to right, two per row (1st left, 2nd right, 3rd left
//      ...), and each column stacks on its own; full-width rows (Banner,
//      QuickActions) go last. The app's own cards go where the native web Home
//      has them (accounts, recent transactions, quick links left; spendings,
//      loans, cards, offers right); any other card goes left. A Home that was
//      grouped into left/right Columns is flattened the same way. Rearrange in
//      the builder: select a card and press "Move to right/left column".
// Nothing goes live here: a maker submits a release and a checker approves it
// in the console. To undo before releasing: Journeys/Screens → Discard.
//
//   node scripts/home-two-columns.js
//   BASE=http://127.0.0.1:8090 ADMIN_USER=admin ADMIN_PASSWORD=... node scripts/home-two-columns.js
//
// Needs a staff user with the admin role (the registry is admin-only), and an
// app build that has the Grid block (Demo Bank app, branch minakshi_dxp).
const { widgets } = require('../src/seed');

const BASE = (process.env.BASE || 'http://localhost:8090').replace(/\/$/, '');
const USER = process.env.ADMIN_USER || 'admin';
const PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
if (process.env.ALLOW_SELF_SIGNED === '1') process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const FULL_WIDTH = ['Banner', 'QuickActions', 'Text', 'Divider', 'Spacer'];
const RIGHT = ['spend-summary', 'loan-summary', 'credit-card', 'offers', 'loans-account-card'];

const call = async (path, { method = 'GET', body, token } = {}) => {
  const r = await fetch(`${BASE}/api/console/v1${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};

(async () => {
  const login = await call('/auth/login', { method: 'POST', body: { username: USER, password: PASSWORD } });
  if (!login.body.token) throw new Error(`login as ${USER} failed (${login.status}): ${JSON.stringify(login.body)}`);
  const token = login.body.token;

  // 1. Registry.
  const grid = widgets.find(w => w.type === 'Grid');
  const reg = await call('/widgets', { method: 'POST', token, body: grid });
  if (reg.status !== 200) throw new Error(`registry update refused (${reg.status}): ${JSON.stringify(reg.body)}`);
  console.log('ok - Grid block registered');

  // 2. Home draft.
  const home = await call('/screens/home', { token });
  if (home.status !== 200) throw new Error(`no "home" screen (${home.status})`);
  const json = home.body.draft;
  const root = json.root || {};
  if (root.type !== 'Column' && root.type !== 'Grid') throw new Error(`home's top block is "${root.type}": change it in the builder instead`);
  if (home.body.hasDraftChanges) console.log('note - home already had unreleased changes; they are kept in the new draft');
  // Every card on its own: unwrap any left/right Column groups (Grid children without span).
  const blocks = [];
  for (const c of root.children || []) {
    if (root.type === 'Grid' && c.type === 'Column' && c.span !== 'full') blocks.push(...(c.children || []));
    else blocks.push(c);
  }
  const left = [], right = [], full = [];
  for (const c of blocks) {
    const { span, ...block } = c;
    if (FULL_WIDTH.includes(block.type) || span === 'full') full.push({ ...block, span: 'full' });
    else (block.type === 'AppWidget' && RIGHT.includes(block.props && block.props.name) ? right : left).push(block);
  }
  // Pairs: L1, R1, L2, R2 ... A side that runs out is padded by the other side's cards, which then keep
  // alternating, so nothing leaves a hole.
  const cards = [];
  for (let i = 0; i < Math.max(left.length, right.length); i++) { if (left[i]) cards.push(left[i]); if (right[i]) cards.push(right[i]); }
  const children = [...cards, ...full];
  const same = JSON.stringify(children) === JSON.stringify(root.children) && root.type === 'Grid';
  if (same) { console.log('skip - home is already a flat two-column Grid'); return; }
  const next = { ...json, root: { type: 'Grid', props: { gap: (root.props && root.props.gap) || 20 }, children } };
  delete next.version;
  const saved = await call('/screens/home', { method: 'PUT', token, body: { json: next } });
  if (saved.status !== 200) throw new Error(`saving home refused (${saved.status}): ${JSON.stringify(saved.body)}`);
  const warnings = saved.body.warnings || [];
  console.log(`ok - draft "home" saved: ${cards.length} cards (left column ${left.length}, right column ${right.length}), full-width rows ${full.length}${warnings.length ? ` with warnings: ${warnings.join("; ")}` : ""}`);
  console.log('\nNext: in the console, check Screens → home, then submit a release (maker) and approve it (checker).');
})().catch(e => { console.error('FAIL:', e.message); process.exit(1); });
