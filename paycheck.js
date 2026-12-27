'use strict';

let payrollSelectedCheck = 'next';

function payrollConfigForDate(date) {
  return payrollRateAt(date);
}
function payrollDefaultPeriodStart() {
  const settings = payrollState().settings;
  if (settings?.anchor?.start) return settings.anchor.start;
  return today;
}
function payrollDefaultEnd(start, frequency) {
  return payrollDateAdd(start, frequency === 'weekly' ? 6 : 13);
}
function payrollShowHelp() {
  popup('How Grove estimates a paycheck', `<p>Grove turns your confirmed payroll rules and time entries into an estimated take-home amount, then places that amount on the check’s deposit date.</p>
    <ol class="payrollHelpSteps">
      <li><b>Set the pay rules.</b> Enter regular pay, the full overtime rate (or multiplier), the employer workweek, the threshold, and whether PTO or paid holidays count toward that threshold.</li>
      <li><b>Enter time.</b> Dated work, PTO, paid holidays, planned shifts, and remaining scheduled shifts are kept separate. A single-day entry is limited to 24 hours. If you only know a running total, use <b>Enter workweek total</b> and split it by employer workweek.</li>
      <li><b>Find overtime.</b> A 40-hour weekly threshold is checked separately for each employer workweek. Grove does not add two weeks together unless you select a pay-period threshold your employer confirms. Qualifying time is worked time plus PTO or holiday hours only when those switches are enabled. Only worked hours can receive the overtime rate; PTO and paid holidays stay at the regular rate.</li>
      <li><b>Estimate gross and take-home.</b> Straight-time work, PTO, and paid holidays use the regular rate. Overtime work uses the full overtime rate you entered. Grove then applies your retained share and fixed per-check deductions. The result is an estimate, not a guaranteed deposit.</li>
      <li><b>Check timing and try a plan.</b> Work affects a check only through its cutoff; cash arrives on its deposit date. Grove compares deposits with dated budget needs, then previews extra time only on dates and within capacity you marked available. The preview is not scheduled until you accept it.</li>
    </ol>
    <p class="note"><b>About the 24-hour message:</b> a single dated entry cannot be longer than one day. Thresholds and workweek totals can be up to 168 hours. Grove previously applied the daily limit to those totals too; that was incorrect and is fixed.</p>
    <p>Confirm the overtime rule, cutoff, and take-home estimate with your employer and paystub. Grove does not include unsupported premiums unless you enter an adjustment.</p>`);
}
function payrollEditSetup() {
  const p = payrollState(), s = p.settings;
  const rate = s ? payrollRateAt(today) : null;
  const start = s?.anchor.start || today;
  const frequency = s?.frequency || 'biweekly';
  const end = s?.anchor.end || payrollDefaultEnd(start, frequency);
  const deposit = s?.anchor.deposit || payrollDateAdd(end, 3);
  const cutoff = s?.anchor.cutoff || end;
  const days = s?.schedule || Array.from({ length: 7 }, (_, day) => ({ day, minutes: 0, extraMinutes: 0, available: false }));
  const rates = rate || { regularRateCents: 0, otRateCents: 0, retentionBps: 8000, fixedDeductionsCents: 0, additionalRetentionBps: null, thresholdMinutes: 2400, thresholdMode: 'week', workweekStart: 1, countPTO: false, countHoliday: false };
  const dayFields = `<div class="payrollScheduleHeader" aria-hidden="true"><span></span><span>Regular hours</span><span>Extra capacity</span></div>${days.map((d, i) => `<div class="payrollDaySetup">
    <label class="check"><input type="checkbox" name="available${i}" ${d.available ? 'checked' : ''}>${payrollDayName(i)}</label>
    <input name="regular${i}" type="number" aria-label="${payrollDayName(i)} regular hours" min="0" max="24" step="0.25" inputmode="decimal" value="${d.minutes / 60}">
    <input name="extra${i}" type="number" aria-label="${payrollDayName(i)} extra capacity in hours" min="0" max="24" step="0.25" inputmode="decimal" value="${d.extraMinutes / 60}">
  </div>`).join('')}`;
  popup('Paycheck setup', `${db.demo ? '<p class="demoNote">These settings stay in this sample until you start fresh.</p>' : ''}
    <p>Set the confirmed payroll rules once. Grove uses integer minutes and cents for its estimates.</p>
    <h3>Rates and take-home estimate</h3>
    <label>Regular hourly wage<div class="cash"><span>$</span><input name="regularRate" inputmode="decimal" required value="${rate ? editable(rate.regularRateCents) : ''}"></div></label>
    <label>Overtime rate method<select name="otRateMode">${options([['full', 'Enter full overtime hourly rate'], ['multiplier', 'Use a multiplier']], rate ? 'full' : 'multiplier')}</select></label>
    <label>Full overtime hourly rate<div class="cash"><span>$</span><input name="otRate" inputmode="decimal" value="${rate ? editable(rate.otRateCents) : ''}"></div></label>
    <label>OT multiplier<input name="otMultiplier" inputmode="decimal" type="number" min="1" max="5" step="0.05" value="1.5"></label>
    <p id="payrollRatePreview" class="note" aria-live="polite">Enter the regular rate to preview overtime pay.</p>
    ${payrollMoney('fixed', 'Fixed deductions per check', rates.fixedDeductionsCents)}
    <label>Share of gross retained (%)<input name="retention" type="number" inputmode="decimal" min="0" max="100" step="0.1" required value="${rates.retentionBps / 100}"></label>
    ${payrollMoney('paystubGross', 'Paystub gross for calibration (optional)', null, false)}${payrollMoney('paystubNet', 'Paystub take-home for calibration (optional)', null, false)}
    <label>Additional earnings retention (%)<input name="additionalRetention" type="number" inputmode="decimal" min="0" max="100" step="0.1" value="${rates.additionalRetentionBps == null ? '' : rates.additionalRetentionBps / 100}"></label>
    <p>Take-home is an estimate. When both paystub amounts are provided, Grove calibrates retention as (net + fixed deductions) ÷ gross. Leave additional earnings blank to use the same retention rate.</p>
    <div class="payrollSectionHeader"><h3>Payroll calendar and overtime</h3>${btn('payroll:help', icon('info', 17), 'square small', 'How paycheck estimates work')}</div>
    <label>Pay frequency<select name="frequency">${options([['weekly', 'Weekly'], ['biweekly', 'Biweekly'], ['manual', 'Manual dates']], frequency)}</select></label>
    ${payrollDateInput('periodStart', 'Confirmed period start', start)}
    ${payrollDateInput('periodEnd', 'Confirmed period end', end)}
    ${payrollDateInput('depositDate', 'Deposit date', deposit)}
    ${payrollDateInput('cutoffDate', 'Last date work can affect this check', cutoff)}
    <label>Workweek starts<select name="workweekStart">${options(Array.from({ length: 7 }, (_, i) => [i, payrollDayName(i)]), rates.workweekStart)}</select></label>
    <label>Overtime threshold (hours before overtime in the selected window)<input name="threshold" type="number" min="0" max="168" step="0.25" inputmode="decimal" required value="${rates.thresholdMinutes / 60}"></label>
    <label>Overtime threshold applies to<select name="thresholdMode">${options([['week', 'Each employer workweek'], ['period', 'Pay period (only when employer confirms it)']], rates.thresholdMode)}</select></label>
    <p class="payrollHint">For example, a 40-hour weekly threshold means the hours above 40 in each employer workweek may earn overtime. Grove does not combine two weeks unless you choose a pay-period threshold. PTO and paid holiday hours count only when their switches below are on.</p>
    <label class="check"><input type="checkbox" name="countPTO" ${rates.countPTO ? 'checked' : ''}>Paid PTO counts toward overtime threshold</label>
    <label class="check"><input type="checkbox" name="countHoliday" ${rates.countHoliday ? 'checked' : ''}>Paid holidays count toward overtime threshold</label>
    <p>Confirm these rules with your employer. Grove does not pool weeks unless you explicitly choose a pay-period threshold.</p>
    <h3>Regular schedule and extra capacity</h3>
    <label>Scheduling increment (minutes)<select name="increment">${options([[15, '15 minutes'], [30, '30 minutes'], [60, '1 hour']], s?.incrementMinutes || 15)}</select></label>
    <div class="payrollScheduleSetup">${dayFields}</div>
    <p>Days marked available can receive extra hours up to the listed capacity. You can override a date later.</p>
    ${payrollDateInput('effectiveDate', 'Rate and rule changes apply from', today)}
  `, 'Save setup', (form) => {
    const regularRateCents = payrollCentsInput(form.regularRate);
    if (!regularRateCents) throw Error('Enter a regular hourly wage above zero.');
    const otRateCents = form.otRateMode === 'multiplier'
      ? Math.round(regularRateCents * Number(form.otMultiplier || 1.5))
      : payrollCentsInput(form.otRate);
    if (!otRateCents || otRateCents < regularRateCents) throw Error('Enter a full overtime rate at least as high as regular pay.');
    const fixedDeductionsCents = payrollCentsInput(form.fixed);
    let retention = Number(form.retention);
    const paystubGross = form.paystubGross === '' ? null : payrollCentsInput(form.paystubGross);
    const paystubNet = form.paystubNet === '' ? null : payrollCentsInput(form.paystubNet);
    if ((paystubGross == null) !== (paystubNet == null)) throw Error('Enter both paystub gross and take-home amounts to calibrate retention.');
    if (paystubGross != null) {
      if (!paystubGross) throw Error('Paystub gross must be above zero.');
      retention = ((paystubNet + fixedDeductionsCents) / paystubGross) * 100;
    }
    const marginal = form.additionalRetention === '' ? null : Number(form.additionalRetention);
    if (!Number.isFinite(retention) || retention < 0 || retention > 100 || (marginal != null && (!Number.isFinite(marginal) || marginal < 0 || marginal > 100))) throw Error('Retention must be between 0 and 100 percent. Check the paystub amounts and fixed deductions.');
    const startDate = form.periodStart, endDate = form.periodEnd, depositDate = form.depositDate, cutoffDate = form.cutoffDate;
    if (![startDate, endDate, depositDate, cutoffDate, form.effectiveDate].every(payrollValidDate) || endDate < startDate || cutoffDate < startDate || cutoffDate > endDate) throw Error('Check the payroll period and cutoff dates.');
    const periodLength = payrollDateDiff(startDate, endDate) + 1;
    if ((form.frequency === 'weekly' && periodLength !== 7) || (form.frequency === 'biweekly' && periodLength !== 14)) throw Error('Use Manual dates for a payroll period that is not exactly one or two weeks.');
    const schedule = Array.from({ length: 7 }, (_, day) => ({
      day,
      minutes: payrollReadMinutes(form[`regular${day}`]),
      extraMinutes: payrollReadMinutes(form[`extra${day}`]),
      available: !!form[`available${day}`],
    }));
    const thresholdMinutes = payrollReadMinutes(form.threshold, false, 168, 'overtime threshold');
    const old = p.settings;
    const settings = {
      frequency: form.frequency,
      anchor: { start: startDate, end: endDate, deposit: depositDate, cutoff: cutoffDate },
      schedule,
      incrementMinutes: Number(form.increment) || 15,
      dateOverrides: old?.dateOverrides || {},
      manualPeriods: form.frequency === 'manual'
        ? (old?.frequency === 'manual' ? old.manualPeriods : [{ id: `p-${startDate}`, start: startDate, end: endDate, deposit: depositDate, cutoff: cutoffDate }])
        : undefined,
      rates: old?.rates ? [...old.rates] : [],
    };
    const effectiveRate = {
      fromDate: form.effectiveDate,
      regularRateCents,
      otRateCents,
      retentionBps: Math.round(retention * 100),
      fixedDeductionsCents,
      additionalRetentionBps: marginal == null ? null : Math.round(marginal * 100),
      thresholdMinutes,
      thresholdMode: form.thresholdMode,
      workweekStart: Number(form.workweekStart),
      countPTO: !!form.countPTO,
      countHoliday: !!form.countHoliday,
    };
    settings.rates = settings.rates.filter((r) => r.fromDate !== effectiveRate.fromDate);
    settings.rates.push(effectiveRate);
    settings.rates.sort((a, b) => a.fromDate.localeCompare(b.fromDate));
    p.settings = settings;
    commit('Paycheck setup saved', 'Paycheck');
  });
  const updatePreview = () => {
    const form = modal.querySelector('form');
    if (!form) return;
    const regular = Number(form.elements.regularRate.value), multiplier = Number(form.elements.otMultiplier.value || 1.5);
    const full = form.elements.otRateMode.value === 'multiplier' ? regular * multiplier : Number(form.elements.otRate.value);
    $('#payrollRatePreview').textContent = Number.isFinite(regular) && regular > 0 && Number.isFinite(full) && full > 0
      ? `Preview: regular ${usd(Math.round(regular * 100))}/hour · overtime ${usd(Math.round(full * 100))}/hour.`
      : 'Enter the regular rate to preview overtime pay.';
  };
  modal.querySelectorAll('[name="regularRate"], [name="otRate"], [name="otMultiplier"], [name="otRateMode"]').forEach((el) => el.addEventListener('input', updatePreview));
  modal.querySelectorAll('[name="frequency"], [name="otRateMode"]').forEach((el) => el.addEventListener('change', updatePreview));
  updatePreview();
}

