'use strict';

function payrollBlank() {
  return { version: 1, settings: null, periods: {}, entries: {}, weeklyTotals: {}, funding: {} };
}

function payrollValidateData(p) {
  const fail = () => {
    throw Error('Invalid payroll data in this backup.');
  };
  const date = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && payrollValidDate(v);
  const whole = (v, max = 1e8) => Number.isSafeInteger(v) && v >= 0 && v <= max;
  if (!p || p.version !== 1 || !p.entries || typeof p.entries !== 'object' || Array.isArray(p.entries) ||
      !p.periods || typeof p.periods !== 'object' || Array.isArray(p.periods) ||
      !p.funding || typeof p.funding !== 'object' || Array.isArray(p.funding)) fail();
  if (p.weeklyTotals === undefined) p.weeklyTotals = {};
  if (!p.weeklyTotals || typeof p.weeklyTotals !== 'object' || Array.isArray(p.weeklyTotals)) fail();
  if (p.settings) {
    const s = p.settings;
    if (!['weekly', 'biweekly', 'manual'].includes(s.frequency) || !s.anchor ||
        !date(s.anchor.start) || !date(s.anchor.end) || !date(s.anchor.deposit) || !date(s.anchor.cutoff) ||
        s.anchor.end < s.anchor.start || !Array.isArray(s.schedule) || s.schedule.length !== 7 ||
        ![15, 30, 60].includes(s.incrementMinutes) ||
        s.schedule.some((d, i) => d.day !== i || !whole(d.minutes, 1440) || !whole(d.extraMinutes, 1440) || typeof d.available !== 'boolean') ||
        !Array.isArray(s.rates) || !s.rates.length || s.rates.some((r) =>
          !date(r.fromDate) || !whole(r.regularRateCents, 1e7) || !whole(r.otRateCents, 1e7) ||
          !whole(r.retentionBps, 10000) || !whole(r.fixedDeductionsCents, 1e9) ||
          !(r.additionalRetentionBps === null || whole(r.additionalRetentionBps, 10000)) ||
          !whole(r.thresholdMinutes, 10080) || !['week', 'period'].includes(r.thresholdMode) ||
          !Number.isInteger(r.workweekStart) || r.workweekStart < 0 || r.workweekStart > 6 ||
          typeof r.countPTO !== 'boolean' || typeof r.countHoliday !== 'boolean')) fail();
    if (s.frequency === 'manual' && (!Array.isArray(s.manualPeriods) || s.manualPeriods.some((x) =>
      !date(x.start) || !date(x.end) || !date(x.deposit) || !date(x.cutoff) || x.end < x.start))) fail();
  }
  for (const [day, list] of Object.entries(p.entries)) {
    if (!date(day) || !Array.isArray(list) || list.some((e) =>
      !/^[a-z0-9_-]{1,100}$/i.test(e.id || '') || !['work', 'pto', 'holiday', 'plan', 'off'].includes(e.type) ||
      !whole(e.minutes, 1440) || (e.type === 'off' ? e.minutes !== 0 : e.minutes === 0))) fail();
  }
  for (const [weekStart, total] of Object.entries(p.weeklyTotals)) {
    if (!date(weekStart) || !total || total.weekStart !== weekStart || !date(total.throughDate) || total.throughDate > today ||
        total.throughDate < weekStart || total.throughDate > payrollDateAdd(weekStart, 6) ||
        !whole(total.workedMinutes, 10080) || total.workedMinutes === 0) fail();
  }
  for (const [id, x] of Object.entries(p.periods)) {
    if (!/^[a-z0-9_-]{1,100}$/i.test(id) || !x || typeof x !== 'object' ||
        (x.start && !date(x.start)) || (x.end && !date(x.end)) || (x.deposit && !date(x.deposit)) ||
        (x.cutoff && !date(x.cutoff)) || (x.netOverrideCents != null && !whole(x.netOverrideCents, 1e10)) ||
        (x.grossAdjustmentCents != null && !Number.isSafeInteger(x.grossAdjustmentCents)) ||
        (x.receivedTxId != null && typeof x.receivedTxId !== 'string') ||
        (x.received && (!date(x.received.date) || !whole(x.received.amountCents, 1e10)))) fail();
  }
  for (const [month, f] of Object.entries(p.funding)) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !f || typeof f !== 'object' ||
        !(f.openingCashCents === null || whole(f.openingCashCents, 1e10)) ||
        !whole(f.cushionCents || 0, 1e10) || !['full', 'required'].includes(f.mode || 'full') ||
        !Array.isArray(f.requiredCatIds || []) || !Array.isArray(f.obligations || []) || !Array.isArray(f.inflows || [])) fail();
    for (const o of f.obligations || []) if (!/^[a-z0-9_-]{1,100}$/i.test(o.id || '') || !date(o.dueDate) ||
      !whole(o.amountCents, 1e10) || !whole(o.paidCents || 0, 1e10) || typeof o.categoryId !== 'string') fail();
    for (const i of f.inflows || []) if (!/^[a-z0-9_-]{1,100}$/i.test(i.id || '') || !date(i.date) ||
      !whole(i.amountCents, 1e10) || typeof i.confirmed !== 'boolean') fail();
  }
  return p;
}

