const labels = {
  id: 'Receipt ID', sender: 'From', recipient: 'To', amount: 'Amount',
  memo: 'Memo', balance: 'Sender balance'
};
const byId = id => document.getElementById(id);
const buttons = document.querySelectorAll('button[data-role]');
const choices = Selection.create();
let role = 'observer';
let record = Examples[0];

function drawReceipt(list, view) {
  list.replaceChildren();
  for (const [key, label] of Object.entries(labels)) {
    const term = document.createElement('dt');
    const value = document.createElement('dd');
    term.textContent = label;
    if (!(key in view)) {
      value.textContent = 'Hidden';
      value.className = 'hidden';
    } else {
      value.textContent = view[key] === '' ? '(empty)' : view[key];
    }
    list.append(term, value);
  }
}

function refresh() {
  const keys = choices.current(role);
  const review = Review.inspect(record, role, keys);
  drawReceipt(byId('public'), review.baseline);
  drawReceipt(byId('minimal'), review.selected);
  byId('summary').textContent = review.omitted.length
    ? 'Excluded from JSON — ' + review.omitted.map(key => labels[key]).join(', ')
    : 'All fields available to this viewer are selected.';
  const warning = byId('warning');
  warning.hidden = review.mentions.length === 0;
  warning.textContent = review.mentions.length
    ? 'The memo includes a hidden name. Deselect Memo to remove it from the JSON.'
    : '';
  byId('preview').textContent = ReceiptExport.serialize(record, role, keys);
  byId('original').textContent = JSON.stringify(record, null, 2);
}

function drawControls() {
  for (const button of buttons) {
    button.setAttribute('aria-pressed', String(role === button.dataset.role));
  }
  const container = byId('choices');
  container.replaceChildren();
  const selected = choices.current(role);
  for (const key of ReceiptPolicies.fields('public', role)) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = selected.includes(key);
    input.disabled = key === 'id';
    input.addEventListener('change', () => {
      const fields = choices.current(role).filter(item => item !== key);
      if (input.checked) fields.push(key);
      choices.update(role, fields);
      refresh();
      runBatch();
    });
    label.append(input, ' ' + labels[key]);
    container.append(label);
  }
  refresh();
}

for (const button of buttons) {
  button.addEventListener('click', () => {
    role = button.dataset.role;
    drawControls();
  });
}
byId('sample').addEventListener('change', event => {
  record = Examples[Number(event.target.value)];
  refresh();
});
byId('reset').addEventListener('click', () => {
  choices.reset(role);
  runBatch();
  drawControls();
});
byId('download').addEventListener('click', () => {
  ReceiptExport.download(record, role, choices.current(role));
});
drawControls();

const batch = {
  source: Examples,
  roles: ['observer', 'sender', 'recipient'],
  results: [],
  visible: [],
  page: 0,
  size: 9
};

// Keep the single-record viewer independent of user-supplied batch data.
function parseBatch(text) {
  if (text.length > 200000) {
    throw new RangeError('Use at most 200,000 characters.');
  }
  let rows;
  try {
    rows = JSON.parse(text);
  } catch {
    throw new SyntaxError('Check the JSON syntax and try again.');
  }
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 100) {
    throw new RangeError('Provide an array of 1–100 records.');
  }
  return rows.map(validateRow);
}

function validateRow(row, index) {
  const prefix = 'Row ' + (index + 1) + ' — ';
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    throw new TypeError(prefix + 'expected an object.');
  }
  const fields = Object.keys(labels);
  if (Object.keys(row).some(key => !fields.includes(key))) {
    throw new TypeError(prefix + 'unexpected field. Follow the sample format.');
  }
  const normalized = {};
  for (const key of fields) {
    const value = row[key];
    const numeric = ['id', 'amount', 'balance'].includes(key);
    if (numeric && Number.isFinite(value)) {
      normalized[key] = value;
      continue;
    }
    if (typeof value !== 'string' || value.length > 500) {
      throw new TypeError(prefix + labels[key] + ' needs a value up to 500 characters.');
    }
    if (key !== 'memo' && !value.trim()) {
      throw new TypeError(prefix + labels[key] + ' cannot be empty.');
    }
    normalized[key] = value;
  }
  return Object.freeze(normalized);
}