function payrollEditFunding() {
  const p = payrollState(), prev = p.funding[key] || { openingCashCents: null, cushionCents: 0, mode: 'full', requiredCatIds: [], obligations: [], inflows: [] };
  const m = month();
  popup(`Funding for ${monthTitle(key)}`, `<p>Opening cash is the spendable balance on the first day of this month. Enter an explicit zero if there is no opening cash. Grove keeps the budget's Left to budget number separate.</p>
    ${payrollMoney('openingCash', 'Spendable opening cash', prev.openingCashCents)}
    ${payrollMoney('cushion', 'Minimum cushion to protect', prev.cushionCents || 0)}
    <label>Funding mode<select name="mode">${options([['full', 'Full budget'], ['required', 'Required payments']], prev.mode || 'full')}</select></label>
    <p>Full budget reserves planned category limits and any unpaid dated commitments. Required payments reserves the categories checked below. Posted expenses still reduce cash in either mode.</p>
    <div class="payrollCategoryChecks">${m.cats.map((c) => `<label class="check"><input type="checkbox" name="cat_${esc(c.id)}" ${(prev.requiredCatIds || []).includes(c.id) ? 'checked' : ''}>${esc(c.name)}</label>`).join('')}</div>
  `, 'Save funding inputs', (form) => {
    const selected = m.cats.filter((c) => !!form[`cat_${c.id}`]).map((c) => c.id);
    p.funding[key] = { ...prev, openingCashCents: payrollCentsInput(form.openingCash), cushionCents: payrollCentsInput(form.cushion), mode: form.mode, requiredCatIds: selected, obligations: prev.obligations || [], inflows: prev.inflows || [] };
    commit('Funding inputs saved', 'Paycheck');
  });
}

