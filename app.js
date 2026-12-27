function fundCard() {
  return `<section class="card pad fund"><div class="flex items-center gap-3 mb-4">${badge('piggy-bank', 0)}<div class="flex-1"><h2>Emergency fund</h2><p>${db.fund >= db.target ? 'Target reached' : usd(db.target - db.fund) + ' to go'}</p></div>${btn('fund', icon('pencil', 16), 'square small', 'Edit emergency fund')}</div>${bar(Math.min(db.fund, db.target), db.target)}<div class="flex justify-between mt-2 text-sm"><b>${usd(db.fund)}</b><span>of ${usd(db.target)}</span></div></section>`;
}
const orderedDebts = () => [...db.debts].sort((a, b) => a.balance - b.balance);
function goals(m, s) {
  const debts = orderedDebts(),
    first = debts.find((x) => x.balance > 0);
  const needs = sum(
      m.cats.filter((c) => c.group === 0),
      (c) => c.amount,
    ),
    paid = sum(debts, (d) => (d.balance ? d.min : 0)),
    allocated = sum(
      m.cats.filter((c) => c.group === 2),
      (c) => c.amount,
    );
  let extra = db.extra;
  return `<div class="dashboard"><div class="flex flex-col gap-5 min-w-0"><section class="card pad"><div class="cardTitle"><h2>Debt snowball</h2>${btn('extra', 'Edit extra payment', 'link')}</div>
 <p>Cover all minimums, then direct extra money to the smallest non-mortgage debt. Roll its payment into the next one when paid off.</p>
 <div class="summary mt-4 mb-3">${[
   ['Balance', sum(debts, (d) => d.balance)],
   ['Minimums', paid],
   ['Extra per month', db.extra],
 ]
   .map(([n, v]) => `<div><p>${n}</p><b>${usd(v)}</b></div>`)
   .join('')}</div>
 ${
   debts.length
     ? debts
         .map((d) => {
           let pay = Math.min(d.balance, d.min + extra);
           extra -= Math.max(0, pay - d.min);
           return btn(
             'debt:' + d.id,
             `${badge(d.balance ? 'credit-card' : 'check', 2)}<div class="flex-1 min-w-0 text-left"><b class="block truncate">${esc(d.name)}</b><small>${d.balance ? (first === d ? 'First priority · ' : '') + usd(d.balance) + ' left' : 'Paid off'}</small></div><div><b>${usd(pay)}</b><small class="block">Suggested</small></div>`,
             'txRow',
           );
         })
         .join('')
     : `<div class="empty">${btn('debt', 'Add your first debt', 'link')}</div>`
 }
 <p class="note">${monthTitle(key)} has ${usd(allocated)} planned for debt. ${paid + db.extra > allocated && first ? `Review the ${usd(paid + db.extra - allocated)} difference in Budget.` : ''} Update balances manually as payments clear.</p></section>
 <section class="card pad"><h2>Budget essentials first</h2><p class="mt-2 mb-4">Cover food, utilities, housing and transportation before deciding how to use the rest.</p>
 ${m.cats
   .filter((c) => c.group === 0)
   .map((c) =>
     btn(
       'cat:' + c.id,
       `${badge(c.icon)}<b class="flex-1 text-left truncate">${esc(c.name)}</b><span>${usd(c.amount)}</span>`,
       'txRow',
     ),
   )
   .join('')}</section></div>
 <div class="flex flex-col gap-5 min-w-0">${fundCard()}<section class="card pad guide"><h2>Saving priorities</h2>
 <h3>1. Build a starter fund</h3><p>Start with $1,000 for unexpected expenses. Enter the current balance above when you save.</p>
 <h3>2. Pay down debt</h3><p>Keep up with bills and minimum payments. Use the snowball to focus your extra payments.</p>
 <h3>3. Save 3–6 months of essentials</h3><p>${needs ? `Based on ${monthTitle(key)}, that’s ${usd(needs * 3)} to ${usd(needs * 6)}.` : 'Plan your essential costs to estimate a target.'} Add any other required bills.</p>
 <p class="note">These goals span all months. Recording a payment or editing a goal does not change the other automatically.</p>
 <a href="https://www.ramseysolutions.com/dave-ramsey-7-baby-steps" target="_blank" rel="noopener noreferrer">Ramsey’s Baby Steps ↗</a></section></div></div>`;
}
function popup(title, body, saveLabel = '', handler = null) {
  if (
    db.demo &&
    [
      'Add transaction',
      'Edit transaction',
      'Edit category',
      'New category',
      'Assign money',
      'Planned income',
      'Emergency fund',
      'Edit debt',
      'Add debt',
      'Extra payment',
      'Copy a plan',
    ].includes(title)
  ) {
    body =
      '<p class="demoNote">These edits will be saved to the sample budget. ' +
      btn('start', 'Start fresh with my data', 'link') +
      '</p>' +
      body;
  }
  modal.innerHTML = `<form><div class="cardTitle modalTitle"><h2 id="dialog-title">${title}</h2>${btn('close', icon('x', 21), 'square', 'Close')}</div><div class="fields">${body}</div><div role="alert" id="error"></div>${saveLabel ? `<div class="modalActions flex justify-end gap-2">${btn('close', 'Cancel')}<button class="btn primary" type="submit">${saveLabel}</button></div>` : ''}</form>`;
  modal.querySelector('form').onsubmit = (e) => {
    e.preventDefault();
    try {
      handler?.(Object.fromEntries(new FormData(e.target)));
    } catch (err) {
      $('#error').textContent = err.message;
    }
  };
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
function money(name, label, v, req = true) {
  return `<label>${esc(label)}<div class="cash"><span>$</span><input name="${name}" inputmode="decimal" placeholder="0.00" ${req ? 'required' : ''} value="${v == null ? '' : editable(v)}"></div></label>`;
}
const textField = (name, label, v = '') =>
  `<label>${label}<input name="${name}" required maxlength="120" value="${esc(v)}"></label>`;
const readCash = (v, positive = false) => {
  let n = cents(v);
  if (n === null || n < 0 || (positive && !n))
    throw Error(positive ? 'Enter an amount above zero.' : 'Use a nonnegative dollar amount.');
  return n;
};
const readName = (v) => {
  if (!v.trim()) throw Error('Enter a name.');
  return v.trim();
};
function confirmBox(title, msg, action, label = 'Continue') {
  popup(title, `<p>${msg}</p>`, label, action);
}
function planCategory(m, id) {
  const c = m.cats.find((x) => x.id === id),
    used = c ? stats(m).used.get(id) : 0,
    custom = !defaults.some((x) => x[0] === id);
  popup(
    c ? 'Edit category' : 'New category',
    textField('name', 'Category name', c?.name) +
      `<label>Group<select name="group">${options(
        groups.map((v, i) => [i, v]),
        c?.group ?? 1,
      )}</select></label>` +
      money('amount', 'Monthly limit', c?.amount) +
      (c
        ? `<p>Spent ${usd(used)} in ${monthTitle(key)}. ${btn('showcat:' + id, 'See transactions', 'link')}</p>`
        : '') +
      (c && custom && !m.tx.some((x) => x.cat === id)
        ? btn('delcat:' + id, 'Delete category', 'link red')
        : ''),
    'Save category',
    (f) => {
      const name = readName(f.name),
        amount = readCash(f.amount);
      if (m.cats.some((x) => x.id !== id && x.name.toLowerCase() === name.toLowerCase()))
        throw Error('Use a unique category name.');
      let changes = { name, amount, group: +f.group };
      if (c) Object.assign(c, changes);
      else m.cats.push({ ...changes, id: uid(), icon: 'tag' });
      db.months[key] = m;
      commit('Category saved');
    },
  );
}
function transaction(m, id) {
  let x = m.tx.find((t) => t.id === id),
    type = !x
      ? 'expense'
      : x.cat === 'income'
        ? 'income'
        : x.cat === 'transfer'
          ? x.value > 0
            ? 'incoming'
            : 'outgoing'
          : x.value > 0
            ? 'refund'
            : 'expense';
  popup(
    x ? 'Edit transaction' : 'Add transaction',
    `<label>Type<select id="kind" name="kind">${options(
      [
        ['expense', 'Expense or payment'],
        ['income', 'Income'],
        ['refund', 'Refund'],
        ['outgoing', 'Transfer out'],
        ['incoming', 'Transfer in'],
      ],
      type,
    )}</select></label>` +
      textField('name', 'Description', x?.name) +
      money('value', 'Amount', x ? Math.abs(x.value) : null) +
      `<label id="categoryField">Category<select name="cat">${catOpts(m, x?.cat || filter || 'food')}</select></label>
 <label>Posting date<input type="date" required name="date" value="${x?.date || (key === now ? today : key + '-01')}" min="${key}-01" max="${iso(new Date(new Date(move(key, 1) + '-01T12:00').getTime() - 86400000))}"></label>
 <p>Transfers stay out of income and spending. To track a savings contribution, record an expense in Savings.</p>` +
      (x ? btn('deltx:' + id, 'Delete transaction', 'link red') : ''),
    'Save transaction',
    (f) => {
      let val = readCash(f.value, true),
        cat =
          f.kind === 'income' ? 'income' : ['incoming', 'outgoing'].includes(f.kind) ? 'transfer' : f.cat;
      if (!dayKey(f.date) || !f.date.startsWith(key)) throw Error('Choose a date in this month.');
      let t = {
        name: readName(f.name),
        cat,
        date: f.date,
        value: val * (['expense', 'outgoing'].includes(f.kind) ? -1 : 1),
      };
      if (x) Object.assign(x, t);
      else m.tx.unshift({ ...t, id: uid() });
      db.months[key] = m;
      commit('Transaction saved');
    },
  );
  const toggle = () => ($('#categoryField').hidden = !['expense', 'refund'].includes($('#kind').value));
  $('#kind').onchange = toggle;
  toggle();
}
function assign(m) {
  const s = stats(m);
  popup(
    'Assign money',
    `<p>Give each dollar a job until the amount left is zero. Include debt payments, giving and savings.</p>
 <div class="planStatus" id="live"></div>${money('income', 'Planned take-home income', m.income)}
 ${m.cats.map((c, i) => `<div class="planItem">${money('c' + i, c.name, c.amount)}${btn('fill:' + i, icon('plus', 15), 'square small', 'Add unassigned money to ' + c.name)}</div>`).join('')}`,
    'Save plan',
    (f) => {
      let income = readCash(f.income),
        plan = m.cats.map((_, i) => readCash(f['c' + i]));
      m.income = income;
      m.cats.forEach((c, i) => (c.amount = plan[i]));
      db.months[key] = m;
      commit('Monthly plan saved');
    },
  );
  const inputs = [...modal.querySelectorAll('input')];
  const update = () => {
    let diff = (cents(inputs[0].value) || 0) - sum(inputs.slice(1), (el) => cents(el.value) || 0);
    $('#live').innerHTML =
      diff < 0
        ? `<span class="red">${usd(-diff)} over budget</span>`
        : diff
          ? `${usd(diff)} left to budget`
          : 'Every dollar assigned';
    modal.querySelectorAll('[data-act^="fill:"]').forEach((b, i) => {
      b.disabled = diff <= 0;
      b.onclick = () => {
        let el = inputs[i + 1];
        el.value = editable((cents(el.value) || 0) + diff);
        update();
      };
    });
  };
  inputs.forEach((el) => (el.oninput = update));
  update();
}
function copyPlan(m) {
  let keys = Object.keys(db.months)
    .filter((x) => x !== key)
    .sort()
    .reverse();
  if (!keys.length)
    return popup(
      'Copy a plan',
      '<p>Save a budget in another month first. You can also import the monthly limits from your 2027 workbook.</p>' +
        btn('import', 'Import a file'),
    );
  popup(
    'Copy a plan',
    `<label>From<select name="from">${options(
      keys.map((k) => [k, monthTitle(k)]),
      move(key, -1),
    )}</select></label><p>Replace this month’s income and limits. Your transactions and any extra categories stay here.</p>`,
    'Copy plan',
    (f) => {
      const other = db.months[f.from];
      m.income = other.income;
      m.cats = structuredClone(other.cats).concat(
        m.cats.filter((c) => !other.cats.some((o) => o.id === c.id)).map((c) => ({ ...c, amount: 0 })),
      );
      db.months[key] = m;
      commit('Plan copied');
    },
  );
}
function settings() {
  popup(
    'Settings & data',
    `<p>Grove saves in this browser on this device. Clearing site data removes your budgets. Backups contain sensitive data. Keep them private.</p>
 <label>Appearance<select name="theme">${options([['system', 'Use device setting'], ['light', 'Light'], ['dark', 'Dark']], db.theme || 'system')}</select></label>
 <p>The appearance preference is saved with this browser’s Grove data.</p>
 ${db.demo ? btn('start', 'Start my budget', 'btn primary') : ''}
 ${btn('backup', icon('download') + 'Download backup')}
 <label class="fileBtn">${icon('upload')} Restore a backup<input type="file" id="restore" accept=".json,application/json"></label>
 ${btn('info', icon('circle-help') + 'How budgeting works')}
 ${!db.demo && db.months[key] ? btn('clearMonth', 'Clear ' + monthTitle(key), 'link red') : ''}
 ${btn('reset', 'Clear all local data', 'link red')}
 <p>Grove is an independent planner inspired by zero-based budgeting. No bank connection or cloud account.</p>`,
    'Save settings',
    (form) => {
      db.theme = ['system', 'light', 'dark'].includes(form.theme) ? form.theme : 'system';
      commit('Settings saved');
    },
  );
  $('#restore').onchange = async (e) => {
    try {
      const file = e.target.files[0];
      if (!file) return;
      if (file.size > 1e7) throw Error('Backup too large.');
      const d = validate(JSON.parse(await file.text()));
      confirmBox(
        'Restore backup?',
        `Replace all local data with ${Object.keys(d.months).length} saved month(s) from this backup?`,
        () => {
          db = d;
          key = d.current;
          filter = query = '';
          commit('Backup restored', 'Overview');
        },
        'Restore',
      );
    } catch {
      $('#error').textContent = 'Could not read this backup. Choose a Grove JSON file.';
    }
  };
}
function backup() {
  let a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(db)], { type: 'application/json' }));
  a.download = `grove-${today}${db.demo ? '-sample' : ''}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function openImport() {
  stage = null;
  popup(
    'Import a spreadsheet',
    `<p>Choose a Chase CSV or an Excel workbook. You’ll pick one month before anything is saved.</p>
 <label class="drop">${icon('file-up', 32)}<b>Choose file</b><span>CSV or XLSX up to 10 MB</span><input type="file" id="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></label>
 <p>Use a posting date, description and signed amount. Expenses should be negative. You can also import the 2027 plan from your Grove-compatible budget workbook.</p>
 <p class="green flex items-center gap-2">${icon('lock-keyhole', 16)} Your file stays on this device.</p>`,
  );
  const file = $('#file');
  file.onchange = async () => {
    const f = file.files[0];
    if (!f) return;
    try {
      file.disabled = true;
      $('#error').textContent = 'Reading file…';
      const source = await readBank(f);
      if ($('#file') !== file || !modal.open) return;
      stage = { ...source, name: f.name, bank: 0 };
      pickMonth();
    } catch (e) {
      if ($('#file') === file) {
        $('#error').textContent = e.message || 'Could not read file.';
        file.disabled = false;
        file.value = '';
      }
    }
  };
}
function pickMonth() {
  const a = stage.banks[stage.bank];
  const dates = [...new Set(a?.records.map((x) => x.date.slice(0, 7)))].sort().reverse();
  popup(
    'Choose what to import',
    `<p class="fileName">${esc(stage.name)}</p>` +
      (db.demo
        ? '<p class="warning">Importing starts a private budget and removes the sample data.</p>'
        : '') +
      (a
        ? `${
            stage.banks.length > 1
              ? `<label>Sheet<select id="sheet">${options(
                  stage.banks.map((b, i) => [i, b.name]),
                  stage.bank,
                )}</select></label>`
              : ''
          }
 <label>Transaction month<select id="period">${options(
   dates.map((d) => [
     d,
     monthTitle(d) + ' · ' + a.records.filter((t) => t.date.startsWith(d)).length + ' rows',
   ]),
   dates.includes(key) ? key : dates[0],
 )}</select></label>
 ${a.invalid ? `<p class="red">${a.invalid} rows in this file have a missing or invalid date, description or amount. They will be skipped.</p>` : ''}
 ${btn('review', 'Review transactions', 'btn primary')}`
        : '') +
      (stage.plan
        ? `<hr><h3>2027 budget template</h3><p>Load the planned monthly income, savings and limits separately. No transactions will be imported.</p><label>Target month<input id="planMonth" type="month" value="${key}"></label>${btn('template', 'Review budget plan')}`
        : '') +
      btn('import', 'Choose another file', 'link'),
  );
  if ($('#sheet'))
    $('#sheet').onchange = (e) => {
      stage.bank = +e.target.value;
      pickMonth();
    };
}
function targetMonth(period) {
  return db.demo ? makeMonth() : structuredClone(db.months[period] || makeMonth());
}
function template() {
  const k = $('#planMonth').value;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(k)) throw Error('Choose a month.');
  const m = targetMonth(k),
    plan = stage.plan;
  m.cats.forEach((c) => (c.amount = 0));
  m.income = plan.income;
  for (const x of plan.amounts) {
    let group = classify(x.name, '', -1, x.name);
    if (group === 'other' && /personal care/i.test(x.name)) group = 'shopping';
    let c = m.cats.find((c) => c.id === group);
    c.amount += x.amount;
  }
  m.cats.find((c) => c.id === 'saving').amount = plan.savings;
  confirmBox(
    'Apply budget template?',
    `Use the workbook’s monthly average income of <b>${usd(plan.income)}</b> and <b>${usd(stats(m).assigned)}</b> in planned allocations for ${monthTitle(k)}? This replaces all limits, combines related categories and keeps real transactions. Review the amounts for your actual pay schedule.`,
    () => {
      db = db.demo ? fresh() : db;
      db.months[k] = m;
      key = k;
      commit('Budget imported', 'Budget');
      scrollTo(0, 0);
    },
    'Apply plan',
  );
}
const signature = (x) =>
  JSON.stringify([x.date, x.name.toLowerCase().replace(/\s+/g, ' ').trim(), x.value]);
function review() {
  const k = $('#period').value,
    m = targetMonth(k);
  const counts = new Map();
  m.tx.forEach((x) => {
    const sig = x.original || signature(x);
    counts.set(sig, (counts.get(sig) || 0) + 1);
  });
  const list = stage.banks[stage.bank].records
    .filter((x) => x.date.startsWith(k))
    .map((t) => {
      const sig = signature(t),
        n = counts.get(sig) || 0;
      counts.set(sig, Math.max(0, n - 1));
      const exact = m.cats.find((c) => c.name.toLowerCase() === t.source.toLowerCase());
      return { ...t, cat: exact?.id || t.cat, dup: n > 0, include: n === 0, original: sig };
    });
  Object.assign(stage, { k, m, list });
  popup(
    'Review ' + monthTitle(k),
    `<div id="tally"></div>
 <p>Matching rows are unchecked. Review categories and transfers. Credits in spending categories count as refunds.</p>
 <div class="flex gap-3 items-center"><select id="subset" aria-label="Show rows"><option value="all">All rows</option><option value="other">Other</option><option value="transfer">Transfers</option><option value="income">Income</option><option value="dup">Possible duplicates</option></select>${btn('toggle', 'Select none', 'link shrink-0')}</div>
 <div id="reviewRows"></div>
 ${m.income === 0 && !m.cats.some((c) => c.amount) ? `<label class="check"><input id="suggest" type="checkbox">Start this month’s plan from recorded income and spending</label><p>Leave unchecked to plan manually or copy another month. Recorded deposits can include one-time income.</p>` : ''}
 <div class="flex justify-between items-center gap-3">${btn('pick', 'Back')}${btn('finish', 'Import selected', 'btn primary')}</div>`,
  );
  const subset = $('#subset'),
    box = $('#reviewRows');
  function tally() {
    const selected = list.filter((t) => t.include);
    $('#tally').innerHTML =
      `<strong>${selected.length} selected</strong> · ${list.filter((x) => x.dup).length} possible duplicates<p>Income ${usd(sum(selected, (x) => (x.cat === 'income' ? x.value : 0)))} · Spending ${usd(-sum(selected, (x) => (['income', 'transfer'].includes(x.cat) ? 0 : x.value)))}</p>`;
    $('[data-act=finish]').disabled = !selected.length;
    $('[data-act=toggle]').textContent = selected.length ? 'Select none' : 'Select new';
  }
  function display() {
    box.innerHTML =
      list
        .map((x, i) =>
          subset.value === 'all' || subset.value === x.cat || (subset.value === 'dup' && x.dup)
            ? `<div class="reviewItem"><input data-index="${i}" aria-label="Include row ${i + 1}" type="checkbox" ${x.include ? 'checked' : ''}><div class="min-w-0 flex-1"><b>${esc(x.name)}</b><p>${shortDate(x.date)} ${x.dup ? '· Possible duplicate' : ''}</p><select aria-label="Category for row ${i + 1}" data-index="${i}">${catOpts(m, x.cat, true)}</select></div><b>${usd(x.value)}</b></div>`
            : '',
        )
        .join('') || '<p>No rows here.</p>';
  }
  subset.onchange = display;
  box.onchange = (e) => {
    let x = list[+e.target.dataset.index];
    if (e.target.type === 'checkbox') x.include = e.target.checked;
    else x.cat = e.target.value;
    tally();
  };
  $('[data-act=toggle]').onclick = () => {
    let none = list.some((x) => x.include);
    list.forEach((x) => (x.include = !none && !x.dup));
    display();
    tally();
  };
  display();
  tally();
}
function finish() {
  const { list, k, m } = stage;
  const added = list
    .filter((t) => t.include)
    .map(({ name, value, date, cat, original }) => ({ name, value, date, cat, original, id: uid() }));
  if (!added.length) return;
  m.tx.push(...added);
  if ($('#suggest')?.checked) {
    const s = stats(m);
    m.income = Math.max(0, s.income);
    m.cats.forEach((c) => (c.amount = Math.max(0, s.used.get(c.id))));
  }
  db = db.demo ? fresh() : db;
  db.months[k] = m;
  key = k;
  filter = query = '';
  commit(`${added.length} transactions imported`, 'Overview');
  scrollTo(0, 0);
}
function switchMonth(k) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(k)) throw Error('Choose a valid month.');
  key = k;
  filter = query = '';
  commit();
}
document.addEventListener('click', (event) => {
  const trigger = event.target.closest('[data-act]');
  if (!trigger) return;
  const parts = trigger.dataset.act.split(':'),
    action = parts[0],
    id = parts[1],
    extra = parts.slice(2).join(':'),
    m = month();
  try {
    switch (action) {
      case 'close':
        modal.close();
        stage = null;
        break;
      case 'tab':
        query = filter = '';
        setRoute(id, key);
        break;
      case 'payroll':
        payrollAction(id, extra);
        break;
      case 'prev':
      case 'next':
        switchMonth(move(key, action === 'prev' ? -1 : 1));
        break;
      case 'month':
        popup(
          'Choose month',
          `<label>Budget month<input type="month" name="month" required value="${key}"></label><div class="flex flex-wrap gap-2">${[
            ...new Set([now, ...Object.keys(db.months)]),
          ]
            .sort()
            .reverse()
            .map((k) => btn('goto:' + k, monthTitle(k)))
            .join('')}</div>`,
          'View month',
          (f) => switchMonth(f.month),
        );
        break;
      case 'goto':
        switchMonth(id);
        break;
      case 'start':
        confirmBox(
          'Start my budget',
          'Remove all sample data, including any edits, and start with a blank budget? You can import a spreadsheet or enter your own income and limits.',
          () => {
            db = fresh();
            db.current = key;
            filter = query = '';
            commit('Your budget is ready', 'Overview');
          },
          'Start fresh',
        );
        break;
      case 'clearMonth':
        confirmBox(
          'Clear ' + monthTitle(key) + '?',
          'This deletes the income plan, categories and transactions for this month. Other months and goals stay unchanged.',
          () => {
            const removedIds = new Set((db.months[key]?.tx || []).map((x) => x.id));
            delete db.months[key];
            if (db.payroll) {
              delete db.payroll.funding[key];
              for (const period of Object.values(db.payroll.periods || {})) {
                if (removedIds.has(period.receivedTxId)) {
                  delete period.receivedTxId;
                  period.received = null;
                }
                if (period.received && period.received.date.startsWith(key)) period.received = null;
              }
            }
            filter = query = '';
            commit('Month cleared', 'Overview');
          },
          'Clear month',
        );
        break;
      case 'settings':
        settings();
        break;
      case 'backup':
        backup();
        break;
      case 'reset':
        confirmBox(
          'Clear all budgets?',
          `This removes all months, goals and transactions in this browser. Download a backup first if you need them.`,
          () => {
            localStorage.removeItem(storeKey);
            stored = null;
            db = fresh();
            key = now;
            filter = query = '';
            commit('Budget data cleared', 'Overview');
          },
          'Clear all data',
        );
        break;
      case 'income':
        popup(
          'Planned income',
          money('income', 'Take-home income for ' + monthTitle(key), m.income || null) +
            `<p>Use money you expect to receive this month. Actual deposits appear separately in Transactions.</p>`,
          'Save income',
          (f) => {
            m.income = readCash(f.income);
            db.months[key] = m;
            commit('Income saved');
          },
        );
        break;
      case 'assign':
        assign(m);
        break;
      case 'cat':
      case 'category':
        planCategory(m, id);
        break;
      case 'delcat':
        confirmBox(
          'Delete category?',
          'Remove this category and release its planned amount?',
          () => {
            m.cats = m.cats.filter((c) => c.id !== id);
            commit('Category deleted');
          },
          'Delete',
        );
        break;
      case 'showcat':
        filter = id;
        query = '';
        modal.close();
        tab = 'Transactions';
        render();
        scrollTo(0, 0);
        break;
      case 'tx':
        transaction(m, id);
        break;
      case 'deltx':
        confirmBox(
          'Delete transaction?',
          'This removes the selected transaction from this month.',
          () => {
            m.tx = m.tx.filter((x) => x.id !== id);
            commit('Transaction removed');
          },
          'Delete',
        );
        break;
      case 'copy':
        copyPlan(m);
        break;
      case 'import':
        openImport();
        break;
      case 'pick':
        pickMonth();
        break;
      case 'review':
        review();
        break;
      case 'template':
        template();
        break;
      case 'finish':
        finish();
        break;
      case 'fund':
        popup(
          'Emergency fund',
          money('fund', 'Current savings balance', db.fund) +
            money('target', 'Savings target', db.target) +
            '<p>Use your actual balance. This goal is shared across all months.</p>',
          'Save goal',
          (f) => {
            const fund = readCash(f.fund),
              target = readCash(f.target, true);
            Object.assign(db, { fund, target });
            commit('Goal updated');
          },
        );
        break;
      case 'debt': {
        const d = db.debts.find((d) => d.id === id);
        popup(
          d ? 'Edit debt' : 'Add debt',
          textField('name', 'Debt name', d?.name) +
            money('balance', 'Remaining balance', d?.balance) +
            money('min', 'Monthly minimum', d?.min) +
            (d ? btn('deldebt:' + id, 'Remove debt', 'link red') : ''),
          'Save debt',
          (f) => {
            const v = { name: readName(f.name), balance: readCash(f.balance), min: readCash(f.min) };
            if (d) Object.assign(d, v);
            else db.debts.push({ ...v, id: uid() });
            commit('Debt saved');
          },
        );
        break;
      }
      case 'deldebt':
        confirmBox(
          'Remove debt?',
          'Remove this debt from the snowball?',
          () => {
            db.debts = db.debts.filter((d) => d.id !== id);
            commit('Debt removed');
          },
          'Remove',
        );
        break;
      case 'extra':
        popup(
          'Extra payment',
          money('extra', 'Extra to pay each month', db.extra) +
            '<p>Include this extra amount and all minimums in your monthly debt budget.</p>',
          'Save',
          (f) => {
            db.extra = readCash(f.extra);
            commit('Payment updated');
          },
        );
        break;
      case 'breakdown': {
        const s = stats(m);
        popup(
          'Spending breakdown',
          groups
            .map(
              (name, i) =>
                `<div class="flex justify-between"><span>${name}</span><b>${usd(s.byGroup[i])}</b></div>`,
            )
            .join('') +
            `<hr><b>Net spending ${usd(s.spent)}</b><p>Totals include savings contributions, giving and debt payments. The chart shows shares of positive group totals. Refunds offset costs. Transfers stay separate.</p>`,
        );
        break;
      }
      case 'info':
        popup(
          'How Grove works',
          `<h3>Give every dollar a job</h3><p>Enter planned income for this month. Assign money to essentials first, then other spending, savings, giving and debt. Aim for zero left to budget.</p><p>Left to budget is planned income minus your limits. Remaining in a category is its limit minus net spending. Neither is your bank balance.</p><h3>Keep transfers separate</h3><p>When importing checking alone, a card payment counts as an expense. If you also import the card purchases, mark both sides of the payoff as transfers.</p><p>Choose a month to start a separate plan. Use Copy plan on Budget to reuse limits.</p><a target="_blank" rel="noopener noreferrer" href="https://www.ramseysolutions.com/budgeting/how-to-make-a-zero-based-budget">Ramsey’s guide to zero-based budgeting ↗</a>`,
        );
        break;
    }
  } catch (e) {
    if (modal.open) $('#error').textContent = e.message;
    else toast(e.message);
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'search') {
    query = e.target.value;
    $('#txList').innerHTML = txList(month());
  }
  if (e.target.matches('[data-payroll-extra]')) {
    const checkId = $('#payrollTry')?.dataset.checkId;
    const selected = payrollPeriodsForMonth(key).find((x) => x.id === checkId);
    if (selected) payrollUpdatePreview(payrollCheckCalc(selected));
  }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'filter') {
    filter = e.target.value;
    $('#txList').innerHTML = txList(month());
  }
  if (e.target.id === 'payrollCheckSelect') {
    payrollSelectedCheck = e.target.value;
    render();
  }
});
modal.addEventListener('cancel', () => {
  stage = null;
});
render();