// The report contains positions and field names, never receipt values.
function auditRow(item, index, viewer) {
  const fields = choices.current(viewer);
  const review = Review.inspect(item, viewer, fields);
  return {
    row: index + 1,
    viewer,
    included: Object.keys(review.selected),
    omitted: review.omitted,
    matches: review.mentions
  };
}

function runBatch() {
  const results = [];
  batch.source.forEach((item, index) => {
    for (const viewer of batch.roles) {
      results.push(auditRow(item, index, viewer));
    }
  });
  batch.results = results;
  updateStudio();
  filterReport();
}

function filterReport() {
  const viewer = byId('filter').value || 'all';
  const flagged = byId('warnings').checked;
  batch.visible = batch.results.filter(entry => {
    if (viewer !== 'all' && entry.viewer !== viewer) return false;
    return !flagged || entry.matches.length > 0;
  });
  batch.page = 0;
  drawPage();
}

function memoStatus(entry) {
  if (!entry.included.includes('memo')) return 'Memo excluded';
  if (!entry.matches.length) return 'No literal match';
  return 'Check ' + entry.matches.join(' and ') + ' name';
}

function drawRow(entry) {
  const tr = document.createElement('tr');
  const columns = [
    entry.row,
    entry.viewer,
    entry.included.map(key => labels[key]).join(', '),
    memoStatus(entry)
  ];
  for (const column of columns) {
    const td = document.createElement('td');
    td.textContent = column;
    tr.append(td);
  }
  if (entry.matches.length) tr.className = 'flag';
  return tr;
}

function drawPage() {
  const count = batch.visible.length;
  const pages = Math.ceil(count / batch.size);
  const start = batch.page * batch.size;
  const items = batch.visible.slice(start, start + batch.size);
  const warnings = batch.visible.filter(item => item.matches.length).length;
  const table = byId('results');
  table.replaceChildren();
  for (const item of items) table.append(drawRow(item));
  byId('totals').textContent = count
    ? count + ' views · ' + warnings + ' flagged · ' + batch.source.length + ' records in batch'
    : 'No views match these filters.';
  byId('page').textContent = pages ? (batch.page + 1) + ' / ' + pages : '0 / 0';
  byId('back').disabled = batch.page === 0;
  byId('next').disabled = batch.page + 1 >= pages;
  byId('csv').disabled = !count;
  byId('report').disabled = !count;
}

function exportReport() {
  if (!batch.visible.length) return;
  const data = JSON.stringify(batch.visible, null, 2);
  const file = new Blob([data], {type: 'application/json'});
  const url = URL.createObjectURL(file);
  const anchor = document.createElement('a');
  try {
    anchor.href = url;
    anchor.download = 'gud-tek-review.json';
    document.body.append(anchor);
    anchor.click();
  } finally {
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}

function restoreExamples() {
  byId('source').value = JSON.stringify(Examples, null, 2);
  byId('error').textContent = '';
  batch.source = Examples;
  runBatch();
}

byId('apply').addEventListener('click', () => {
  try {
    const source = byId('source').value;
    if (!source.trim()) {
      throw new Error('Paste a sample array or choose an example set.');
    }
    batch.source = parseBatch(source);
  } catch (error) {
    byId('error').textContent = error.message + ' Previous results retained.';
    return;
  }
  byId('error').textContent = '';
  runBatch();
});
byId('back').addEventListener('click', () => {
  if (batch.page > 0) batch.page--;
  drawPage();
});
byId('next').addEventListener('click', () => {
  if ((batch.page + 1) * batch.size < batch.visible.length) batch.page++;
  drawPage();
});
byId('filter').addEventListener('change', filterReport);
byId('warnings').addEventListener('change', filterReport);
byId('report').addEventListener('click', exportReport);
byId('restore').addEventListener('click', restoreExamples);

// State is local to this tab. Snapshots contain field names only.
const studio = {
  baseline: Selection.capture(choices),
  timeline: Selection.timeline(Selection.capture(choices)),
  pending: null,
  generation: 0
};

function installPresets() {
  const selector = byId('preset');
  for (const [value, title] of Object.entries(ReceiptPolicies.catalog)) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = title;
    selector.append(option);
  }
  selector.value = 'minimal';
}

