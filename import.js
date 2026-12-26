'use strict';
// Read common bank CSVs locally, preserving quoted delimiters, newlines and repeated rows.
function readCSV(body) {
  const text = body.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const first = text.split('\n')[0];
  const delim = ['\t', ';', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  let quoted = false,
    field = '',
    line = [],
    rows = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (ch === delim || ch === '\n')) {
      line.push(field.trim());
      field = '';
      if (ch === '\n') {
        rows.push(line);
        line = [];
      }
    } else field += ch;
  }
  if (quoted) throw Error('The CSV has an unfinished quoted field. Try a fresh export.');
  rows.push([...line, field.trim()]);
  return rows;
}
function dayKey(raw) {
  let d = String(raw ?? '').trim();
  if (/^\d{5}(\.\d+)?$/.test(d)) d = new Date((Math.floor(+d) - 25569) * 86400000).toISOString();
  let m = d.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})(?:[ T]|$)/);
  if (m) d = `${m[3].length === 2 ? '20' : ''}${m[3]}-${m[1]}-${m[2]}`;
  const iso = d.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T]|$)/);
  if (!iso) return '';
  const v = [iso[1], iso[2].padStart(2, '0'), iso[3].padStart(2, '0')].join('-');
  return Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v ? v : '';
}
function cents(v) {
  let text = String(v ?? '')
    .trim()
    .replace(/[$,\s]/g, '')
    .replace(/^\((.+)\)$/, '-$1');
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(text) || Math.abs(+text) > 1e9) return null;
  return Math.sign(+text) * Math.round((Math.abs(+text) + Number.EPSILON) * 100);
}
function readXLSX(bytes) {
  let size = 0;
  const files = fflate.unzipSync(bytes, {
    filter(f) {
      if (
        !/^xl\/(?:sharedStrings|workbook|_rels\/workbook\.xml\.rels|worksheets\/sheet\d+)(?:\.xml)?$/.test(
          f.name,
        )
      )
        return false;
      size += f.originalSize;
      if (size > 24e6) throw Error('This workbook is too large. Save the transactions as a CSV.');
      return true;
    },
  });
  const xml = (name) => {
    if (!files[name]) throw Error('This workbook layout is unsupported. Export as CSV.');
    let body = new TextDecoder().decode(files[name]);
    if (/<!DOCTYPE|<!ENTITY/i.test(body)) throw Error('Unsupported XML in this workbook.');
    let doc = new DOMParser().parseFromString(body, 'application/xml');
    if (doc.querySelector('parsererror')) throw Error('Invalid Excel XML.');
    return doc;
  };
  const elements = (root, n) => Array.from(root.getElementsByTagNameNS('*', n));
  const strings = files['xl/sharedStrings.xml']
    ? elements(xml('xl/sharedStrings.xml'), 'si').map((n) => n.textContent)
    : [];
  const rels = Object.fromEntries(
    elements(xml('xl/_rels/workbook.xml.rels'), 'Relationship').map((n) => [
      n.getAttribute('Id'),
      n.getAttribute('Target'),
    ]),
  );
  const result = [];
  for (const n of elements(xml('xl/workbook.xml'), 'sheet')) {
    let target =
      rels[n.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')];
    if (!target) continue;
    target = target.startsWith('/') ? target.slice(1) : 'xl/' + target;
    if (!files[target]) continue;
    const data = [];
    for (const row of elements(xml(target), 'row')) {
      const cells = [];
      for (const cell of elements(row, 'c')) {
        const col = (cell.getAttribute('r') || '').match(/^[A-Z]+/)?.[0];
        const index = col
          ? [...col].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1
          : cells.length;
        if (index > 300) continue;
        let v = elements(cell, 'v')[0]?.textContent ?? '';
        if (cell.getAttribute('t') === 's') v = strings[+v];
        if (cell.getAttribute('t') === 'inlineStr') v = elements(cell, 'is')[0]?.textContent;
        cells[index] = String(v ?? '').trim();
      }
      data[(+row.getAttribute('r') || data.length + 1) - 1] = cells;
    }
    result.push({ name: n.getAttribute('name'), data });
  }
  return result;
}
const mapping = [
  [/mortgage|mr\.?cooper|rent payment|property management/i, 'housing'],
  [
    /bridgecrest|vehicle payment|auto upkeep|gas station|costco gas|fuel|chevron|maverik|fab freddy|o'reilly|safelite|uber(?! eats)|lyft|parking|shell oil|exxon|7-eleven/i,
    'transport',
  ],
  [
    /utilities|city +debits|questargas|enbridge|electric|comcast|xfinity|internet|power co|water bill/i,
    'utilities',
  ],
  [
    /grocer|walmart|wal-mart|costco whse|wm super|smith'?s|harmons|trader joe|sprouts|target|whole foods|aldi /i,
    'food',
  ],
  [
    /health|hospital|clinic|intermountain|pharmacy|walgreens|pediatr|my.?chart|dental|chiropr|anesthe|eye center|medical|cvs/i,
    'health',
  ],
  [/giving|tithe|donation|charity/i, 'giving'],
  [/insurance|american family|geico|allstate/i, 'insurance'],
  [/credit card|chase card|chase credit|lender|loan|mountainacu|affirm|card payment|debt/i, 'debt'],
  [
    /membership|netflix|spotify|prime video|amazon prime|hulu|vasafit|gym |audible|cinema|theatre|theater|steamgames/i,
    'leisure',
  ],
  [
    /amazon|amzn|home depot|hobby|shopping|ikea|lowe's|etsy|dollar tree|old navy|marketplace|nordstrom/i,
    'shopping',
  ],
  [
    /coffee|dining|cafe|restaurant|starbucks|grill|pizza|tst\*|doordash|uber eats|burger|mcdonald|chick-fil|panera|freddy's|taco|dutch bros|chipotle|jersey mike|culvers/i,
    'dining',
  ],
  [/pet(s| |mart)|veterin|animal hospital/i, 'pets'],
  [/saving|emergency fund/i, 'saving'],
];
function classify(desc, type, value, source = '') {
  if (
    /^transfer(s| in| out|s in|s out)?$/i.test(source) ||
    /ACCT_XFER|online transfer|bank xfer|brokerage deposit|account deposi|dda verify|venmo +(addfunds|cashout)|real time transfer recd/i.test(
      type + ' ' + desc,
    )
  )
    return 'transfer';
  if (
    value > 0 &&
    (/payroll|tax refunds?|payments received|other deposits|income/i.test(source) ||
      /ACH_CREDIT|DEPOSIT|quickpay|payroll|direct dep|zelle payment from|venmo/i.test(type + ' ' + desc))
  )
    return 'income';
  let id = mapping.find(([re]) => re.test(source))?.[1] || mapping.find(([re]) => re.test(desc))?.[1];
  if (value > 0 && !id && !/refund|return|DEBIT_CARD|reversal/i.test(type + ' ' + desc)) return 'income';
  return id || 'other';
}
function parseTransactions(sheet) {
  const normalize = (s) =>
    String(s || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
  const find = (arr, list) => list.map((key) => arr.indexOf(key)).find((i) => i >= 0) ?? -1;
  const lines = sheet.data;
  for (let i = 0; i < Math.min(40, lines.length); i++) {
    const cols = (lines[i] || []).map(normalize);
    const date = find(cols, ['posting date', 'post date', 'posted date', 'transaction date', 'date']);
    const desc = find(cols, ['description', 'merchant', 'payee', 'name', 'memo', 'details']);
    const amount = find(cols, ['amount', 'transaction amount']),
      debit = find(cols, ['withdrawal', 'debit', 'debits']),
      credit = find(cols, ['deposit', 'credit', 'credits']);
    if (date < 0 || desc < 0 || (amount < 0 && (debit < 0 || credit < 0))) continue;
    let invalid = 0,
      records = [];
    for (let row of lines.slice(i + 1)) {
      if (!row?.some(Boolean)) continue;
      let key = dayKey(row[date]),
        label = String(row[desc] || '')
          .trim()
          .slice(0, 400);
      let val = cents(row[amount]);
      if (amount < 0) {
        let a = cents(row[credit]),
          b = cents(row[debit]);
        if ((row[credit] && a == null) || (row[debit] && b == null) || (a && b)) val = null;
        else val = Math.abs(a || 0) - Math.abs(b || 0);
      }
      if (!key || !label || !val) {
        invalid++;
        continue;
      }
      const type = row[cols.indexOf('type')] || '';
      const source = row[cols.indexOf('category')] || '';
      records.push({ date: key, name: label, value: val, cat: classify(label, type, val, source), source });
    }
    return { name: sheet.name, records, invalid };
  }
}
// A separate optional plan reader for the 2027 workbook. No source values are embedded.
function readPlan(sheet) {
  let a = sheet.data;
  if (sheet.name !== 'Budget' || a[14]?.[3] !== '2027 limit' || a[14]?.[1] !== 'Category') return;
  const amounts = a.slice(15, 35).map((row) => ({ name: row[1], amount: cents(row[3]) }));
  const income = cents(a[7]?.[2]),
    savings = cents(a[9]?.[2]);
  if (
    income === null ||
    savings === null ||
    amounts.length !== 20 ||
    amounts.some((x) => !x.name || x.amount === null || x.amount < 0)
  )
    return;
  return { income, savings, amounts };
}
async function readBank(file) {
  if (file.size > 10e6) throw Error('Select a file under 10 MB.');
  const sheets = /\.xlsx$/i.test(file.name)
    ? readXLSX(new Uint8Array(await file.arrayBuffer()))
    : [{ name: 'CSV', data: readCSV(await file.text()) }];
  const banks = sheets.map(parseTransactions).filter((x) => x?.records.length);
  const plan = sheets.map(readPlan).find(Boolean);
  if (!banks.length && !plan)
    throw Error(
      'No transactions found. Use a CSV or XLSX with Date, Description and signed Amount columns. US and ISO dates are supported.',
    );
  return { banks, plan };
}
