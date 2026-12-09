// Publish-time checks (blueprint section 6): widget registry, props, actions, references, journey safety.
const ACTIONS = ['navigate', 'back', 'startJourney', 'next', 'finish', 'cancelJourney', 'setState', 'refresh', 'openUrl', 'toast', 'logout', 'nativeRoute'];
// CONTRACT-OBDX §7: the Demo Bank app's route table for obdx-1. Keep in step with the app.
const NATIVE_ROUTES = ['/home', '/transfer', '/accounts', '/accounts/loans', '/accounts/term-deposits', '/cards/credit', '/bills',
  // One loan, by its opaque id: `"args": {"id": "{{args.id}}"}`.
  '/accounts/loans/detail', '/accounts/loans/repay'];
// CONTRACT-OBDX §6: data sources the app resolves (against OBDX). Keep in step with the app.
// Where a journey's declared answers may go (CONTRACT-OBDX §5.1). 'insights' = a JOURNEY_ANSWER
// event shown in the console. Add 'obdx' here once the app's tasks send answers to OBDX.
const ANSWER_DESTINATIONS = ['insights'];
const DATA_SOURCES = ['customer.profile', 'accounts.list', 'txn.history', 'cards.list', 'payees.list',
  // Loans: the list, its totals, and one loan by `params.id` (`l1` ...).
  'loans.list', 'loans.summary', 'loan.detail',
  // Loan Repayment journey: one loan's outstanding (`params.id`), and the accounts it may be paid from (`s1` ...).
  'loan.outstanding', 'loan.repay.accounts'];
// CONTRACT-OBDX §5: journey tasks the app runs (against OBDX), from the task catalog.
const { TASKS } = require('./tasks');
// CONTRACT-OBDX §2, §3: a minimum app version is a plain x.y.z.
const VERSION = /^\d+\.\d+\.\d+$/;
const URL_ALLOW =[/^https:\/\/([a-z0-9-]+\.)*bankone\.example(\/|$)/i, /^https:\/\/([a-z0-9-]+\.)*profinch\.com(\/|$)/i];

function checkAction(a, where, refs, errors) {
  if (!a || typeof a !== 'object') return errors.push(`${where}: action must be an object`);
  if (!ACTIONS.includes(a.type)) return errors.push(`${where}: unknown action "${a.type}"`);
  if (a.type === 'navigate' && !refs.screens.has(a.screen)) errors.push(`${where}: navigate target "${a.screen}" does not exist`);
  if (a.type === 'startJourney' && !refs.journeys.has(a.journey)) errors.push(`${where}: journey "${a.journey}" does not exist`);
  if (a.type === 'nativeRoute' && !NATIVE_ROUTES.includes(a.route)) errors.push(`${where}: nativeRoute "${a.route}" is not in the app's route table (${NATIVE_ROUTES.join(', ')})`);
  if (a.type === 'openUrl' && !URL_ALLOW.some(r => r.test(a.url || ''))) errors.push(`${where}: URL "${a.url}" is not on the allow-list`);
}