function drawMatrix(profile) {
  const target = byId('matrix');
  target.replaceChildren();
  for (const row of ReceiptPolicies.matrix(profile)) {
    const tr = document.createElement('tr');
    const heading = document.createElement('th');
    heading.scope = 'row';
    heading.textContent = labels[row.field];
    tr.append(heading);
    for (const viewer of ReceiptPolicies.roles) {
      const cell = document.createElement('td');
      cell.className = row[viewer];
      const available = row[viewer] !== 'unavailable';
      if (!available) {
        cell.textContent = '—';
        cell.setAttribute('aria-label', 'Unavailable');
      } else {
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = row[viewer] === 'visible';
        input.disabled = row.field === 'id';
        input.setAttribute('aria-label', viewer + ' / ' + labels[row.field]);
        input.addEventListener('change', () => {
          changeCell(viewer, row.field, input.checked);
        });
        cell.append(input);
      }
      tr.append(cell);
    }
    target.append(tr);
  }
}

function changeCell(viewer, field, enabled) {
  const selected = choices.current(viewer).filter(key => key !== field);
  if (enabled) selected.push(field);
  choices.update(viewer, selected);
  drawControls();
  runBatch();
  const focus = byId('matrix').querySelector(
    'input[aria-label="' + viewer + ' / ' + labels[field] + '"]'
  );
  if (focus) focus.focus();
}

function describeChanges(summary) {
  if (!summary.changes.length) return 'No field changes.';
  const words = [
    summary.added + ' added',
    summary.removed + ' removed',
    summary.viewers.length + ' roles affected'
  ];
  return words.join(' · ');
}

function drawDifferences(container, changes) {
  container.replaceChildren();
  for (const change of changes) {
    const item = document.createElement('li');
    const tag = document.createElement('span');
    tag.className = change.action;
    tag.textContent = change.action;
    item.append(tag, ' ' + change.viewer + ' / ' + labels[change.field]);
    container.append(item);
  }
}

function describeRows(title, rows) {
  if (!rows.length) return null;
  const line = document.createElement('p');
  const sample = rows.slice(0, 5).join(', ');
  const suffix = rows.length > 5 ? ' …' : '';
  line.textContent = title + ' · rows ' + sample + suffix;
  return line;
}

function drawImpact(report) {
  const target = byId('impact');
  target.replaceChildren();
  for (const entry of report.impact) {
    const panel = document.createElement('article');
    const title = document.createElement('h4');
    title.textContent = entry.viewer;
    const total = document.createElement('strong');
    total.textContent = entry.before + ' → ' + entry.after;
    const caption = document.createElement('p');
    caption.textContent = 'Visible values across ' + report.records + ' records';
    const memos = document.createElement('p');
    memos.textContent = 'Nonempty memos shown · ' + entry.memoCount;
    panel.append(title, total, caption, memos);
    const groups = [
      ['New matches', entry.newMatches],
      ['Cleared matches', entry.clearedMatches],
      ['Unchanged matches', entry.remainingMatches]
    ];
    for (const [title, rows] of groups) {
      const line = describeRows(title, rows);
      if (line) panel.append(line);
    }
    target.append(panel);
  }
}

function currentComparison() {
  return Review.report(batch.source, studio.baseline, Selection.capture(choices));
}

function updateStudio() {
  const profile = Selection.capture(choices);
  studio.timeline.push(profile);
  const report = currentComparison();
  drawMatrix(profile);
  drawDifferences(byId('differences'), report.fields.changes);
  drawImpact(report);
  byId('delta').textContent = describeChanges(report.fields);
  byId('undo').disabled = !studio.timeline.canUndo();
  byId('redo').disabled = !studio.timeline.canRedo();
  byId('revert').disabled = !report.fields.changes.length;
  if (studio.pending) showPending();
}