function payrollEditObligation(id = '') {
  const p = payrollState(), f = p.funding[key] || { openingCashCents: null, cushionCents: 0, mode: 'full', requiredCatIds: [], obligations: [], inflows: [] };
  const old = (f.obligations || []).find((o) => o.id === id);
  const categoryId = old?.categoryId || month().cats[0]?.id;
  const txOptions = month().tx.filter((x) => x.value < 0).map((x) => [x.id, `${x.name} · ${payrollFormatDay(x.date)} · ${usd(Math.abs(x.value))}`]);
  popup(old ? 'Edit dated payment' : 'Add dated payment', `${textField('name', 'Payment name', old?.name || '')}
    <label>Budget category<select name="categoryId">${options(month().cats.map((c) => [c.id, c.name]), categoryId)}</select></label>
    ${payrollMoney('amount', 'Full payment amount', old?.amountCents)}
    ${payrollMoney('paid', 'Already paid manually', old?.paidCents || 0)}
    ${payrollDateInput('dueDate', 'Payment due date', old?.dueDate || `${key}-01`)}
    <label>Link an existing expense<select name="txId">${options([['', 'No linked transaction'], ...txOptions], old?.txId || '')}</select></label>
    ${old ? btn('payroll:deleteObligation:' + id, 'Remove payment', 'link red') : ''}
    <p>Link a posted or scheduled expense so the same payment is not counted twice. Partial payments reduce the open amount.</p>`, 'Save payment', (form) => {
      if (!payrollValidDate(form.dueDate) || !form.dueDate.startsWith(key)) throw Error('Choose a due date in the selected month.');
      const amountCents = payrollCentsInput(form.amount);
      if (!amountCents) throw Error('Enter a payment amount above zero.');
      const linkedTx = form.txId ? month().tx.find((x) => x.id === form.txId) : null;
      if (linkedTx && linkedTx.cat !== form.categoryId) throw Error('The linked expense must use the same budget category.');
      if (form.txId && f.obligations?.some((o) => o.id !== id && o.txId === form.txId)) throw Error('That expense is already linked to another payment.');
      const t = { id: old?.id || uid(), name: readName(form.name), categoryId: form.categoryId, amountCents, dueDate: form.dueDate, txId: form.txId || null, paidCents: payrollCentsInput(form.paid) };
      f.obligations = f.obligations || [];
      if (old) Object.assign(old, t); else f.obligations.push(t);
      p.funding[key] = f;
      commit('Dated payment saved', 'Paycheck');
    });
}

function payrollEditInflow() {
  const p = payrollState(), f = p.funding[key] || { openingCashCents: null, cushionCents: 0, mode: 'full', requiredCatIds: [], obligations: [], inflows: [] };
  popup('Add other future income', `${textField('name', 'Source', '')}${payrollMoney('amount', 'Expected amount', null)}${payrollDateInput('date', 'Available date', `${key}-01`)}<label class="check"><input type="checkbox" name="confirmed">I confirmed this receipt and its available date</label>`, 'Save income', (form) => {
    if (!payrollValidDate(form.date) || !form.date.startsWith(key)) throw Error('Choose a date in the selected month.');
    const amountCents = payrollCentsInput(form.amount);
    if (!amountCents) throw Error('Enter an amount above zero.');
    f.inflows = f.inflows || [];
    f.inflows.push({ id: uid(), name: readName(form.name), date: form.date, amountCents, confirmed: !!form.confirmed });
    p.funding[key] = f;
    commit('Future income saved', 'Paycheck');
  });
}

function payrollOpenEntry(type = 'work', date = today, entryId = '') {
  const p = payrollState();
  const list = p.entries[date] || [];
  const old = entryId ? list.find((x) => x.id === entryId) : null;
  const entryType = old?.type || (type === 'partial' ? 'work' : type);
  const daySchedule = payrollDateSchedule(date);
  const defaultMinutes = old?.minutes || (type === 'partial' ? Math.min(daySchedule.minutes || 480, 240) : entryType === 'plan' ? Math.min(daySchedule.extraMinutes || 120, 240) : (daySchedule.minutes || 480));
  const typeOptions = [['work', 'Worked time'], ['pto', 'Paid time off'], ['holiday', 'Paid holiday'], ['plan', 'Planned extra work'], ['off', 'No work / unpaid day']];
  popup(old ? 'Edit time entry' : 'Add time entry', `${payrollDateInput('date', 'Work date', date)}
    <label>Entry type<select name="type">${options(typeOptions, entryType)}</select></label>
    <label id="payrollHoursField">Hours<input name="hours" type="number" inputmode="decimal" min="0.25" max="24" step="0.25" value="${defaultMinutes / 60}"></label>
    <p>${entryType === 'plan' ? 'Planned work is only a forecast. It is not completed work.' : 'Paid leave is recorded separately from worked hours.'}</p>
    ${old ? btn(`payroll:removeEntry:${date}:${old.id}`, 'Remove this entry', 'link red') : ''}
  `, old ? 'Save entry' : 'Add entry', (form) => {
    if (!payrollValidDate(form.date)) throw Error('Choose a valid local work date.');
    const minutes = form.type === 'off' ? 0 : payrollReadMinutes(form.hours, false);
    const target = p.entries[form.date] || (p.entries[form.date] = []);
    const item = { id: old?.id || uid(), type: form.type, minutes };
    if (old && form.date === date) Object.assign(old, item);
    else {
      if (old) p.entries[date] = list.filter((x) => x.id !== old.id);
      (p.entries[form.date] ||= []).push(item);
    }
    commit(old ? 'Time entry saved' : 'Time entry added', 'Paycheck');
  });
  const toggleHours = () => { $('#payrollHoursField').hidden = modal.querySelector('[name="type"]').value === 'off'; };
  modal.querySelector('[name="type"]').addEventListener('change', toggleHours);
  toggleHours();
}