function checkScreen(json, widgets, refs) {
  const errors = [];
  if (!json || typeof json !== 'object') return ['screen must be a JSON object'];
  if (!json.id) errors.push('screen.id is required');
  if (!json.root) errors.push('screen.root is required');
  if (json.minAppVersion !== undefined && !VERSION.test(String(json.minAppVersion))) errors.push(`screen.minAppVersion "${json.minAppVersion}" must look like 1.2.3`);
  for (const [alias, d] of Object.entries(json.data || {})) {
    const source = d && typeof d === 'object' ? d.source : d;
    if (!DATA_SOURCES.includes(source)) errors.push(`data.${alias}: source "${source}" is not one the app provides (${DATA_SOURCES.join(', ')})`);
  }
  const byType = Object.fromEntries(widgets.map(w => [w.type, w]));
  const walk = (n, path) => {
    if (!n || typeof n !== 'object') return errors.push(`${path}: node must be an object`);
    if (n.span !== undefined && n.span !== 'full') errors.push(`${path}: span must be "full" (or left out)`);
    const minV = n.visibleIf && n.visibleIf.minAppVersion;
    if (minV !== undefined && !VERSION.test(String(minV))) errors.push(`${path}: visibleIf.minAppVersion "${minV}" must look like 1.2.3`);
    const w = byType[n.type];
    if (!w) return errors.push(`${path}: widget "${n.type}" is not in the registry`);
    if (w.status !== 'active') errors.push(`${path}: widget "${n.type}" is ${w.status}`);
    for (const [k, v] of Object.entries(n.props || {})) {
      const spec = w.props[k];
      if (!spec) { errors.push(`${path}.${n.type}: unknown prop "${k}"`); continue; }
      if (spec.type === 'enum' && v !== undefined && !spec.values.includes(v)) errors.push(`${path}.${n.type}.${k}: "${v}" is not one of ${spec.values.join(', ')}`);
      if (spec.type === 'number' && typeof v !== 'number') errors.push(`${path}.${n.type}.${k}: must be a number`);
      if (spec.type === 'boolean' && typeof v !== 'boolean') errors.push(`${path}.${n.type}.${k}: must be true/false`);
      if (Array.isArray(v)) v.forEach((it, i) => { if (it && it.action) checkAction(it.action, `${path}.${n.type}.${k}[${i}]`, refs, errors); });
    }
    for (const [ev, a] of Object.entries(n.on || {})) {
      if (!w.events.includes(ev)) errors.push(`${path}.${n.type}: does not emit "${ev}"`);
      checkAction(a, `${path}.${n.type}.on.${ev}`, refs, errors);
    }
    if (n.children && !w.container) errors.push(`${path}.${n.type}: cannot have children`);
    (n.children || []).forEach((c, i) => walk(c, `${path}.${n.type}[${i}]`));
  };
  if (json.root) walk(json.root, json.id || 'screen');
  return errors;
}

function checkJourney(json, refs) {
  const errors = [];
  if (!json.steps || !json.start) return ['journey needs "start" and "steps"'];
  if (!json.steps[json.start]) errors.push(`start step "${json.start}" does not exist`);
  for (const [name, s] of Object.entries(json.steps)) {
    if (!s.screen && !s.task) errors.push(`step "${name}": needs a screen or a task`);
    if (s.screen && !refs.screens.has(s.screen)) errors.push(`step "${name}": screen "${s.screen}" does not exist`);
    for (const k of ['next', 'onSuccess', 'onError', 'onChallenge']) if (s[k] && !json.steps[s[k]]) errors.push(`step "${name}": ${k} target "${s[k]}" does not exist`);
    if (s.screen && !s.terminal && !s.next) errors.push(`step "${name}": non-terminal screen step needs "next"`);
    if (s.task && (!s.onSuccess || !s.onError)) errors.push(`step "${name}": task step needs onSuccess and onError`);
    if (s.task && !TASKS.includes(s.task)) errors.push(`step "${name}": task "${s.task}" is not one the app runs (${TASKS.join(', ')})`);
    // `onChallenge`: where a task goes when OBDX asks for a step-up (an OTP). It must be a screen that leads back to a task.
    if (s.onChallenge && json.steps[s.onChallenge] && !json.steps[s.onChallenge].screen) errors.push(`step "${name}": onChallenge target "${s.onChallenge}" must be a screen step (the OTP screen)`);
  }
  // Money-movement safety: every path from the start to a `<x>.submit` task must go through its `<x>.validate` task,
  // because the app pays only what validate checked. A review screen is the bank's choice, not a rule.
  for (const [name, s] of Object.entries(json.steps)) {
    if (!s.task || !/\.submit$/.test(s.task)) continue;
    const check = s.task.replace(/\.submit$/, '.validate');
    const seen = new Set(), queue = [json.start];
    let bypass = false;
    while (queue.length && !bypass) {
      const n = queue.shift();
      const x = json.steps[n];
      if (!x || seen.has(n)) continue;
      if (n === name) { bypass = true; break; }
      seen.add(n);
      // Past a validate step, only its success edge counts as checked.
      const edges = x.task === check ? ['onError', 'onChallenge'] : ['next', 'onSuccess', 'onError', 'onChallenge'];
      for (const k of edges) if (x[k]) queue.push(x[k]);
    }
    if (bypass) errors.push(`step "${name}": "${s.task}" can be reached without "${check}" first. Put a "${check}" step before it on every path (it checks the amount and account; only what it checked is paid)`);
  }
  if (json.answers !== undefined) checkAnswers(json, refs, errors);
  return errors;
}