function activateProfile(profile) {
  Selection.apply(choices, profile);
  drawControls();
  runBatch();
}

function clearPending(message) {
  studio.pending = null;
  byId('pending').replaceChildren();
  byId('accept').disabled = true;
  byId('rulesStatus').textContent = message;
}

function showPending() {
  const diff = Receipt.summarize(Selection.capture(choices), studio.pending);
  drawDifferences(byId('pending'), diff.changes);
  byId('rulesStatus').textContent = 'Valid profile. ' + describeChanges(diff);
  byId('accept').disabled = !diff.changes.length;
}

function previewRules() {
  studio.generation++;
  try {
    studio.pending = ReceiptExport.decodeProfile(byId('rulesText').value);
    showPending();
  } catch (error) {
    clearPending(error.message);
  }
}

function insertCurrent() {
  studio.generation++;
  byId('rulesText').value = ReceiptExport.encodeProfile(Selection.capture(choices));
  clearPending('Current rules copied to the editor.');
}

// Ignore stale file reads when a user selects another file or types meanwhile.
async function loadProfile(event) {
  const input = event.target;
  const file = input.files[0];
  if (!file) return;
  const generation = ++studio.generation;
  input.value = '';
  clearPending('Reading rules…');
  try {
    const profile = await ReceiptExport.readProfile(file);
    if (generation !== studio.generation) return;
    byId('rulesText').value = ReceiptExport.encodeProfile(profile);
    studio.pending = profile;
    showPending();
  } catch (error) {
    if (generation === studio.generation) clearPending(error.message);
  }
}

function acceptProfile() {
  if (!studio.pending) return;
  const approved = studio.pending;
  clearPending('Rules applied. Use Undo to restore the previous selection.');
  activateProfile(approved);
}

function installStudio() {
  installPresets();
  insertCurrent();
  byId('usePreset').addEventListener('click', () => {
    const name = byId('preset').value;
    activateProfile(ReceiptPolicies.preset(name));
  });
  byId('undo').addEventListener('click', () => {
    activateProfile(studio.timeline.undo());
  });
  byId('redo').addEventListener('click', () => {
    activateProfile(studio.timeline.redo());
  });
  byId('snapshot').addEventListener('click', () => {
    studio.baseline = Selection.capture(choices);
    updateStudio();
  });
  byId('revert').addEventListener('click', () => {
    activateProfile(studio.baseline);
  });
  byId('rulesText').addEventListener('input', () => {
    studio.generation++;
    clearPending('Preview the edited rules before applying them.');
  });
  byId('loadRules').addEventListener('change', loadProfile);
  byId('useCurrent').addEventListener('click', insertCurrent);
  byId('validate').addEventListener('click', previewRules);
  byId('accept').addEventListener('click', acceptProfile);
  byId('insertExamples').addEventListener('click', () => {
    const items = ExampleBatches[byId('sampleSet').value];
    byId('source').value = JSON.stringify(items, null, 2);
    byId('error').textContent = 'Press Apply to batch to replace the current records.';
  });
}

function installExports() {
  byId('saveRules').addEventListener('click', () => {
    const profile = Selection.capture(choices);
    ReceiptExport.save('gud-tek-rules.json', ReceiptExport.encodeProfile(profile));
  });
  byId('matrixFile').addEventListener('click', () => {
    const profile = Selection.capture(choices);
    ReceiptExport.save('gud-tek-fields.csv', ReceiptExport.csvMatrix(profile));
  });
  byId('impactFile').addEventListener('click', () => {
    const content = JSON.stringify(currentComparison(), null, 2);
    ReceiptExport.save('gud-tek-comparison.json', content);
  });
  byId('csv').addEventListener('click', () => {
    if (batch.visible.length) {
      ReceiptExport.save('gud-tek-review.csv', ReceiptExport.csvReport(batch.visible));
    }
  });
}

installStudio();
installExports();
restoreExamples();