function payrollRemoveEntry(date, id) {
  const p = payrollState(), list = p.entries[date] || [];
  p.entries[date] = list.filter((x) => x.id !== id);
  if (!p.entries[date].length) delete p.entries[date];
  commit('Time entry removed', 'Paycheck');
}
function payrollEditWeeklyTotal(requestedStart = '') {
  const p = payrollState(), rule = payrollRateAt(today);
  const weekStart = requestedStart || payrollWeekStart(today, rule?.workweekStart ?? 1);
  const old = p.weeklyTotals[weekStart];
  popup('Enter worked hours by workweek', `${payrollDateInput('weekStart', 'Employer workweek starts', weekStart)}${payrollDateInput('throughDate', 'Worked through this date', old?.throughDate || (weekStart === payrollWeekStart(today, rule?.workweekStart ?? 1) ? today : weekStart))}
    <label>Total hours worked in this workweek<input name="hours" type="number" inputmode="decimal" min="0.25" max="168" step="0.25" value="${old ? old.workedMinutes / 60 : ''}" required></label>
    <p>This running total covers the selected employer workweek through the date above. Individual worked entries in that range are excluded from the total so hours are not counted twice. Keep paid leave in separate entries. Do not enter a combined two-week total; split it by workweek before asking Grove to recommend extra hours.</p>`, 'Save weekly total', (form) => {
    const selectedRule = payrollRateAt(form.weekStart);
    if (!payrollValidDate(form.weekStart) || !payrollValidDate(form.throughDate) || form.throughDate > today || payrollWeekStart(form.throughDate, selectedRule?.workweekStart ?? 1) !== form.weekStart) throw Error('Choose a valid workweek start and a date within that workweek up through today.');
    const workedMinutes = payrollReadMinutes(form.hours, false, 168, 'workweek total');
    const existing = p.weeklyTotals[form.weekStart];
    p.weeklyTotals[form.weekStart] = { weekStart: form.weekStart, throughDate: form.throughDate, workedMinutes };
    commit(existing ? 'Workweek total updated' : 'Workweek total saved', 'Paycheck');
  });
}
function payrollClearWeeklyTotal(weekStart) {
  const p = payrollState();
  delete p.weeklyTotals[weekStart];
  commit('Workweek total cleared', 'Paycheck');
}
function payrollLogPlan(date, id) {
  const p = payrollState(), list = p.entries[date] || [], plan = list.find((x) => x.id === id && x.type === 'plan');
  if (!plan) throw Error('That planned shift is no longer available.');
  const minutes = plan.minutes;
  p.entries[date] = list.filter((x) => x.id !== id);
  p.entries[date].push({ id: uid(), type: 'work', minutes, planId: id });
  commit('Planned hours logged as worked', 'Paycheck');
}

function payrollEditPeriod(period) {
  popup('Adjust pay dates', `${payrollDateInput('start', 'Period start', period.start)}${payrollDateInput('end', 'Period end', period.end)}${payrollDateInput('deposit', 'Deposit date', period.deposit)}${payrollDateInput('cutoff', 'Last eligible work date', period.cutoff)}<p>Each period has its own dates so holiday changes do not move the rest of the payroll calendar.</p>`, 'Save dates', (form) => {
    if (![form.start, form.end, form.deposit, form.cutoff].every(payrollValidDate) || form.end < form.start || form.cutoff < form.start || form.cutoff > form.end) throw Error('Check the period and cutoff dates.');
    const p = payrollState();
    p.periods[period.id] = { ...(p.periods[period.id] || {}), start: form.start, end: form.end, deposit: form.deposit, cutoff: form.cutoff };
    commit('Pay dates saved', 'Paycheck');
  });
}

function payrollMatchDeposit(period) {
  const p = payrollState(), m = month(), existing = p.periods[period.id] || {};
  const optionsList = m.tx.filter((x) => x.value > 0).map((x) => [x.id, `${x.name} · ${payrollFormatDay(x.date)} · ${usd(x.value)}`]);
  const suggestions = optionsList.filter(([id]) => {
    const tx = m.tx.find((x) => x.id === id);
    return Math.abs(payrollDateDiff(period.deposit, tx.date)) <= 3 && Math.abs(tx.value - payrollCheckCalc(period).netCents) <= 2500;
  });
  popup('Match paycheck deposit', `<p>Confirm the posted deposit for ${payrollFormatDay(period.deposit)}. Matching replaces the estimate with this transaction once.</p>${suggestions.length ? `<p class="note">Suggested match: ${esc(m.tx.find((x) => x.id === suggestions[0][0])?.name || '')}</p>` : ''}<label>Deposit transaction<select name="txId" required>${options(optionsList, existing.receivedTxId || suggestions[0]?.[0] || '')}</select></label>`, 'Confirm match', (form) => {
    const tx = m.tx.find((x) => x.id === form.txId);
    if (!tx || tx.value <= 0) throw Error('Choose a positive income transaction.');
    p.periods[period.id] = { ...(p.periods[period.id] || {}), receivedTxId: tx.id, received: null };
    commit('Deposit matched', 'Paycheck');
  });
}

function payrollMarkReceived(period) {
  const p = payrollState();
  popup('Record paycheck received', `<p>Record a deposit you have confirmed. It is added once to the cash timeline. You can link a bank transaction later.</p>${payrollDateInput('date', 'Date received', period.deposit)}${payrollMoney('amount', 'Take-home received', payrollCheckCalc(period).netCents)}`, 'Record received', (form) => {
    if (!payrollValidDate(form.date)) throw Error('Choose a valid deposit date.');
    const amountCents = payrollCentsInput(form.amount);
    p.periods[period.id] = { ...(p.periods[period.id] || {}), received: { date: form.date, amountCents }, receivedTxId: null };
    commit('Paycheck receipt recorded', 'Paycheck');
  });
}

function payrollSetOverride(period) {
  const p = payrollState(), old = p.periods[period.id] || {};
  popup('Paycheck adjustment', `<label>Manual gross adjustment (can be negative)<div class="cash"><span>$</span><input name="adjustment" inputmode="decimal" value="${old.grossAdjustmentCents == null ? '' : (old.grossAdjustmentCents / 100).toFixed(2)}"></div></label><label>Confirmed take-home override<div class="cash"><span>$</span><input name="netOverride" inputmode="decimal" value="${old.netOverrideCents == null ? '' : editable(old.netOverrideCents)}"></div></label><p>A take-home override locks this check until cleared. Gross adjustments handle unsupported premiums; confirm them against your paystub and do not count a premium twice.</p>`, 'Save adjustment', (form) => {
    const adjustment = form.adjustment === '' ? 0 : cents(form.adjustment);
    if (adjustment === null) throw Error('Enter a valid gross adjustment.');
    const netOverrideCents = form.netOverride === '' ? null : payrollCentsInput(form.netOverride);
    p.periods[period.id] = { ...old, grossAdjustmentCents: adjustment, netOverrideCents };
    commit('Paycheck adjustment saved', 'Paycheck');
  });
}

function payrollScenarioFromInputs(check) {
  const additions = {};
  for (const input of document.querySelectorAll('[data-payroll-extra]')) {
    const hours = Number(input.value || 0);
    if (Number.isFinite(hours) && hours > 0) additions[input.dataset.payrollExtra] = Math.round(hours * 60);
  }
  const grouped = new Map();
  for (const [date, minutes] of Object.entries(additions)) {
    const period = payrollPeriodFor(date);
    if (!period || date > period.cutoff) continue;
    if (!grouped.has(period.id)) grouped.set(period.id, { period, additions: {} });
    grouped.get(period.id).additions[date] = minutes;
  }
  const overrides = {}, results = {};
  let totalGain = 0;
  for (const [id, row] of grouped) {
    const base = payrollCheckCalc(row.period);
    const revised = payrollCheckCalc(row.period, row.additions);
    const gain = payrollScenarioNet(base, revised);
    results[id] = { ...revised, netCents: base.netCents + gain, netGainCents: gain };
    overrides[id] = results[id].netCents;
    totalGain += gain;
  }
  const base = payrollCheckCalc(check);
  return { additions, revised: results[check.id] || base, gain: results[check.id]?.netGainCents || 0, totalGain, forecast: payrollBudgetForecast(key, overrides) };
}
function payrollUpdatePreview(check) {
  const info = payrollScenarioFromInputs(check);
  const node = $('#payrollTryPreview');
  if (!node) return;
  const total = sum(Object.values(info.additions));
  const forecast = total ? info.forecast : payrollBudgetForecast(key);
  node.textContent = total
    ? `${payrollHours(total)} proposed · ${usd(info.totalGain)} estimated added take-home across checks · this check ${usd(info.revised.netCents)} · remaining month-end gap ${usd(forecast.monthGapCents)}${forecast.firstUncovered ? ` · first uncovered ${payrollFormatDay(forecast.firstUncovered.date)}` : ''}.`
    : `Current month-end gap ${usd(forecast.monthGapCents)}. Adjust a day to preview the check and timing.`;
  const accept = $('#payrollAccept');
  if (accept) accept.disabled = !total;
}
function payrollAcceptPreview(check) {
  const { additions } = payrollScenarioFromInputs(check);
  if (!Object.keys(additions).length) throw Error('Choose extra hours to add to the preview.');
  const p = payrollState();
  for (const [date, minutes] of Object.entries(additions)) {
    (p.entries[date] ||= []).push({ id: uid(), type: 'plan', minutes, planBatchId: uid() });
  }
  commit('Proposed shifts added to schedule', 'Paycheck');
}
function payrollInitializePreview() {
  const container = $('#payrollTry');
  if (!container) return;
  const period = payrollPeriodsForMonth(key).find((x) => x.id === container.dataset.checkId);
  if (period) payrollUpdatePreview(payrollCheckCalc(period));
}

