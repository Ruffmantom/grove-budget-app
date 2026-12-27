'use strict';
const $ = (s) => document.querySelector(s),
  main = $('#main'),
  modal = $('#modal');
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const icon = (k, n = 18) =>
  `<svg width="${n}" height="${n}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">${icons[k] || icons.tag}</svg>`;
const btn = (a, b, c = 'btn', l = '') =>
  `<button type="button" class="${c}" data-act="${esc(a)}"${l ? ` title="${esc(l)}" aria-label="${esc(l)}"` : ''}>${b}</button>`;
const usd = (n) =>
  (n < 0 ? '−' : '') +
  '$' +
  (Math.abs(n) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const editable = (n) => (n / 100).toFixed(2).replace(/\.00$/, '');
const sum = (a, f = (x) => x) => a.reduce((s, v) => s + f(v), 0);
const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
let today = iso(new Date()),
  now = today.slice(0, 7);
const monthTitle = (k) =>
  new Date(k + '-01T12:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
const shortDate = (k) =>
  new Date(k + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const move = (k, n) => {
  const d = new Date(k + '-01T12:00');
  d.setMonth(d.getMonth() + n);
  return iso(d).slice(0, 7);
};
const uid = () => crypto.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
const groups = ['Essentials', 'Lifestyle', 'Debt', 'Savings', 'Giving', 'Other'];
const colors = ['#308567', '#eaa945', '#9984cf', '#68afcf', '#eb8776', '#899c9f'];
const defaults = [
  ['housing', 'Housing', 0, 'house'],
  ['food', 'Groceries', 0, 'shopping-basket'],
  ['utilities', 'Utilities', 0, 'zap'],
  ['transport', 'Transportation', 0, 'car-front'],
  ['health', 'Health & pharmacy', 0, 'heart-pulse'],
  ['insurance', 'Insurance', 0, 'shield-check'],
  ['dining', 'Dining out', 1, 'utensils'],
  ['shopping', 'Shopping', 1, 'shopping-bag'],
  ['leisure', 'Entertainment', 1, 'ticket'],
  ['pets', 'Pets', 1, 'paw-print'],
  ['debt', 'Debt payments', 2, 'credit-card'],
  ['saving', 'Emergency fund', 3, 'piggy-bank'],
  ['giving', 'Giving', 4, 'heart'],
  ['other', 'Other', 5, 'shapes'],
];
const makeMonth = () => ({
  income: 0,
  cats: defaults.map(([id, name, group, icon]) => ({ id, name, group, icon, amount: 0 })),
  tx: [],
});
const fresh = () => ({
  version: 1,
  months: {},
  current: now,
  theme: 'system',
  fund: 0,
  target: 100000,
  extra: 0,
  debts: [],
  payroll: null,
});
function sample() {
  const db = fresh(),
    m = makeMonth();
  db.demo = true;
  db.fund = 65000;
  db.months[now] = m;
  m.income = 520000;
  db.debts = [
    { id: uid(), name: 'Credit card', balance: 82000, min: 5000 },
    { id: uid(), name: 'Car loan', balance: 580000, min: 27500 },
  ];
  db.extra = 10000;
  const limits = [1650, 550, 240, 400, 120, 150, 200, 225, 115, 75, 425, 400, 225, 100];
  m.cats.forEach((c, i) => (c.amount = limits[i] * 100));
  const examples = [
    ['Trader Joe’s', -68.42, 'food'],
    ['Shell', -42.15, 'transport'],
    ['Paycheck', 2600, 'income'],
    ['Morning Coffee', -6.5, 'dining'],
    ['City Electric', -95.22, 'utilities'],
    ['Grocery Market', -134.36, 'food'],
    ['Bookshop', -135.1, 'shopping'],
    ['Volunteer Center', -150, 'giving'],
    ['Neighborhood Pharmacy', -28.66, 'health'],
    ['Auto payment', -275, 'debt'],
    ['Grocery Market', -82.35, 'food'],
    ['Streaming subscription', -14.99, 'leisure'],
    ['Emergency savings', -250, 'saving'],
    ['Fuel station', -65, 'transport'],
    ['Lunch', -38, 'dining'],
    ['Rent', -1650, 'housing'],
    ['Paycheck', 2600, 'income'],
  ];
  m.tx = examples.map(([name, x, cat], i) => ({
    id: uid(),
    name,
    value: Math.round(x * 100),
    cat,
    date: now + '-' + String(Math.max(1, Math.min(24, Number(today.slice(-2))) - i)).padStart(2, '0'),
  }));
  return db;
}
const storeKey = 'grove-v1:' + location.pathname.replace(/index\.html$/, '');
let db,
  saved = true,
  stored = null;
try {
  stored = localStorage.getItem(storeKey);
  db = stored ? validate(JSON.parse(stored)) : sample();
} catch {
  db = sample();
  saved = false;
}
const routeTabs = { overview: 'Overview', budget: 'Budget', paycheck: 'Paycheck', transactions: 'Transactions', goals: 'Goals' };
function routeFromHash() {
  const [name, routeMonth] = location.hash.replace(/^#/, '').split('/');
  return {
    tab: routeTabs[(name || '').toLowerCase()] || 'Overview',
    month: /^\d{4}-(0[1-9]|1[0-2])$/.test(routeMonth || '') ? routeMonth : null,
  };
}
const initialRoute = routeFromHash();
let key = initialRoute.month || db.current,
  tab = location.hash ? initialRoute.tab : 'Overview',
  filter = '',
  query = '',
  stage = null;
const month = () => db.months[key] || makeMonth();
const getCat = (m, id) =>
  m.cats.find((c) => c.id === id) ||
  {
    income: { name: 'Income', icon: 'arrow-down-left' },
    transfer: { name: 'Transfer', icon: 'arrow-left-right' },
  }[id] || { name: 'Other', icon: 'tag' };
function stats(m) {
  const used = new Map(m.cats.map((c) => [c.id, 0]));
  let income = 0,
    transfer = 0;
  for (let x of m.tx) {
    if (x.cat === 'income') income += x.value;
    else if (x.cat === 'transfer') transfer += x.value;
    else used.set(x.cat, used.get(x.cat) - x.value);
  }
  const byGroup = groups.map((_, i) =>
    sum(
      m.cats.filter((c) => c.group === i),
      (c) => used.get(c.id),
    ),
  );
  const assigned = sum(m.cats, (c) => c.amount),
    spent = sum(byGroup);
  return { used, income, transfer, assigned, spent, byGroup, left: m.income - assigned };
}
function validate(d) {
  const str = (x) => typeof x === 'string' && x.length > 0 && x.length < 900;
  const validId = (x) => str(x) && /^[a-z0-9_-]+$/i.test(x);
  const cash = (x) => Number.isSafeInteger(x) && x >= 0 && x <= 1e11;
  const validMonth = (x) => typeof x === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(x);
  if (
    d?.version !== 1 ||
    !validMonth(d.current) ||
    !d.months ||
    typeof d.months !== 'object' ||
    Array.isArray(d.months) ||
    ![d.fund, d.extra, d.target].every(cash) ||
    !d.target ||
    !Array.isArray(d.debts) ||
    d.debts.some((x) => !validId(x.id) || !str(x.name) || !cash(x.balance) || !cash(x.min))
  )
    throw Error('Invalid Grove backup.');
  for (const [k, m] of Object.entries(d.months)) {
    if (
      !validMonth(k) ||
      !cash(m.income) ||
      !Array.isArray(m.cats) ||
      !Array.isArray(m.tx) ||
      m.cats.some(
        (c) =>
          !str(c.name) ||
          !validId(c.id) ||
          !validId(c.icon) ||
          !Number.isInteger(c.group) ||
          !groups[c.group] ||
          !cash(c.amount),
      )
    )
      throw Error('Invalid month or category.');
    const ids = new Set(m.cats.map((c) => c.id));
    if (
      ids.size !== m.cats.length ||
      ids.has('income') ||
      ids.has('transfer') ||
      defaults.some(([id]) => !ids.has(id)) ||
      m.tx.some(
        (t) =>
          !validId(t.id) ||
          !str(t.name) ||
          !cash(Math.abs(t.value)) ||
          !str(t.date) ||
          dayKey(t.date) !== t.date ||
          !t.date.startsWith(k) ||
          (!ids.has(t.cat) && !['income', 'transfer'].includes(t.cat)),
      )
    )
      throw Error('Invalid transaction or category.');
  }
  // Version-1 backups created before payroll had no payroll property.
  if (d.payroll === undefined) d.payroll = null;
  if (!['system', 'light', 'dark'].includes(d.theme)) d.theme = 'system';
  if (d.payroll !== null && typeof payrollValidateData === 'function') payrollValidateData(d.payroll);
  return d;
}
function applyTheme() {
  const dark = db.theme === 'dark' || (db.theme !== 'light' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('meta[name="theme-color"]')?.setAttribute('content', dark ? '#111a15' : '#165442');
}
const systemThemeQuery = window.matchMedia?.('(prefers-color-scheme: dark)');
systemThemeQuery?.addEventListener?.('change', () => { if (db.theme === 'system') applyTheme(); });
applyTheme();
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 3800);
}
function commit(message, go = tab) {
  db.current = key;
  try {
    if (localStorage.getItem(storeKey) !== stored) throw Error('conflict');
    let next = JSON.stringify(db);
    localStorage.setItem(storeKey, next);
    stored = next;
    saved = true;
  } catch {
    saved = false;
  }
  if (modal.open) modal.close();
  stage = null;
  tab = go;
  applyTheme();
  render();
  setRoute(go, key);
  if (message) toast(message);
}
function setRoute(nextTab = tab, nextMonth = key) {
  const name = Object.keys(routeTabs).find((k) => routeTabs[k] === nextTab) || 'overview';
  const next = `#${name}/${nextMonth}`;
  if (location.hash !== next) location.hash = next;
}
window.addEventListener('hashchange', () => {
  const route = routeFromHash();
  tab = route.tab;
  if (route.month) key = route.month;
  filter = query = '';
  render();
  scrollTo(0, 0);
});
function refreshLocalToday() {
  const next = iso(new Date());
  if (next !== today) {
    today = next;
    now = next.slice(0, 7);
    render();
  }
}
window.addEventListener('focus', refreshLocalToday);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshLocalToday(); });
setInterval(refreshLocalToday, 60000);
window.addEventListener('storage', (e) => {
  if (e.key === storeKey || e.key === null) {
    saved = false;
    render();
  }
});
const nav = [
  ['Overview', 'layout-dashboard'],
  ['Budget', 'wallet'],
  ['Paycheck', 'clock-3'],
  ['Transactions', 'arrow-left-right'],
  ['Goals', 'target'],
];
const bar = (v, n, col = 'var(--leaf)') =>
  `<div class="track"><span style="width:${Math.min(100, Math.max(0, n ? (v * 100) / n : v > 0 ? 100 : 0))}%;background:${v > n ? '#ce6354' : col}"></span></div>`;
const badge = (i, g = 0) => `<span class="badge tone${g}">${icon(i, 20)}</span>`;
function render() {
  const m = month(),
    s = stats(m);
  $('nav').innerHTML = nav
    .map(([t, i]) => btn('tab:' + t, icon(i, 17) + t, tab === t ? 'active' : ''))
    .join('');
  $('#tools').innerHTML =
    (db.demo
      ? btn('start', '<i></i>Sample data ' + icon('chevron-down', 14), 'demo')
      : btn(
          'settings',
          icon(saved ? 'hard-drive' : 'triangle-alert', 16) + (saved ? 'Saved locally' : 'Save failed'),
          'saved ' + (saved ? '' : 'red'),
        )) + btn('settings', icon('settings', 21), 'square', 'Settings and backups');
  const title = tab === 'Overview' ? 'Monthly overview' : tab === 'Budget' ? 'Monthly budget' : tab;
  const monthNav = `<div class="month">${btn('prev', icon('chevron-left', 16), '', 'Previous month')}${btn('month', monthTitle(key), 'chooser', 'Choose month')}${btn('next', icon('chevron-right', 16), '', 'Next month')}</div>`;
  const action =
    tab === 'Goals'
      ? btn('debt', icon('plus') + 'Add debt', 'btn primary')
      : tab === 'Paycheck'
        ? btn('payroll:entry:work', icon('plus', 19) + 'Log time', 'btn primary')
      : btn('import', icon('upload', 17) + 'Import', 'btn') +
        btn('tx', icon('plus', 19) + 'Add transaction', 'btn primary');
  main.innerHTML =
    (!saved
      ? `<div class="warning">Changes are only in memory. Download a backup in Settings before reloading. Check storage permissions, available space or changes in other tabs.</div>`
      : '') +
    `<div class="titlebar"><div class="heading"><h1>${title}</h1>${tab === 'Goals' ? '' : monthNav}</div><div class="actions flex gap-2.5">${action}</div></div>` +
    (tab === 'Overview'
      ? overview(m, s)
      : tab === 'Budget'
        ? budget(m, s)
        : tab === 'Paycheck'
          ? paycheckPage()
        : tab === 'Goals'
          ? goals(m, s)
          : activity(m, s)) +
    `<footer>${db.demo ? `You're exploring a sample budget. ${btn('start', 'Start my budget', 'link')}` : `${icon('lock-keyhole', 14)} Stored in this browser ${btn('settings', 'Manage data', 'link')}`}</footer>`;
  if (tab === 'Paycheck') payrollInitializePreview();
}
function overview(m, s) {
  const show = m.cats.filter((c) => c.amount || s.used.get(c.id));
  return `<div class="dashboard"><section class="hero">
 <div class="flex items-center gap-2">${s.left < 0 ? 'Over budget' : s.left === 0 && m.income ? 'Fully budgeted' : 'Left to budget'}${btn('info', icon('info', 16), '', 'About your budget')}</div>
 <div class="big">${usd(Math.abs(s.left))}</div>
 ${btn(!m.income ? 'income' : 'assign', (!m.income ? 'Set income' : s.left > 0 ? 'Assign money' : 'Edit budget') + icon('arrow-up-right', 16), 'lightBtn')}
 <div class="figures">${[
   ['Planned income', m.income],
   ['Budgeted', s.assigned],
   ['Income received', s.income],
 ]
   .map(
     ([name, v], i) =>
       `<div><small>${name}${i ? '' : btn('income', icon('pencil', 13), '', 'Edit income')}</small><strong>${usd(v)}</strong></div>`,
   )
   .join('')}</div></section>
 ${chart(s)}
 <section class="card listCard"><div class="cardTitle"><h2>Budget categories</h2>${btn('tab:Budget', 'View budget ' + icon('arrow-right', 16), 'link')}</div>
 ${categoryRows(m, s, (show.length ? show : m.cats).slice(0, 7))}
 </section>
 <div class="stack flex flex-col gap-5 min-w-0"><section class="card recent"><div class="cardTitle"><h2>Recent transactions</h2>${btn('tab:Transactions', 'View all ' + icon('arrow-right', 16), 'link')}</div>${rows(m, sorted(m).slice(0, 5))}</section>${fundCard()}${payrollSummaryCard()}</div></div>`;
}
function chart(s) {
  const amount = sum(s.byGroup, (v) => Math.max(v, 0)),
    parts = groups
      .map((g, i) => ({ g, v: Math.max(0, s.byGroup[i]), i }))
      .filter((o) => o.v)
      .sort((a, b) => b.v - a.v);
  let start = 0;
  const arcs = parts
    .map(({ i, v }) => {
      let p = (v / amount) * 100,
        gap = parts.length > 1 ? Math.min(p / 3, 0.74) : 0,
        at = start;
      start += p;
      return `<circle cx="70" cy="70" r="59" fill="none" stroke="${colors[i]}" stroke-width="17" pathLength="100" stroke-dasharray="${p - gap} ${100 - p + gap}" stroke-dashoffset="${-at}" transform="rotate(-90 70 70)"/>`;
    })
    .join('');
  return `<section class="card chart"><div class="cardTitle"><h2>Spending breakdown</h2>${btn('breakdown', icon('arrow-up-right', 17), 'square small', 'View spending details')}</div>
 <div class="donutWrap"><div class="donut"><svg viewBox="0 0 140 140" aria-hidden="true">${arcs || '<circle cx="70" cy="70" r="59" fill="none" stroke="#edf2ef" stroke-width="17"/>'}</svg><div><small>${s.spent < 0 ? 'Net credit' : 'Total spent'}</small><b>${usd(Math.abs(s.spent))}</b></div></div>
 <div class="legend">${parts.length ? parts.map(({ g, v, i }) => `<div><i style="background:${colors[i]}"></i><span>${g}</span><b>${Math.round((v / amount) * 100)}%</b></div>`).join('') : '<p>Import a statement or add a transaction to see your spending.</p>'}</div></div></section>`;
}
function categoryRows(m, s, list) {
  return (
    `<div class="catRow labels"><span>Category</span><span>Planned</span><span>Spent</span><span>Remaining</span></div>` +
    list
      .map((c) => {
        const v = s.used.get(c.id),
          left = c.amount - v;
        return btn(
          'cat:' + c.id,
          `<div class="flex items-center gap-3 min-w-0">${badge(c.icon, c.group)}<div class="catData"><b>${esc(c.name)}</b>${bar(v, c.amount, colors[c.group])}</div></div><span>${usd(c.amount)}</span><span>${usd(v)}</span><strong class="${left < 0 ? 'red' : 'green'}">${usd(left)}</strong>`,
          'catRow',
        );
      })
      .join('')
  );
}
function budget(m, s) {
  return `<div class="card summary">${[
    ['Planned income', m.income],
    ['Budgeted', s.assigned],
    [s.left < 0 ? 'Over budget' : 'Left to budget', Math.abs(s.left)],
  ]
    .map(
      ([n, x], i) =>
        `<div><p>${n}</p><h2 class="${i === 2 ? (s.left < 0 ? 'red' : 'green') : ''}">${usd(x)}</h2></div>`,
    )
    .join(
      '',
    )}${btn('income', icon('pencil', 15) + 'Edit income')}${btn('assign', 'Assign money', 'btn primary')}</div>
 <div class="toolbar flex gap-2 flex-wrap">${btn('copy', icon('copy', 16) + 'Copy plan')}${btn('category', icon('plus', 17) + 'New category')}</div>
 <section class="card listCard"><div class="cardTitle"><h2>Monthly plan</h2>${btn('info', icon('info', 18), 'square small', 'About budgeting')}</div>
 ${groups
   .map((g, i) => {
     let l = m.cats.filter((c) => c.group === i);
     return l.length
       ? `<div class="groupTitle">${g}<b>${usd(sum(l, (c) => c.amount))}</b></div>` + categoryRows(m, s, l)
       : '';
   })
   .join('')}</section>${payrollSummaryCard()}`;
}
const sorted = (m) => [...m.tx].sort((a, b) => b.date.localeCompare(a.date));
function rows(m, list) {
  return list.length
    ? list
        .map((x) => {
          const c = getCat(m, x.cat);
          return btn(
            'tx:' + x.id,
            `${badge(c.icon, x.cat === 'transfer' ? 5 : c.group)}<div class="flex-1 min-w-0 text-left"><b class="block truncate">${esc(x.name)}</b><small class="block truncate">${shortDate(x.date)} · ${esc(c.name)}</small></div><b class="${x.value > 0 ? 'green' : ''}">${x.value > 0 ? '+' : ''}${usd(x.value)}</b>`,
            'txRow',
          );
        })
        .join('')
    : `<div class="empty">${icon('receipt-text', 28)}<p>${filter || query ? 'No matching transactions' : 'No transactions yet'}</p>${btn('tx', 'Add transaction', 'link')}</div>`;
}
function options(list, chosen) {
  return list
    .map(([v, n]) => `<option value="${esc(v)}"${v === chosen ? ' selected' : ''}>${esc(n)}</option>`)
    .join('');
}
const catOpts = (m, selected, all = false) =>
  options(
    [
      ...(all
        ? [
            ['income', 'Income'],
            ['transfer', 'Transfer'],
          ]
        : []),
      ...m.cats.map((c) => [c.id, c.name]),
    ],
    selected,
  );
function txList(m) {
  const l = sorted(m).filter(
    (x) => (!filter || x.cat === filter) && x.name.toLowerCase().includes(query.toLowerCase().trim()),
  );
  return `<div class="flex justify-between text-sm font-medium py-3"><span>${l.length} transactions</span><span>Net ${usd(sum(l, (x) => x.value))}</span></div>${rows(m, l)}`;
}
function activity(m, s) {
  return `<section class="card summary">${[
    ['Income', s.income],
    ['Net spending', s.spent],
    ['Net transfers', s.transfer],
    ['Cash change', s.income - s.spent + s.transfer],
  ]
    .map(([n, v]) => `<div><p>${n}</p><h2>${usd(v)}</h2></div>`)
    .join('')}</section>
 <section class="card pad mt-5"><div class="grid gap-3 sm:grid-cols-2"><input id="search" type="search" placeholder="Search transactions" aria-label="Search transactions" value="${esc(query)}"><select id="filter" aria-label="Filter by category"><option value="">All categories</option>${catOpts(m, filter, true)}</select></div><div id="txList">${txList(m)}</div></section>`;
}