try {
  if (db.payroll) payrollValidateData(db.payroll);
} catch {
  db.payroll = null;
  saved = false;
}

function payrollState() {
  if (!db.payroll) db.payroll = payrollBlank();
  return db.payroll;
}
function payrollValidDate(s) {
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === s;
}
function payrollDateAdd(s, n) {
  const d = new Date(`${s}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function payrollDateDiff(a, b) {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
}
function payrollMonthEnd(k) {
  return payrollDateAdd(`${move(k, 1)}-01`, -1);
}
function payrollDayOfWeek(d) {
  return new Date(`${d}T12:00:00Z`).getUTCDay();
}
function payrollWeekStart(d, weekStarts = 1) {
  return payrollDateAdd(d, -((payrollDayOfWeek(d) - weekStarts + 7) % 7));
}
function payrollHours(minutes) {
  const hours = Math.floor(minutes / 60), mins = minutes % 60;
  return mins ? `${hours}h ${String(mins).padStart(2, '0')}m` : `${hours}h`;
}
function payrollDayName(day) {
  return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][day];
}
function payrollFormatDay(date) {
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}
function payrollCentsInput(value) {
  const v = cents(value);
  if (v === null || v < 0) throw Error('Enter a nonnegative dollar amount.');
  return v;
}
function payrollReadMinutes(value, allowZero = true, maxHours = 24, description = 'daily entry') {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || (!allowZero && n === 0)) throw Error('Enter valid hours.');
  const minutes = Math.round(n * 60);
  if (minutes > maxHours * 60) {
    throw Error(maxHours === 24
      ? 'A single-day entry cannot exceed 24 hours. For hours across multiple days, use Enter workweek total and split totals by employer workweek.'
      : `That ${description} cannot exceed ${maxHours} hours.`);
  }
  return minutes;
}
function payrollDateInput(name, label, value, required = true) {
  return `<label>${esc(label)}<input type="date" name="${name}" ${required ? 'required' : ''} value="${esc(value || '')}"></label>`;
}
function payrollMoney(name, label, value, required = true) {
  return `<label>${esc(label)}<div class="cash"><span>$</span><input name="${name}" inputmode="decimal" ${required ? 'required' : ''} value="${value == null ? '' : editable(value)}"></div></label>`;
}

function payrollRateAt(date) {
  const s = payrollState().settings;
  if (!s?.rates?.length) return null;
  return [...s.rates].sort((a, b) => a.fromDate.localeCompare(b.fromDate)).filter((r) => r.fromDate <= date).at(-1) || s.rates[0];
}
function payrollPeriodFor(date) {
  const p = payrollState(), s = p.settings;
  if (!s) return null;
  let base;
  if (s.frequency === 'manual') {
    const manual = [...(s.manualPeriods || [])].sort((a, b) => a.start.localeCompare(b.start)).map((x, i, all) => {
      const period = { ...x, id: x.id || `p-${x.start}`, ...(p.periods[x.id || `p-${x.start}`] || {}) };
      const previous = i ? { ...all[i - 1], ...(p.periods[all[i - 1].id || `p-${all[i - 1].start}`] || {}) } : null;
      period.earningStart = previous && previous.cutoff < previous.end ? payrollDateAdd(previous.cutoff, 1) : period.start;
      return period;
    });
    base = manual.find((x) => x.earningStart <= date && date <= x.cutoff) || manual.find((x) => x.start <= date && date <= x.end);
    if (!base) return null;
  } else {
    const span = s.frequency === 'weekly' ? 7 : 14;
    const anchorStart = s.anchor.start;
    const index = Math.floor(payrollDateDiff(anchorStart, date) / span);
    const startOffset = (field) => payrollDateDiff(anchorStart, s.anchor[field]);
    const makePeriod = (at) => {
      const start = payrollDateAdd(anchorStart, at * span);
      const id = `p-${start}`;
      const period = {
        id,
        start,
        end: payrollDateAdd(start, span - 1),
        deposit: payrollDateAdd(start, startOffset('deposit')),
        cutoff: payrollDateAdd(start, startOffset('cutoff')),
        ...(p.periods[id] || {}),
      };
      const priorStart = payrollDateAdd(anchorStart, (at - 1) * span);
      const priorId = `p-${priorStart}`;
      const prior = {
        start: priorStart,
        end: payrollDateAdd(priorStart, span - 1),
        cutoff: payrollDateAdd(priorStart, startOffset('cutoff')),
        ...(p.periods[priorId] || {}),
      };
      period.earningStart = at > 0 && prior.cutoff < prior.end ? payrollDateAdd(prior.cutoff, 1) : start;
      return period;
    };
    base = makePeriod(index);
    if (date > base.cutoff && date <= base.end) {
      const next = makePeriod(index + 1);
      if (next.earningStart <= date && date <= next.cutoff) base = next;
    }
  }
  return base;
}
function payrollPeriodsForMonth(month) {
  const s = payrollState().settings;
  if (!s) return [];
  if (s.frequency === 'manual') {
    const list = [...(s.manualPeriods || [])].sort((a, b) => a.start.localeCompare(b.start));
    return list.map((x, i) => {
      const id = x.id || `p-${x.start}`, period = { ...x, id, ...(payrollState().periods[id] || {}) };
      const previous = i ? { ...list[i - 1], ...(payrollState().periods[list[i - 1].id || `p-${list[i - 1].start}`] || {}) } : null;
      period.earningStart = previous && previous.cutoff < previous.end ? payrollDateAdd(previous.cutoff, 1) : period.start;
      return period;
    });
  }
  const first = `${month}-01`, last = payrollDateAdd(payrollMonthEnd(month), 45);
  const found = new Map();
  for (let d = payrollDateAdd(first, -20); d <= last; d = payrollDateAdd(d, 1)) {
    const period = payrollPeriodFor(d);
    if (period) found.set(period.id, period);
  }
  return [...found.values()].sort((a, b) => a.deposit.localeCompare(b.deposit));
}
function payrollDateSchedule(date) {
  const s = payrollState().settings;
  if (!s) return { minutes: 0, extraMinutes: 0, available: false };
  const d = s.schedule[payrollDayOfWeek(date)];
  const override = s.dateOverrides?.[date];
  return override ? { ...d, ...override } : d;
}
function payrollHasSchedule() {
  const s = payrollState().settings;
  return !!s && (s.schedule.some((d) => d.minutes > 0 || (d.available && d.extraMinutes > 0)) ||
    Object.values(s.dateOverrides || {}).some((d) => d.minutes > 0 || (d.available && d.extraMinutes > 0)));
}
function payrollEntriesOn(date) {
  return payrollState().entries[date] || [];
}
function payrollWeeklyTotalFor(date) {
  const rule = payrollRateAt(date);
  if (!rule) return null;
  const start = payrollWeekStart(date, rule.workweekStart);
  const total = payrollState().weeklyTotals?.[start];
  return total && date <= total.throughDate ? total : null;
}
function payrollEntryTotals(date) {
  const list = payrollEntriesOn(date);
  const weekly = payrollWeeklyTotalFor(date);
  const workEntries = list.filter((x) => x.type === 'work' && !weekly);
  const totalOnDate = weekly && weekly.throughDate === date ? weekly.workedMinutes : 0;
  return {
    work: sum(workEntries, (x) => x.minutes) + totalOnDate,
    regularWork: sum(workEntries.filter((x) => !x.planId), (x) => x.minutes) + totalOnDate,
    extraWorked: sum(workEntries.filter((x) => !!x.planId), (x) => x.minutes),
    pto: sum(list.filter((x) => x.type === 'pto'), (x) => x.minutes),
    holiday: sum(list.filter((x) => x.type === 'holiday'), (x) => x.minutes),
    plan: sum(list.filter((x) => x.type === 'plan'), (x) => x.minutes),
  };
}
function payrollDailyRecord(date, period, extraAdds = {}) {
  const entry = payrollEntryTotals(date), schedule = payrollDateSchedule(date);
  const inCheck = (period.earningStart || period.start) <= date && date <= period.cutoff;
  const plannedRegular = inCheck && date >= today
    ? Math.max(0, schedule.minutes - entry.regularWork - entry.pto - entry.holiday)
    : 0;
  const worked = entry.work + entry.plan + (extraAdds[date] || 0) + plannedRegular;
  return {
    date,
    actualWork: entry.work,
    plannedExtra: entry.plan + (extraAdds[date] || 0),
    scheduled: plannedRegular,
    work: worked,
    pto: entry.pto,
    holiday: entry.holiday,
    scheduledLeft: plannedRegular,
  };
}
function payrollCheckCalc(period, extraAdds = {}) {
  const p = payrollState(), s = p.settings;
  const earningStart = period.earningStart || period.start;
  const startWeek = payrollWeekStart(earningStart, payrollRateAt(earningStart)?.workweekStart ?? 1);
  const endWeek = payrollDateAdd(payrollWeekStart(period.cutoff, payrollRateAt(period.cutoff)?.workweekStart ?? 1), 6);
  const projectionWindow = { ...period, start: startWeek, earningStart: startWeek, cutoff: endWeek };
  const days = [];
  for (let date = startWeek; date <= endWeek; date = payrollDateAdd(date, 1)) {
    const anyStored = payrollEntriesOn(date).length > 0;
    const weeklyTotal = payrollWeeklyTotalFor(date);
    const totalEndsHere = weeklyTotal?.throughDate === date;
    const inCheck = earningStart <= date && date <= period.cutoff;
    if (inCheck || anyStored || totalEndsHere || date >= today) days.push(payrollDailyRecord(date, projectionWindow, extraAdds));
  }
  const weeks = new Map();
  for (const day of days) {
    const rule = payrollRateAt(day.date) || s.rates[0];
    const wk = payrollWeekStart(day.date, rule.workweekStart);
    if (!weeks.has(wk)) weeks.set(wk, { start: wk, days: [], rule });
    weeks.get(wk).days.push(day);
  }
  const periodRule = payrollRateAt(period.start) || s.rates[0];
  if (periodRule.thresholdMode === 'period') {
    const paidDays = days.filter((d) => earningStart <= d.date && d.date <= period.cutoff);
    const worked = sum(paidDays, (d) => d.work);
    const pto = sum(paidDays, (d) => d.pto);
    const holiday = sum(paidDays, (d) => d.holiday);
    const eligible = worked + (periodRule.countPTO ? pto : 0) + (periodRule.countHoliday ? holiday : 0);
    let overtime = Math.min(worked, Math.max(0, eligible - periodRule.thresholdMinutes));
    for (const day of [...paidDays].sort((a, b) => b.date.localeCompare(a.date))) {
      day.overtime = Math.min(day.work, overtime);
      overtime -= day.overtime;
      day.straight = day.work - day.overtime;
      day.weekStart = payrollWeekStart(day.date, periodRule.workweekStart);
    }
    for (const week of weeks.values()) {
      week.worked = sum(week.days.filter((d) => earningStart <= d.date && d.date <= period.cutoff), (d) => d.work);
      week.pto = sum(week.days.filter((d) => earningStart <= d.date && d.date <= period.cutoff), (d) => d.pto);
      week.holiday = sum(week.days.filter((d) => earningStart <= d.date && d.date <= period.cutoff), (d) => d.holiday);
      week.overtime = sum(week.days.filter((d) => earningStart <= d.date && d.date <= period.cutoff), (d) => d.overtime || 0);
      week.straight = week.worked - week.overtime;
      week.threshold = periodRule.thresholdMinutes;
      week.eligible = week.worked + (periodRule.countPTO ? week.pto : 0) + (periodRule.countHoliday ? week.holiday : 0);
    }
  } else for (const week of weeks.values()) {
    const worked = sum(week.days, (d) => d.work);
    const pto = sum(week.days, (d) => d.pto);
    const holiday = sum(week.days, (d) => d.holiday);
    const eligible = worked + (week.rule.countPTO ? pto : 0) + (week.rule.countHoliday ? holiday : 0);
    const threshold = week.rule.thresholdMinutes;
    let overtime = Math.min(worked, Math.max(0, eligible - threshold));
    const ordered = [...week.days].sort((a, b) => b.date.localeCompare(a.date));
    for (const day of ordered) {
      day.overtime = Math.min(day.work, overtime);
      overtime -= day.overtime;
      day.straight = day.work - day.overtime;
      day.weekStart = week.start;
    }
    week.worked = worked;
    week.pto = pto;
    week.holiday = holiday;
    week.eligible = eligible;
    week.overtime = Math.min(worked, Math.max(0, eligible - threshold));
    week.straight = worked - week.overtime;
    week.threshold = threshold;
  }
  const earningDays = days.filter((d) => earningStart <= d.date && d.date <= period.cutoff);
  let grossNumerator = 0;
  for (const day of earningDays) {
    const rate = payrollRateAt(day.date) || s.rates[0];
    grossNumerator += (day.straight + day.pto + day.holiday) * rate.regularRateCents + day.overtime * rate.otRateCents;
  }
  let grossCents = Math.round(grossNumerator / 60);
  const fixedRate = payrollRateAt(period.start) || s.rates[0];
  grossCents += p.periods[period.id]?.grossAdjustmentCents || 0;
  const override = p.periods[period.id] || {};
  const netCents = override.netOverrideCents == null
    ? Math.max(0, Math.round(grossCents * fixedRate.retentionBps / 10000) - fixedRate.fixedDeductionsCents)
    : override.netOverrideCents;
  return {
    ...period,
    grossCents,
    netCents,
    locked: !!override.netOverrideCents || period.cutoff < today,
    manualNet: override.netOverrideCents != null,
    workedMinutes: sum(earningDays, (d) => d.actualWork),
    scheduledMinutes: sum(earningDays, (d) => d.scheduled),
    plannedMinutes: sum(earningDays, (d) => d.plannedExtra),
    ptoMinutes: sum(earningDays, (d) => d.pto),
    holidayMinutes: sum(earningDays, (d) => d.holiday),
    straightMinutes: sum(earningDays, (d) => d.straight),
    overtimeMinutes: sum(earningDays, (d) => d.overtime),
    weeks: [...weeks.values()],
    days: earningDays,
    rule: fixedRate,
  };
}
function payrollCheckMissingWork(period) {
  if (!payrollState().settings) return [];
  const rule = payrollRateAt(period.start);
  const earningStart = period.earningStart || period.start;
  const from = payrollWeekStart(earningStart, rule?.workweekStart ?? 1);
  const through = period.cutoff < today ? period.cutoff : payrollDateAdd(today, -1);
  if (through < from) return [];
  const missing = [];
  for (let date = from; date <= through; date = payrollDateAdd(date, 1)) {
    if (date > period.cutoff) break;
    const schedule = payrollDateSchedule(date), total = payrollWeeklyTotalFor(date);
    if (total || (!schedule.minutes && !schedule.available)) continue;
    const entries = payrollEntriesOn(date);
    if (!entries.some((x) => x.type === 'work' || x.type === 'pto' || x.type === 'holiday' || x.type === 'off')) missing.push(date);
  }
  return missing;
}

function payrollObligationPaid(obligation, m, asOf) {
  let paid = obligation.paidCents || 0;
  if (obligation.txId) {
    const linked = m.tx.find((t) => t.id === obligation.txId);
    if (linked && linked.date <= asOf && linked.value < 0) paid += Math.abs(linked.value);
  }
  return Math.min(obligation.amountCents, paid);
}
function payrollBudgetForecast(monthKey, netOverrides = {}) {
  const p = payrollState(), f = p.funding[monthKey];
  const m = db.months[monthKey] || makeMonth();
  const monthStart = `${monthKey}-01`, monthEnd = payrollMonthEnd(monthKey);
  const asOf = today < monthStart ? payrollDateAdd(monthStart, -1) : today > monthEnd ? monthEnd : today;
  const result = {
    configured: !!p.settings,
    funded: !!f && f.openingCashCents !== null,
    monthGapCents: null,
    cashSoFarCents: 0,
    remainingCents: 0,
    futureFundsCents: 0,
    firstUncovered: null,
    largestDeficitCents: 0,
    events: [],
    checks: [],
    warnings: [],
    incomplete: false,
    asOf,
  };
  if (!p.settings || !f || f.openingCashCents === null) return result;
  const posted = m.tx.filter((x) => monthStart <= x.date && x.date <= asOf);
  result.cashSoFarCents = f.openingCashCents + sum(posted, (x) => x.value);
  const monthChecks = payrollPeriodsForMonth(monthKey).filter((x) => monthStart <= x.deposit && x.deposit <= monthEnd);
  for (const period of monthChecks) {
    const calc = payrollCheckCalc(period);
    const override = p.periods[period.id] || {};
    const linkedTx = override.receivedTxId ? m.tx.find((x) => x.id === override.receivedTxId) : null;
    const linkedValid = !!linkedTx && linkedTx.value > 0 && Math.abs(payrollDateDiff(period.deposit, linkedTx.date)) <= 3;
    if (override.receivedTxId && !linkedValid) result.warnings.push(`Broken deposit link for ${payrollFormatDay(period.deposit)}.`);
    const received = override.received || null;
    if (linkedValid && linkedTx.date <= asOf) continue;
    if (received && received.date <= asOf) {
      continue;
    }
    if (received) {
      result.futureFundsCents += received.amountCents;
      result.events.push({ date: received.date, amountCents: received.amountCents, kind: 'income', label: `Received paycheck ${payrollFormatDay(received.date)}`, periodId: period.id });
      continue;
    }
    if (linkedValid) {
      if (linkedTx.date > asOf) {
        result.futureFundsCents += linkedTx.value;
        result.events.push({ date: linkedTx.date, amountCents: linkedTx.value, kind: 'income', label: `Matched paycheck ${payrollFormatDay(linkedTx.date)}`, periodId: period.id });
      }
      continue;
    }
    const net = netOverrides[period.id] ?? calc.netCents;
    result.checks.push({ ...calc, netCents: net });
    const suggestions = m.tx.filter((x) => x.value > 0 && x.date === period.deposit && Math.abs(x.value - net) <= 2500);
    if (suggestions.length) {
      result.warnings.push(suggestions.length === 1
        ? `Possible paycheck match on ${payrollFormatDay(period.deposit)} needs confirmation.`
        : `Several possible paycheck matches on ${payrollFormatDay(period.deposit)} need confirmation.`);
      if (period.deposit <= asOf) continue;
    }
    if (period.deposit < asOf) {
      result.warnings.push(`The ${payrollFormatDay(period.deposit)} deposit is not reconciled.`);
      continue;
    }
    if (!payrollHasSchedule()) {
      result.incomplete = true;
      result.warnings.push('Set regular workdays and confirmed extra-time capacity before Grove estimates paycheck income.');
      continue;
    }
    const missing = payrollCheckMissingWork(period);
    if (missing.length) {
      result.incomplete = true;
      result.warnings.push(`Work hours need a dated entry or workweek total for ${missing.slice(0, 4).map(payrollFormatDay).join(', ')}${missing.length > 4 ? ` and ${missing.length - 4} more date(s)` : ''}.`);
      continue;
    }
    result.futureFundsCents += net;
    result.events.push({ date: period.deposit, amountCents: net, kind: 'income', label: `Projected paycheck ${payrollFormatDay(period.deposit)}`, periodId: period.id });
  }
  for (const override of Object.values(p.periods)) {
    if (!override.received || override.received.date > asOf || override.receivedTxId) continue;
    if (override.received.date >= monthStart && override.received.date <= asOf) {
      const postedMatch = m.tx.find((x) => x.value > 0 && x.date === override.received.date && x.value === override.received.amountCents);
      if (postedMatch) result.warnings.push(`Possible match for the received paycheck on ${payrollFormatDay(override.received.date)} needs confirmation.`);
      else result.cashSoFarCents += override.received.amountCents;
    }
  }
  for (const inflow of f.inflows || []) {
    if (!inflow.confirmed || inflow.date < monthStart || inflow.date > monthEnd) continue;
    if (inflow.date <= asOf) result.cashSoFarCents += inflow.amountCents;
    else {
      result.futureFundsCents += inflow.amountCents;
      result.events.push({ date: inflow.date, amountCents: inflow.amountCents, kind: 'income', label: inflow.name || 'Confirmed other income' });
    }
  }
  const futureTransactions = m.tx.filter((x) => x.date > asOf && x.date <= monthEnd);
  for (const t of futureTransactions) {
    result.warnings.push(`Future-dated transaction needs review: ${t.name} (${payrollFormatDay(t.date)}).`);
    if (t.value < 0) result.events.push({ date: t.date, amountCents: t.value, kind: 'bill', label: `Scheduled transaction: ${t.name}` });
    else if (t.cat === 'transfer' && t.value < 0) result.events.push({ date: t.date, amountCents: t.value, kind: 'bill', label: `Scheduled transfer: ${t.name}` });
  }
  const obligations = (f.obligations || []).map((o) => {
    const paid = payrollObligationPaid(o, m, asOf);
    const unpaid = Math.max(0, o.amountCents - paid);
    return { ...o, paid, unpaid, linked: !!o.txId && m.tx.some((t) => t.id === o.txId) };
  });
  for (const o of obligations) {
    if (!o.txId || !o.unpaid) continue;
    if (!m.tx.some((t) => t.id === o.txId)) result.warnings.push(`Broken payment link for ${o.name || 'a bill'}.`);
  }
  let reserve = 0;
  const categoryIds = new Set(m.cats.map((c) => c.id));
  for (const o of obligations.filter((x) => !categoryIds.has(x.categoryId))) {
    if (!o.unpaid) continue;
    result.warnings.push(`Broken category link for ${o.name || 'a dated payment'}.`);
    reserveOrphanCommitment(o);
  }
  const required = f.mode === 'required' ? new Set(f.requiredCatIds || []) : null;
  if (required && [...required].some((id) => !categoryIds.has(id))) result.warnings.push('A required category was removed from this month and needs review.');
  function reserveOrphanCommitment(o) {
    reserve += o.unpaid;
    if (o.dueDate < monthStart || o.dueDate > monthEnd) return;
    const linkedFuture = o.txId ? m.tx.find((x) => x.id === o.txId && x.date > asOf && x.value < 0) : null;
    const scheduledAmount = linkedFuture ? Math.min(o.unpaid, Math.abs(linkedFuture.value)) : 0;
    if (o.unpaid > scheduledAmount) result.events.push({ date: o.dueDate < asOf ? asOf : o.dueDate, amountCents: -(o.unpaid - scheduledAmount), kind: 'bill', label: `${o.name || 'Uncategorized payment'} · category needs review` });
  }
  for (const c of m.cats) {
    const included = !required || required.has(c.id);
    const catPosted = sum(posted.filter((x) => x.cat === c.id), (x) => -x.value);
    const related = obligations.filter((o) => o.categoryId === c.id);
    const unpaid = sum(related, (o) => o.unpaid);
    const limit = included ? c.amount : 0;
    const remaining = Math.max(0, limit - catPosted, unpaid);
    reserve += remaining;
    const linkedUnpaid = sum(related.filter((o) => o.dueDate >= monthStart && o.dueDate <= monthEnd), (o) => o.unpaid);
    const futureSpend = sum(futureTransactions.filter((x) => x.cat === c.id && x.value < 0 && !related.some((o) => o.txId === x.id)), (x) => Math.abs(x.value));
    const undated = Math.max(0, remaining - linkedUnpaid - futureSpend);
    for (const o of related) {
      if (!o.unpaid || o.dueDate < monthStart || o.dueDate > monthEnd) continue;
      const linkedFuture = o.txId ? m.tx.find((x) => x.id === o.txId && x.date > asOf && x.value < 0) : null;
      const scheduledAmount = linkedFuture ? Math.min(o.unpaid, Math.abs(linkedFuture.value)) : 0;
      const remainingBill = o.unpaid - scheduledAmount;
      if (remainingBill) result.events.push({ date: o.dueDate < asOf ? asOf : o.dueDate, amountCents: -remainingBill, kind: 'bill', label: `${o.name || getCat(m, c.id).name} payment`, categoryId: c.id });
    }
    if (undated) result.events.push({ date: monthEnd < asOf ? asOf : monthEnd, amountCents: -undated, kind: 'bill', label: `${getCat(m, c.id).name} allowance (date unknown)`, categoryId: c.id, unknownDate: true });
  }
  result.remainingCents = reserve;
  result.monthGapCents = result.incomplete ? null : Math.max(0, reserve + (f.cushionCents || 0) - result.cashSoFarCents - result.futureFundsCents);
  if (result.cashSoFarCents < (f.cushionCents || 0)) {
    result.firstUncovered = { date: asOf, label: 'Current cash', amountCents: (f.cushionCents || 0) - result.cashSoFarCents };
    result.largestDeficitCents = result.firstUncovered.amountCents;
  }
  result.events.sort((a, b) => a.date.localeCompare(b.date) || ((a.kind === 'bill' ? 0 : 1) - (b.kind === 'bill' ? 0 : 1)));
  let balance = result.cashSoFarCents;
  for (const event of result.events) {
    balance += event.amountCents;
    event.runningCents = balance;
    if (balance < (f.cushionCents || 0)) {
      const deficit = (f.cushionCents || 0) - balance;
      result.largestDeficitCents = Math.max(result.largestDeficitCents, deficit);
      if (!result.firstUncovered) result.firstUncovered = { date: event.date, label: event.label, amountCents: deficit };
    }
  }
  return result;
}

function payrollAvailableDays(period) {
  const s = payrollState().settings;
  if (!s || period.locked || period.cutoff < today) return [];
  const out = [];
  const earningStart = period.earningStart || period.start;
  for (let date = today > earningStart ? today : earningStart; date <= period.cutoff; date = payrollDateAdd(date, 1)) {
    if (date < today) continue;
    const schedule = payrollDateSchedule(date), totals = payrollEntryTotals(date);
    const spentCapacity = Math.max(totals.extraWorked, Math.max(0, totals.work - schedule.minutes)) + totals.plan;
    const capacity = Math.max(0, Math.floor((schedule.available ? schedule.extraMinutes - spentCapacity : 0) / s.incrementMinutes) * s.incrementMinutes);
    if (capacity) out.push({ date, capacity });
  }
  return out;
}
function payrollDistribute(days, minutes) {
  const result = {};
  let remaining = minutes;
  for (const day of days) {
    const take = Math.min(day.capacity, remaining);
    if (take > 0) result[day.date] = take;
    remaining -= take;
    if (!remaining) break;
  }
  return result;
}
function payrollPlanForCheck(check, monthKey = key) {
  check = check ? payrollCheckCalc(check) : null;
  const base = payrollBudgetForecast(monthKey);
  if (!base.configured || !base.funded) return { status: 'setup', base };
  if (base.monthGapCents <= 0 && !base.firstUncovered) return { status: 'covered', base, minutes: 0, netGainCents: 0, additions: {} };
  if (!check || check.locked) return { status: 'locked', base, check };
  const days = payrollAvailableDays(check);
  if (!days.length) return { status: 'unreachable', base, check, additions: {}, maxNetGainCents: 0 };
  const increment = payrollState().settings.incrementMinutes;
  const cap = sum(days, (d) => d.capacity);
  let best = null;
  const beforeCalc = payrollCheckCalc(check);
  const beforeNet = beforeCalc.netCents;
  for (let minutes = increment; minutes <= cap; minutes += increment) {
    const additions = payrollDistribute(days, minutes);
    const revised = payrollCheckCalc(check, additions);
    const netGainCents = payrollScenarioNet(beforeCalc, revised);
    const scenarioNet = beforeNet + netGainCents;
    const forecast = payrollBudgetForecast(monthKey, { [check.id]: scenarioNet });
    best = { status: 'unreachable', base, check, additions, minutes, netGainCents, revised: { ...revised, netCents: scenarioNet }, forecast, maxNetGainCents: netGainCents };
    if (forecast.monthGapCents === 0 && !forecast.firstUncovered) {
      return { ...best, status: 'covered' };
    }
  }
  return best || { status: 'unreachable', base, check, additions: {}, minutes: 0, netGainCents: 0, maxNetGainCents: 0 };
}
function payrollPlanForMonth(monthKey, primaryCheck) {
  const base = payrollBudgetForecast(monthKey);
  if (!base.configured || !base.funded) return { status: 'setup', base, check: primaryCheck };
  if (base.incomplete) return { status: 'incomplete', base, check: primaryCheck };
  if (base.monthGapCents <= 0 && !base.firstUncovered) return { status: 'covered', base, check: primaryCheck, minutes: 0, netGainCents: 0, primaryNetGainCents: 0, totalNetGainCents: 0, additions: {} };
  const last = payrollMonthEnd(monthKey);
  const periods = payrollPeriodsForMonth(monthKey)
    .filter((x) => x.deposit >= today && x.deposit <= last)
    .map((x) => payrollCheckCalc(x))
    .filter((x) => !x.locked);
  const candidates = [];
  const seen = new Set();
  for (const period of periods) {
    for (const day of payrollAvailableDays(period)) {
      if (seen.has(day.date)) continue;
      seen.add(day.date);
      candidates.push({ ...day, periodId: period.id });
    }
  }
  candidates.sort((a, b) => a.date.localeCompare(b.date));
  if (!candidates.length) return { status: 'unreachable', base, check: primaryCheck, additions: {}, minutes: 0, netGainCents: 0, primaryNetGainCents: 0, totalNetGainCents: 0, maxNetGainCents: 0 };
  const p = payrollState(), increment = p.settings.incrementMinutes;
  const cap = sum(candidates, (x) => x.capacity);
  const baseCalcs = new Map(periods.map((x) => [x.id, payrollCheckCalc(x)]));
  const primaryId = primaryCheck?.id;
  let best = null;
  for (let minutes = increment; minutes <= cap; minutes += increment) {
    let left = minutes;
    const addsByPeriod = new Map();
    const additions = {};
    for (const day of candidates) {
      const take = Math.min(day.capacity, left);
      if (take > 0) {
        additions[day.date] = take;
        if (!addsByPeriod.has(day.periodId)) addsByPeriod.set(day.periodId, {});
        addsByPeriod.get(day.periodId)[day.date] = take;
      }
      left -= take;
      if (!left) break;
    }
    const overrides = {}, checkResults = {};
    let totalNetGainCents = 0;
    for (const [periodId, adds] of addsByPeriod) {
      const before = baseCalcs.get(periodId);
      const revised = payrollCheckCalc(before, adds);
      const gain = payrollScenarioNet(before, revised);
      const net = before.netCents + gain;
      overrides[periodId] = net;
      checkResults[periodId] = { ...revised, netCents: net, netGainCents: gain };
      totalNetGainCents += gain;
    }
    const forecast = payrollBudgetForecast(monthKey, overrides);
    const primaryBase = primaryId ? baseCalcs.get(primaryId) || payrollCheckCalc(primaryCheck) : null;
    const primaryResult = primaryId ? checkResults[primaryId] || primaryBase : null;
    const primaryNetGainCents = primaryResult?.netGainCents || 0;
    best = { status: 'unreachable', base, check: primaryCheck, additions, minutes, netGainCents: primaryNetGainCents, primaryNetGainCents, totalNetGainCents, revised: primaryResult, checkResults, forecast, maxNetGainCents: totalNetGainCents };
    if (forecast.monthGapCents === 0 && !forecast.firstUncovered) return { ...best, status: 'covered' };
  }
  return best || { status: 'unreachable', base, check: primaryCheck, additions: {}, minutes: 0, netGainCents: 0, primaryNetGainCents: 0, totalNetGainCents: 0, maxNetGainCents: 0 };
}
function payrollScenarioNet(base, scenario) {
  const marginal = base.rule?.additionalRetentionBps;
  if (marginal == null || base.manualNet) return scenario.netCents;
  return base.netCents + Math.round((scenario.grossCents - base.grossCents) * marginal / 10000);
}

function payrollSummaryCard() {
  const p = payrollState();
  if (!p.settings) return `<section class="card pad payrollSummary"><div><h2>Paycheck planner</h2><p>Set up your pay calendar and shift capacity to see what work could cover upcoming bills.</p></div>${btn('tab:Paycheck', 'Set up Paycheck ' + icon('arrow-right', 16), 'link')}</section>`;
  const f = payrollBudgetForecast(key);
  if (!f.funded) return `<section class="card pad payrollSummary"><div><h2>Paycheck planner</h2><p>Enter opening cash and any dated payments for ${monthTitle(key)}.</p></div>${btn('tab:Paycheck', 'Finish paycheck setup ' + icon('arrow-right', 16), 'link')}</section>`;
  if (f.incomplete || !payrollHasSchedule()) return `<section class="card pad payrollSummary"><div><h2>Paycheck planner</h2><p>Set your shift schedule and add missing worked hours or a workweek total before Grove estimates extra hours for ${monthTitle(key)}.</p></div>${btn('tab:Paycheck', 'Complete paycheck setup ' + icon('arrow-right', 16), 'link')}</section>`;
  const period = payrollPeriodsForMonth(key).find((x) => x.cutoff >= today && x.deposit >= today) || payrollPeriodsForMonth(key).find((x) => x.deposit >= today);
  if (period && payrollCheckMissingWork(period).length) return `<section class="card pad payrollSummary"><div><h2>Paycheck planner</h2><p>Add missing worked hours or a workweek total before Grove recommends extra time.</p></div>${btn('tab:Paycheck', 'Complete timecard ' + icon('arrow-right', 16), 'link')}</section>`;
  const plan = period && (f.monthGapCents > 0 || f.firstUncovered) ? payrollPlanForMonth(key, period) : null;
  const short = Math.max(f.monthGapCents || 0, f.firstUncovered?.amountCents || 0);
  const hours = plan?.minutes ? payrollHours(plan.minutes) : null;
  const hoursLabel = !hours ? '' : plan.status === 'covered' ? ` · ${hours} extra hours` : ` · best available ${hours}; still short`;
  const deadline = f.firstUncovered?.date || payrollMonthEnd(key);
  const lead = short > 0
    ? `${usd(short)} short${f.firstUncovered ? ` by ${payrollFormatDay(deadline)}` : ` in ${monthTitle(key)}`}${hoursLabel}`
    : 'Covered with projected funds';
  return `<section class="card pad payrollSummary"><div><h2>Paycheck planner</h2><p>${esc(lead)}${hours ? ` by ${payrollFormatDay(deadline)}` : ''}</p></div>${btn('tab:Paycheck', 'View plan ' + icon('arrow-right', 16), 'link')}</section>`;
}