function payrollEditDateOverride(date) {
  const p = payrollState(), base = payrollDateSchedule(date);
  popup(`Schedule override · ${payrollFormatDay(date)}`, `<label class="check"><input type="checkbox" name="available" ${base.available ? 'checked' : ''}>Extra time is available on this date</label>
    <label>Regular scheduled hours<input name="regular" type="number" inputmode="decimal" min="0" max="24" step="0.25" value="${base.minutes / 60}"></label>
    <label>Maximum extra hours<input name="extra" type="number" inputmode="decimal" min="0" max="24" step="0.25" value="${base.extraMinutes / 60}"></label>
    <p>This overrides the recurring weekday schedule for this calendar date.</p>`, 'Save date override', (form) => {
    p.settings.dateOverrides ||= {};
    p.settings.dateOverrides[date] = { available: !!form.available, minutes: payrollReadMinutes(form.regular), extraMinutes: payrollReadMinutes(form.extra) };
    commit('Date schedule saved', 'Paycheck');
  });
}
function payrollAddManualPeriod() {
  const s = payrollState().settings;
  const start = s.manualPeriods?.length ? payrollDateAdd(s.manualPeriods.at(-1).end, 1) : s.anchor.start;
  const end = payrollDateAdd(start, 13);
  popup('Add manual pay period', `${payrollDateInput('start', 'Period start', start)}${payrollDateInput('end', 'Period end', end)}${payrollDateInput('deposit', 'Deposit date', payrollDateAdd(end, 3))}${payrollDateInput('cutoff', 'Last eligible work date', end)}`, 'Add period', (form) => {
    if (![form.start, form.end, form.deposit, form.cutoff].every(payrollValidDate) || form.end < form.start || form.cutoff < form.start || form.cutoff > form.end) throw Error('Check the period and cutoff dates.');
    s.manualPeriods ||= [];
    if (s.manualPeriods.some((x) => x.start === form.start || x.id === `p-${form.start}`)) throw Error('A period with that start date already exists.');
    s.manualPeriods.push({ id: `p-${form.start}`, start: form.start, end: form.end, deposit: form.deposit, cutoff: form.cutoff });
    s.manualPeriods.sort((a, b) => a.start.localeCompare(b.start));
    commit('Manual pay period added', 'Paycheck');
  });
}

function payrollWeekRows(check, from, through) {
  if (!check) return [];
  const values = check.days || [];
  const byDate = new Map(values.map((d) => [d.date, d]));
  const weeks = new Map();
  for (let date = from; date <= through; date = payrollDateAdd(date, 1)) {
    const totals = payrollEntryTotals(date);
    const day = byDate.get(date) || { date, actualWork: totals.work, plannedExtra: totals.plan, scheduled: 0, pto: totals.pto, holiday: totals.holiday, straight: 0, overtime: 0 };
    const rule = payrollRateAt(date) || payrollState().settings.rates[0];
    const week = payrollWeekStart(date, rule.workweekStart);
    if (!weeks.has(week)) weeks.set(week, []);
    weeks.get(week).push({ ...day, entries: payrollEntriesOn(date) });
  }
  return [...weeks.entries()].map(([week, days]) => ({ week, days }));
}
function payrollTimecardMarkup(check, selectedMonth) {
  const from = check ? (check.earningStart || check.start) : `${selectedMonth}-01`;
  const through = check ? check.end : payrollMonthEnd(selectedMonth);
  let dateData = check;
  if (!check) {
    const byDate = new Map(), cache = new Map();
    for (let date = from; date <= through; date = payrollDateAdd(date, 1)) {
      const period = payrollPeriodFor(date);
      if (!period) continue;
      if (!cache.has(period.id)) cache.set(period.id, payrollCheckCalc(period));
      const row = cache.get(period.id).days.find((x) => x.date === date);
      if (row) byDate.set(date, row);
    }
    dateData = { days: [...byDate.values()] };
  }
  const weeks = payrollWeekRows(dateData, from, through);
  const timeEnd = through < today ? through : today;
  const totalActual = sum(weeks.flatMap((w) => w.days).filter((d) => from <= d.date && d.date <= timeEnd), (d) => d.actualWork || 0);
  const projected = check ? check.scheduledMinutes : sum(weeks.flatMap((w) => w.days), (d) => d.scheduled || 0);
  return `<section class="card pad payrollCard"><div class="cardTitle"><div><h2>Timecard</h2><p>Worked so far and projected work stay separate.</p></div><div class="payrollActionRow">${btn('payroll:weeklyTotal', 'Enter workweek total', 'link')}${btn('payroll:entry:work', 'Log time', 'btn')}</div></div>
    <div class="payrollTimeTotals"><div><small>Worked so far</small><b>${payrollHours(totalActual)}</b></div><div><small>Projected by cutoff</small><b>${payrollHours(projected)}</b></div></div>
    ${weeks.map(({ week, days }) => { const total = payrollState().weeklyTotals[week]; const calcWeek = check?.weeks?.find((w) => w.start === week); const subtotalDays = calcWeek?.days || days; return `<div class="payrollWeek"><div class="groupTitle"><span>Workweek of ${payrollFormatDay(week)}</span><b>${payrollHours(sum(subtotalDays, (d) => d.work))} projected work</b></div>
      <div class="payrollWeekTotals"><div><small>Actual work</small><b>${payrollHours(sum(subtotalDays, (d) => d.actualWork))}</b></div><div><small>Scheduled left</small><b>${payrollHours(sum(subtotalDays, (d) => d.scheduled))}</b></div><div><small>PTO</small><b>${payrollHours(sum(subtotalDays, (d) => d.pto))}</b></div><div><small>Paid holiday</small><b>${payrollHours(sum(subtotalDays, (d) => d.holiday))}</b></div><div><small>Straight time</small><b>${payrollHours(sum(subtotalDays, (d) => d.straight || 0))}</b></div><div><small>Qualifying OT</small><b>${payrollHours(sum(subtotalDays, (d) => d.overtime || 0))}</b></div></div>
      ${total ? `<p class="payrollWeekTotal">${payrollHours(total.workedMinutes)} total through ${payrollFormatDay(total.throughDate)}. Individual worked entries through this date are excluded from the total. ${btn('payroll:weeklyTotal:' + week, 'Edit total', 'link')}${btn('payroll:clearWeeklyTotal:' + week, 'Clear total', 'link red')}</p>` : ''}
      ${days.map((d) => {
        const entries = d.entries || [];
        const planned = entries.filter((x) => x.type === 'plan');
        const covered = payrollWeeklyTotalFor(d.date);
        const details = [d.actualWork ? `${payrollHours(d.actualWork)} worked` : '', d.scheduled ? `${payrollHours(d.scheduled)} scheduled left` : '', d.pto ? `${payrollHours(d.pto)} PTO` : '', d.holiday ? `${payrollHours(d.holiday)} holiday` : '', d.straight ? `${payrollHours(d.straight)} straight` : '', d.overtime ? `${payrollHours(d.overtime)} OT` : ''].filter(Boolean).join(' · ') || 'No time entered';
        const quick = `<div class="payrollDayActions">${btn(`payroll:entry:work:${d.date}`, 'Shift', 'link')}${btn(`payroll:entry:partial:${d.date}`, 'Partial', 'link')}${btn(`payroll:entry:pto:${d.date}`, 'PTO', 'link')}${btn(`payroll:entry:holiday:${d.date}`, 'Holiday', 'link')}${btn(`payroll:entry:plan:${d.date}`, 'Extra', 'link')}${btn(`payroll:entry:off:${d.date}`, 'No shift', 'link')}${btn(`payroll:override:${d.date}`, 'Capacity', 'link')}</div>`;
        const entryButtons = entries.map((e) => e.type === 'plan'
          ? `${btn(`payroll:log:${d.date}:${e.id}`, 'Log planned time', 'link')}${btn(`payroll:editEntry:${d.date}:${e.id}`, 'Edit plan', 'link')}`
          : `${btn(`payroll:editEntry:${d.date}:${e.id}`, `Edit ${e.type}`, 'link')}${covered && e.type === 'work' ? '<small class="plannedLabel">Covered by weekly total</small>' : ''}`).join('');
        return `<div class="payrollDayRow"><div><b>${payrollFormatDay(d.date)}</b><small>${esc(details)}</small>${planned.length ? '<small class="plannedLabel">Planned work is not completed work.</small>' : ''}${entries.some((x) => x.type === 'off') ? '<small>No work or leave logged.</small>' : ''}</div><div>${entryButtons}${quick}</div></div>`;
      }).join('')}</div>`; }).join('') || '<p class="empty">Add a confirmed period and time entries to start your timecard.</p>'}
  </section>`;
}

