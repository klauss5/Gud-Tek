const sample = {id:1,sender:'A',recipient:'B',amount:0,memo:'',balance:4,extra:'private'};
const cases = [
  ['public','observer','id sender recipient amount'],
  ['minimal','observer','id'],
  ['public','recipient','id sender recipient amount memo'],
  ['minimal','recipient','id recipient amount memo'],
  ['public','sender','id sender recipient amount memo balance'],
  ['minimal','sender','id sender recipient amount memo balance']
];
for (const [mode,role,expected] of cases) {
  const result = Receipt.project(Object.freeze(sample), mode, role);
  if (Object.keys(result).join(' ') !== expected ||
      Object.keys(result).some(key => result[key] !== sample[key])) {
    throw Error(mode + ' / ' + role);
  }
}
for (const [mode,role] of [['public','constructor'],['unknown','sender']]) {
  let rejected = false;
  try { Receipt.project(sample, mode, role); }
  catch (error) { rejected = error instanceof RangeError; }
  if (!rejected) throw Error('Unexpected access');
}

const differences = [
  ['observer', ['sender', 'recipient', 'amount']],
  ['recipient', ['sender']],
  ['sender', []]
];
for (const [role, fields] of differences) {
  const {omitted} = Receipt.compare(sample, role);
  if (omitted.join() !== fields.join()) throw Error('Wrong difference for ' + role);
}

const partial = Object.create({sender: 'inherited'});
partial.id = 42;
if (Object.keys(Receipt.project(partial, 'public', 'observer')).join() !== 'id') {
  throw Error('Missing or inherited fields must stay out of the receipt');
}

const copy = ReceiptPolicies.fields('minimal', 'observer');
copy.push('balance');
if ('balance' in Receipt.project(sample, 'minimal', 'observer')) {
  throw Error('A caller modified the shared rules');
}

const pair = Receipt.compare(sample, 'sender');
pair.public.amount = 123;
if (pair.minimal.amount !== 0 || sample.amount !== 0) {
  throw Error('Views must be independent');
}
console.log('14 checks passed');

(() => {
  let checks = 0;
  function verify(value, message) {
    if (!value) throw new Error(message);
    checks++;
  }
  const presets = Object.keys(ReceiptPolicies.catalog);
  for (const name of presets) {
    const profile = ReceiptPolicies.preset(name);
    const normalized = Selection.normalize(profile);
    const matrix = ReceiptPolicies.matrix(normalized);
    verify(matrix.length === 6, 'Expected one row per field');
    for (const viewer of ReceiptPolicies.roles) {
      const expected = normalized[viewer];
      const actual = Receipt.visibleFields(normalized, viewer);
      verify(actual.join() === expected.join(), 'Matrix and fields disagree');
      verify(actual.includes('id'), 'Missing ID');
      const permitted = ReceiptPolicies.fields('public', viewer);
      for (const row of matrix) {
        const excluded = row[viewer] === 'unavailable';
        verify(excluded === !permitted.includes(row.field), 'Role boundary mismatch');
      }
    }

    for (const target of presets) {
      const next = ReceiptPolicies.preset(target);
      const forward = Receipt.summarize(profile, next);
      const reverse = Receipt.summarize(next, profile);
      verify(forward.added === reverse.removed, 'Reverse count');
      verify(reverse.added === forward.removed, 'Forward count');
      verify(forward.changes.length === forward.added + forward.removed, 'Total');
      verify((forward.changes.length === 0) === (name === target), 'Identity');
      const report = Review.report(Examples, profile, next);
      for (const item of report.impact) {
        const count = next[item.viewer].length * Examples.length;
        verify(item.after === count, 'Visible count');
        verify(item.newMatches.every(n => !item.clearedMatches.includes(n)), 'Conflict');
      }
    }
  }

  const defaults = ReceiptPolicies.preset('minimal');
  const idsOnly = ReceiptPolicies.preset('identifiers');
  const all = ReceiptPolicies.preset('public');
  const store = Selection.create();
  const prior = Selection.capture(store);
  const invalid = {...all, recipient: ['id', 'balance']};
  let rejected = false;
  try {
    Selection.apply(store, invalid);
  } catch (error) {
    rejected = error instanceof RangeError;
  }
  verify(rejected, 'Invalid profile accepted');
  verify(Receipt.difference(prior, Selection.capture(store)).length === 0, 'Partial write');
  Selection.apply(store, all);
  verify(store.current('observer').includes('sender'), 'Observer not updated');
  verify(store.current('recipient').includes('sender'), 'Recipient not updated');

  const history = Selection.timeline(defaults, 2);
  verify(!history.canUndo(), 'Undo at start');
  verify(!history.canRedo(), 'Redo at start');
  verify(!history.push(defaults), 'Duplicate snapshot');
  history.push(all);
  history.push(idsOnly);
  verify(history.undo().observer.length === 4, 'Undo');
  verify(history.redo().observer.length === 1, 'Redo');
  history.undo();
  history.push(defaults);
  verify(!history.canRedo(), 'Abandoned branch still reachable');
  history.push(idsOnly);
  history.undo();
  const oldest = history.undo();
  verify(!history.canUndo(), 'History exceeds limit');
  verify(oldest.observer.length === 4, 'Wrong oldest entry');
  verify(Object.isFrozen(oldest.observer), 'Mutable historical profile');

  const cases = ExampleBatches.names;
  const matches = Review.assess(cases, defaults);
  const recipient = matches.find(item => item.viewer === 'recipient');
  verify(recipient.matchedRows.includes(1), 'Case folding');
  verify(recipient.matchedRows.includes(2), 'Unicode normalization');
  // Literal matching also catches Ana in Banana. A match needs human review.
  verify(recipient.matchedRows.includes(3), 'Substring behavior changed');
  const hide = Review.compareBatch(cases, defaults, idsOnly);
  verify(hide[2].clearedMatches.length === 3, 'Hidden memo still counted');
  const show = Review.compareBatch(cases, idsOnly, defaults);
  verify(show[2].newMatches.length === 3, 'New memo not counted');
  const equal = Review.compareBatch(cases, defaults, defaults);
  verify(equal.every(item => !item.newMatches.length), 'Spurious new match');
  verify(equal[2].remainingMatches.length === 3, 'Unchanged matches missing');
  console.log(checks + ' matrix and history checks passed');
})();
