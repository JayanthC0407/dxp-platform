// Brings an existing Studio database up to LOAN_POC.md phase 2, without
// `--reset` (which would wipe releases, drafts and audit):
//   1. the AppWidget registry entry gets the loan screens' block names;
//   2. the screens `loans`, `loan_detail`, `loan_transactions` (phase 2), the
//      Loan Repayment journey `loan_repay` and its screens (phase 3) are
//      saved as drafts (any that already exist are left alone).
// Nothing goes live here: a maker submits a release and a checker approves
// it in the console, as for any change.
//
//   node scripts/add-loan-screens.js
//   BASE=https://studio.example:8090 ADMIN_USER=... ADMIN_PASSWORD=... node scripts/add-loan-screens.js
//
// ADMIN_USER / ADMIN_PASSWORD default to the seed's demo admin. Needs a staff
// user with the admin role (the registry is admin-only).
const { widgets, LOAN_SCREENS, LOAN_REPAY } = require('../src/seed');

const BASE = (process.env.BASE || 'http://localhost:8090').replace(/\/$/, '');
const USER = process.env.ADMIN_USER || 'admin';
const PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
// A self-signed certificate on a test server: set ALLOW_SELF_SIGNED=1.
if (process.env.ALLOW_SELF_SIGNED === '1') process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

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

  // 1. Registry: AppWidget with the loan block names.
  const appWidget = widgets.find(w => w.type === 'AppWidget');
  const reg = await call('/widgets', { method: 'POST', token, body: appWidget });
  if (reg.status !== 200) throw new Error(`registry update refused (${reg.status}): ${JSON.stringify(reg.body)}`);
  console.log(`ok - AppWidget names: ${appWidget.props.name.values.join(', ')}`);

  // 2. Loan screens and the repayment journey's screens, then the journey
  //    (it may only name screens that exist), all as drafts.
  const repay = LOAN_REPAY();
  const items = [
    ...Object.entries({ ...LOAN_SCREENS(), ...repay.screens }).map(([id, json]) => ['screens', id, json]),
    ['journeys', repay.journey.id, repay.journey],
  ];
  for (const [kind, id, json] of items) {
    const label = `${kind.slice(0, -1)} "${id}"`;
    const existing = await call(`/${kind}/${id}`, { token });
    if (existing.status === 200) { console.log(`skip - ${label} already exists`); continue; }
    const saved = await call(`/${kind}/${id}`, { method: 'PUT', token, body: { json } });
    if (saved.status !== 200) throw new Error(`saving ${label} refused (${saved.status}): ${JSON.stringify(saved.body)}`);
    const warnings = saved.body.warnings || [];
    console.log(`ok - draft ${label} saved${warnings.length ? ` with warnings: ${warnings.join('; ')}` : ''}`);
  }
  console.log('\nNext: in the console, submit a release (maker) and approve it (checker).');
})().catch(e => { console.error('FAIL:', e.message); process.exit(1); });