function payrollMathMarkup(forecast, m) {
  const p = payrollState(), funding = p.funding[key];
  if (!funding || funding.openingCashCents === null) return `<section class="card pad"><h2>Show the math</h2><p>Set the month-start opening cash and dated payments before Grove shows a cash gap or a work target.</p>${btn('payroll:funding', 'Enter funding inputs', 'btn primary')}</section>`;
  const checks = payrollPeriodsForMonth(key).filter((x) => x.deposit.startsWith(key)).map((x) => payrollCheckCalc(x));
  return `<details class="card pad payrollMath"><summary>Show the math</summary><div class="payrollMathBreakdown"><div><span>Opening cash and posted net activity</span><b>${usd(forecast.cashSoFarCents)}</b></div><div><span>Unpaid budget needs</span><b>${usd(forecast.remainingCents)}</b></div><div><span>Projected paychecks and confirmed receipts</span><b>${usd(forecast.futureFundsCents)}</b></div><div><span>Minimum cushion</span><b>${usd(funding.cushionCents || 0)}</b></div><div class="payrollMathTotal"><span>Month-end gap</span><b>${forecast.incomplete ? 'Complete time split' : usd(forecast.monthGapCents)}</b></div></div>
    <h3 class="mt-4">Pay breakdown</h3><div class="payrollEvents">${checks.map((c) => { const missing = payrollCheckMissingWork(c); return `<div><span>Check deposited ${payrollFormatDay(c.deposit)} · ${payrollHours(c.straightMinutes)} straight · ${payrollHours(c.overtimeMinutes)} OT · ${payrollHours(c.ptoMinutes)} PTO · ${payrollHours(c.holidayMinutes)} paid holiday</span><b>${missing.length ? 'Incomplete time split' : `${usd(c.netCents)} estimated net`}</b><small>${usd(c.grossCents)} gross · ${payrollHours(c.workedMinutes + c.plannedMinutes + c.scheduledMinutes)} worked or scheduled · ${c.manualNet ? 'confirmed net override' : 'take-home estimate'}</small></div>`; }).join('') || '<p>No paycheck deposits are scheduled this month.</p>'}</div>
    <h3 class="mt-4">Dated cash events</h3><div class="payrollEvents">${forecast.events.map((event) => `<div><span>${payrollFormatDay(event.date)} · ${esc(event.label)}${event.unknownDate ? ' · Date unknown' : ''}${event.categoryId ? ` · ${btn('payroll:category:' + event.categoryId, 'Budget category', 'link')}` : ''}</span><b class="${event.amountCents < 0 ? '' : 'green'}">${event.amountCents < 0 ? '−' : '+'}${usd(Math.abs(event.amountCents))}</b><small>Balance ${usd(event.runningCents)}</small></div>`).join('') || '<p>No future cash events have been added.</p>'}</div>
    <p class="note">A category allowance without a payment date is placed at month-end. Earlier coverage cannot be confirmed without dates.</p>
    ${forecast.firstUncovered ? `<p class="warning">First uncovered: ${payrollFormatDay(forecast.firstUncovered.date)} · ${usd(forecast.firstUncovered.amountCents)} below the cushion after ${esc(forecast.firstUncovered.label)}.</p>` : `<p class="note">Projected cash stays at or above the selected cushion.</p>`}
    ${forecast.warnings.length ? `<div class="warning">${[...new Set(forecast.warnings)].map(esc).join('<br>')}</div>` : ''}
  </details>`;
}