// Declared answers (CONTRACT-OBDX §5.1): fixed choices only, sent where allowed, and asked by a
// SelectList on one of the journey's screens whose items are exactly those choices.
function checkAnswers(json, refs, errors) {
  if (!json.answers || typeof json.answers !== 'object' || Array.isArray(json.answers)) return errors.push('answers: must be an object keyed by field');
  const code = /^[a-z0-9_]{1,40}$/;
  const selects = [];
  const walk = (n) => { if (!n || typeof n !== 'object') return; if (n.type === 'SelectList') selects.push(n); (n.children || []).forEach(walk); };
  for (const s of Object.values(json.steps)) if (s.screen && refs.screenJson) { const doc = refs.screenJson(s.screen); if (doc) walk(doc.root); }
  for (const [field, a] of Object.entries(json.answers)) {
    const at = `answers.${field}`;
    if (!/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(field)) errors.push(`${at}: field name must be letters, digits or _`);
    if (!a || typeof a !== 'object') { errors.push(`${at}: must be an object`); continue; }
    if (typeof a.label !== 'string' || !a.label.trim() || a.label.length > 80) errors.push(`${at}.label: required, up to 80 characters`);
    const ch = Array.isArray(a.choices) ? a.choices : [];
    if (ch.length < 2 || ch.length > 30) errors.push(`${at}.choices: give 2 to 30 choices`);
    const ids = ch.map(c => c && c.id);
    ch.forEach((c, i) => {
      if (!c || !code.test(c.id || '')) errors.push(`${at}.choices[${i}].id: lower-case letters, digits or _ (up to 40)`);
      if (!c || typeof c.name !== 'string' || !c.name.trim()) errors.push(`${at}.choices[${i}].name: required`);
    });
    if (new Set(ids).size !== ids.length) errors.push(`${at}.choices: ids must be unique`);
    const send = Array.isArray(a.send) ? a.send : [];
    if (!send.length) errors.push(`${at}.send: say where it goes (${ANSWER_DESTINATIONS.join(', ')})`);
    for (const d of send) if (!ANSWER_DESTINATIONS.includes(d)) errors.push(`${at}.send: "${d}" is not one of ${ANSWER_DESTINATIONS.join(', ')}`);
    if (!refs.screenJson) continue;
    const asked = selects.filter(n => (n.props || {}).field === field);
    if (!asked.length) { errors.push(`${at}: no SelectList with field "${field}" on this journey's screens`); continue; }
    for (const n of asked) {
      const items = (n.props || {}).items;
      const key = (n.props || {}).valueKey || 'id';
      if (!Array.isArray(items)) { errors.push(`${at}: its SelectList must list the choices itself (not a data binding)`); continue; }
      const got = items.map(it => it && it[key]);
      if (got.length !== ids.length || got.some(v => !ids.includes(v))) errors.push(`${at}: the SelectList's items must be exactly the declared choices (${ids.join(', ')})`);
    }
  }
  return errors;
}

function checkTheme(json) {
  const errors = [];
  const hex = /^#[0-9A-Fa-f]{6}$/;
  for (const k of ['primary', 'onPrimary', 'background', 'surface', 'onSurface', 'muted', 'success', 'danger']) if (!hex.test((json.colors || {})[k] || '')) errors.push(`theme.colors.${k} must be #RRGGBB`);
  if (typeof json.radius !== 'number') errors.push('theme.radius must be a number');
  return errors;
}

module.exports = { checkScreen, checkJourney, checkTheme, ACTIONS, NATIVE_ROUTES, DATA_SOURCES, TASKS, ANSWER_DESTINATIONS };