function paycheckPage() {
  const p = payrollState();
  if (!p.settings) return `<section class="card pad payrollIntro"><h2>Plan work against real paydays</h2><p>Set your confirmed rates, payroll calendar, overtime rule, regular shifts and extra capacity. Grove keeps timecards, planned shifts and budget cash in this browser.</p><p>Use a representative paystub to estimate take-home. An average budget paycheck is never treated as base hourly pay.</p>${btn('payroll:setup', 'Set up Paycheck', 'btn primary')}</section>`;
  const allPeriods = payrollPeriodsForMonth(key);
  const depositPeriods = allPeriods.filter((x) => x.deposit.startsWith(key));
  const next = allPeriods.find((x) => x.deposit >= today) || allPeriods.at(-1);
  let selected = payrollSelectedCheck === 'month' ? null : (depositPeriods.find((x) => x.id === payrollSelectedCheck) || (next && payrollSelectedCheck === 'next' ? next : null));
  if (payrollSelectedCheck !== 'month' && !selected) selected = next;
  if (selected) payrollSelectedCheck = selected.id;
  const calc = selected ? payrollCheckCalc(selected) : null;
  const forecast = payrollBudgetForecast(key);
  const firstChangeable = allPeriods.map((x) => payrollCheckCalc(x)).find((x) => !x.locked && x.deposit >= today);
  const targetCheck = firstChangeable || calc;
  const targetMissing = targetCheck ? payrollCheckMissingWork(targetCheck) : [];
  const inputsIncomplete = forecast.incomplete || targetMissing.length > 0 || !payrollHasSchedule();
  const plan = targetCheck && forecast.funded && (inputsIncomplete || forecast.monthGapCents > 0 || forecast.firstUncovered)
    ? payrollPlanForMonth(key, targetCheck)
    : null;
  const need = Math.max(forecast.monthGapCents || 0, forecast.firstUncovered?.amountCents || 0);
  const displayGap = inputsIncomplete ? null : plan?.forecast ? Math.max(plan.forecast.monthGapCents || 0, plan.forecast.firstUncovered?.amountCents || 0) : need;
  const bestUncovered = plan?.forecast ? Math.max(plan.forecast.monthGapCents || 0, plan.forecast.firstUncovered?.amountCents || 0) : need;
  const targetNet = targetCheck && !inputsIncomplete ? targetCheck.netCents + (plan?.status === 'covered' ? (plan.netGainCents || 0) : need) : null;
  const shiftDays = plan?.status === 'covered' || plan?.status === 'unreachable'
    ? Object.entries(plan.additions || {}).map(([date, minutes]) => ({ date, minutes }))
    : [];
  const candidates = targetCheck ? payrollAvailableDays(targetCheck) : [];
  const previewDays = inputsIncomplete ? [] : candidates.map((d) => ({ ...d, minutes: plan?.additions?.[d.date] || 0 }));
  const nextLocked = next && payrollCheckCalc(next).locked;
  const nextMonthPeriod = allPeriods.find((x) => x.deposit.startsWith(move(key, 1)));
  const weeklyPlanRows = plan?.revised?.weeks?.map((after) => {
    const before = plan.check?.weeks?.find((x) => x.start === after.start) || after;
    return `<div>${payrollFormatDay(after.start)}: ${payrollHours(before.worked)} before → ${payrollHours(after.worked)} after · ${payrollHours(after.straight)} straight · ${payrollHours(after.overtime)} OT</div>`;
  }).join('') || '';
  const otHeadroom = plan?.check?.rule?.thresholdMode === 'period'
    ? `Qualifying work before the pay-period threshold: ${payrollHours(Math.max(0, plan.check.rule.thresholdMinutes - sum(plan.check.weeks, (w) => w.eligible))) }.`
    : (plan?.check?.weeks || []).filter((w) => w.eligible < w.threshold).map((w) => `${payrollFormatDay(w.start)}: ${payrollHours(w.threshold - w.eligible)} before OT`).join(' · ');
  const selectOptions = [['month', `Full ${monthTitle(key)}`], ...depositPeriods.map((x) => [x.id, `Check · ${payrollFormatDay(x.deposit)}`])];
  if (next && !selectOptions.some(([id]) => id === next.id)) selectOptions.push([next.id, `Next check · ${payrollFormatDay(next.deposit)}`]);
  const page = `<section class="payrollDecision card pad">
    <div class="payrollDecisionTop"><div><p class="eyebrow">${selected ? 'Selected paycheck' : 'Month view'}</p><div class="payrollPageHeading"><h2>${selected ? `Deposit ${payrollFormatDay(selected.deposit)}` : monthTitle(key)}</h2>${btn('payroll:help', icon('info', 17), 'square small', 'How Grove estimates this check')}</div>${selected ? `<p>Pay period ${payrollFormatDay(selected.start)}–${payrollFormatDay(selected.end)} · last eligible day ${payrollFormatDay(selected.cutoff)}</p>` : '<p>All checks and payments in the selected month.</p>'}</div><label>View<select id="payrollCheckSelect">${options(selectOptions, selected?.id || 'month')}</select></label></div>
    ${!forecast.funded ? `<div class="warning">Enter month-start cash and dated payments before Grove calculates a precise work target. ${btn('payroll:funding', 'Set up this month', 'link')}</div>` : ''}
    ${inputsIncomplete ? `<div class="warning">Set regular workdays and confirmed extra-time capacity, then add a dated worked-time entry or a workweek total for each past scheduled shift before Grove estimates extra hours. ${[...new Set([...forecast.warnings, ...targetMissing.map((d) => `Work hours need a dated entry or workweek total for ${payrollFormatDay(d)}.`)])].map(esc).join(' ')}</div>` : ''}
    ${nextLocked ? `<div class="warning"><b>Next check is locked.</b> ${esc(payrollFormatDay(next.deposit))} is past the eligible cutoff. Extra work can affect the check deposited ${firstChangeable ? payrollFormatDay(firstChangeable.deposit) : 'after the next changeable period'}.</div>` : ''}
    ${selected ? `<div class="payrollActionRow">${btn('payroll:match:' + selected.id, 'Match posted deposit', 'link')}${btn('payroll:received:' + selected.id, 'Mark received', 'link')}</div>` : ''}
    ${targetCheck ? `<div class="payrollNumbers"><div><small>Current projected net</small><b>${inputsIncomplete ? 'Complete time split' : usd(targetCheck.netCents)}</b></div><div><small>Target net</small><b>${inputsIncomplete ? 'Complete time split' : !forecast.funded ? 'Set up funding' : usd(targetNet)}</b></div><div><small>Remaining gap after preview</small><b class="${inputsIncomplete ? '' : displayGap ? 'red' : 'green'}">${inputsIncomplete ? 'Complete time split' : forecast.funded ? usd(displayGap) : '—'}</b></div><div><small>Recommendation</small><b>${!forecast.funded ? 'Add funding inputs' : inputsIncomplete ? 'Add missing time' : plan?.status === 'covered' && plan.minutes ? `${payrollHours(plan.minutes)} extra hours` : plan?.status === 'covered' ? '0 additional hours needed' : plan?.status === 'locked' ? 'Next check is locked' : plan?.status === 'unreachable' ? `${usd(plan.maxNetGainCents || 0)} max extra net` : 'Review dated payments'}</b></div></div>` : '<p>Add another manual period or check calendar dates.</p>'}
    ${forecast.funded && plan?.status === 'unreachable' ? `<p class="warning">Best available schedule adds ${usd(plan.maxNetGainCents || 0)} estimated take-home. ${usd(bestUncovered)} remains uncovered${plan.forecast?.firstUncovered ? ` by ${payrollFormatDay(plan.forecast.firstUncovered.date)}` : forecast.firstUncovered ? ` by ${payrollFormatDay(forecast.firstUncovered.date)}` : ''}. Extra shifts are not guaranteed or approved.</p>` : ''}
    ${forecast.funded && !inputsIncomplete && !plan && need === 0 ? '<p class="coveredLine">Projected funds cover the month. 0 additional hours needed.</p>' : ''}
    ${targetCheck && plan?.status === 'covered' && plan.minutes ? `<div class="payrollRecommendation"><b>Work ${payrollHours(plan.minutes)} more by ${payrollFormatDay(shiftDays.at(-1)?.date || plan.check.cutoff)}</b><p>The ${payrollFormatDay(plan.check.deposit)} check is projected at ${usd(plan.check.netCents)} before its suggested shifts and ${usd(plan.revised.netCents)} after them. Added take-home on this check is ${usd(plan.primaryNetGainCents)}; across all listed checks it is ${usd(plan.totalNetGainCents)}.</p><div class="payrollWeekMath">${weeklyPlanRows}</div><p>${esc(otHeadroom || 'No additional qualifying work remains before the overtime threshold.')}</p><div class="payrollSuggested">${shiftDays.map((x) => `${payrollFormatDay(x.date)} +${payrollHours(x.minutes)}`).join(' · ')}</div></div>` : ''}
    ${targetCheck && plan?.status === 'covered' && plan.minutes ? `<button id="payrollAccept" type="button" class="btn primary" data-act="payroll:accept:${targetCheck.id}">Add suggested shifts to schedule</button>` : ''}
    ${nextMonthPeriod ? `<p class="note">Next-month preview: ${payrollFormatDay(nextMonthPeriod.deposit)} check · ${usd(payrollCheckCalc(nextMonthPeriod).netCents)} estimated net. Work after the current month's cutoff arrives with this deposit.</p>` : ''}
  </section>
  <section id="payrollTry" data-check-id="${targetCheck?.id || ''}" class="card pad payrollTools"><div class="cardTitle"><div><h2>Try different hours</h2><p>Preview updates as you change available extra time. Nothing is scheduled until you accept it.</p></div>${btn('payroll:setup', 'Edit setup', 'link')}</div>
    ${targetCheck && previewDays.length ? `<div class="payrollTryGrid">${previewDays.map((d) => `<label>${payrollFormatDay(d.date)}<small>Up to ${payrollHours(d.capacity)}</small><input data-payroll-extra="${d.date}" type="number" inputmode="decimal" min="0" max="${d.capacity / 60}" step="${p.settings.incrementMinutes / 60}" value="${d.minutes / 60}"></label>`).join('')}</div><p id="payrollTryPreview" class="note" aria-live="polite">Adjust a day to preview the check and remaining gap.</p>${btn(`payroll:accept:${targetCheck.id}`, 'Add preview to schedule', 'btn primary')}` : '<p class="note">There are no available extra hours before this check’s cutoff. Change a date’s capacity in setup if your employer allows it.</p>'}
  </section>
  <section class="payrollSetupGrid"><div class="card pad"><div class="cardTitle"><div><h2>Funding and payment dates</h2><p>Use the live Grove budget and selected month.</p></div>${btn('payroll:funding', forecast.funded ? 'Edit inputs' : 'Set up', 'link')}</div>
    ${forecast.funded ? `<div class="payrollBudgetBrief"><div><small>Month-end gap</small><b>${forecast.incomplete ? 'Complete time split' : usd(forecast.monthGapCents)}</b></div><div><small>First uncovered date</small><b>${forecast.firstUncovered ? `${payrollFormatDay(forecast.firstUncovered.date)} · ${usd(forecast.firstUncovered.amountCents)}` : 'None'}</b></div><div><small>Largest deficit</small><b>${usd(forecast.largestDeficitCents)}</b></div></div>` : '<p>Opening cash is required, including an explicit zero when appropriate.</p>'}
    <div class="payrollActionRow">${btn('payroll:obligation', 'Add dated payment', 'btn')}${btn('payroll:inflow', 'Add confirmed receipt', 'btn')}</div>
    <div class="payrollObligations">${(payrollState().funding[key]?.obligations || []).map((o) => btn('payroll:obligation:' + o.id, `<span>${esc(o.name)} · ${payrollFormatDay(o.dueDate)}</span><b>${usd(o.amountCents)}</b>`, 'payrollListRow')).join('') || '<p class="note">No dated payments yet. Undated category allowance appears at month-end, so earlier bill coverage cannot be confirmed.</p>'}</div>
  </div><div>${payrollTimecardMarkup(calc, key)}</div></section>
  ${payrollMathMarkup(forecast, month())}
  <section class="card pad payrollSetupGrid"><div><h2>Payroll rules</h2><p>${esc(payrollRateAt(today)?.thresholdMode === 'week' ? `${payrollRateAt(today)?.thresholdMinutes / 60} hour weekly overtime threshold` : `${payrollRateAt(today)?.thresholdMinutes / 60} hour pay-period threshold`)} · workweek starts ${payrollDayName(payrollRateAt(today)?.workweekStart || 0)} · ${payrollRateAt(today)?.countPTO ? 'PTO counts' : 'PTO does not count'} · ${payrollRateAt(today)?.countHoliday ? 'paid holidays count' : 'paid holidays do not count'} toward the threshold.</p><p>${p.settings.frequency === 'biweekly' ? 'Biweekly' : p.settings.frequency === 'weekly' ? 'Weekly' : 'Manual'} calendar · ${p.settings.incrementMinutes}-minute scheduling increments · estimated take-home.</p></div><div class="payrollActionRow">${btn('payroll:setup', 'Edit rates and schedule', 'btn')}${selected ? btn('payroll:period:' + selected.id, 'Adjust dates', 'btn') : ''}${selected ? btn('payroll:adjust:' + selected.id, 'Adjust estimate', 'btn') : ''}${p.settings.frequency === 'manual' ? btn('payroll:addPeriod', 'Add manual period', 'btn') : ''}</div></section>`;
  return page;
}

function payrollAction(id, extra = '') {
  const parts = extra ? extra.split(':') : [];
  if (id === 'help') return payrollShowHelp();
  if (id === 'setup') return payrollEditSetup();
  if (id === 'funding') return payrollEditFunding();
  if (id === 'obligation') return payrollEditObligation(parts[0] || '');
  if (id === 'deleteObligation') {
    const p = payrollState(), f = p.funding[key];
    if (f) f.obligations = (f.obligations || []).filter((x) => x.id !== extra);
    commit('Dated payment removed', 'Paycheck');
    return;
  }
  if (id === 'inflow') return payrollEditInflow();
  if (id === 'weeklyTotal') return payrollEditWeeklyTotal(extra);
  if (id === 'clearWeeklyTotal') return payrollClearWeeklyTotal(extra);
  if (id === 'entry') return payrollOpenEntry(parts[0] || 'work', parts[1] || today);
  if (id === 'override') return payrollEditDateOverride(extra);
  if (id === 'editEntry') return payrollOpenEntry('work', parts[0], parts[1]);
  if (id === 'removeEntry') return payrollRemoveEntry(id ? parts[0] : '', parts[1]);
  if (id === 'log') return payrollLogPlan(parts[0], parts[1]);
  if (id === 'period') {
    const period = payrollPeriodsForMonth(key).find((x) => x.id === extra);
    if (period) return payrollEditPeriod(period);
  }
  if (id === 'addPeriod') return payrollAddManualPeriod();
  if (id === 'adjust') {
    const period = payrollPeriodsForMonth(key).find((x) => x.id === extra);
    if (period) return payrollSetOverride(period);
  }
  if (id === 'match') {
    const period = payrollPeriodsForMonth(key).find((x) => x.id === extra);
    if (period) return payrollMatchDeposit(period);
  }
  if (id === 'received') {
    const period = payrollPeriodsForMonth(key).find((x) => x.id === extra);
    if (period) return payrollMarkReceived(period);
  }
  if (id === 'accept') {
    const period = payrollPeriodsForMonth(key).find((x) => x.id === extra);
    if (period) return payrollAcceptPreview(period);
  }
  if (id === 'category') {
    tab = 'Budget';
    setRoute('Budget', key);
    return;
  }
}
