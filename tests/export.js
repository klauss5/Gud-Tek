(() => {
  let count = 0;
  function check(condition, name) {
    if (!condition) throw Error(name);
    count++;
  }

  function rejects(action, name) {
    let rejected = false;
    try { action(); } catch (error) {
      rejected = error instanceof RangeError || error instanceof TypeError;
    }
    check(rejected, name);
  }

  const exportSample = Object.freeze({
    id: 'TEST',
    sender: 'A',
    recipient: 'B',
    amount: 0,
    memo: '',
    balance: 0,
    extra: 'private'
  });
  const allowed = {
    observer: ['sender', 'recipient', 'amount'],
    sender: ['sender', 'recipient', 'amount', 'memo', 'balance'],
    recipient: ['sender', 'recipient', 'amount', 'memo']
  };
  for (const [role, optional] of Object.entries(allowed)) {
    for (let mask = 0; mask < 2 ** optional.length; mask++) {
      const keys = ['id', ...optional.filter((_, i) => mask & (1 << i))];
      const json = ReceiptExport.serialize(exportSample, role, keys.slice().reverse());
      const parsed = JSON.parse(json);
      const review = Review.inspect(exportSample, role, keys);
      check(Object.keys(parsed).join() === keys.join() &&
            keys.every(key => parsed[key] === exportSample[key]) &&
            JSON.stringify(review.selected) === JSON.stringify(parsed),
            'Mismatch for ' + role + ' mask ' + mask);
    }
  }

  const prefs = Selection.create();
  prefs.update('observer', ['amount', 'id']);
  prefs.current('observer').push('sender');
  check(prefs.current('observer').join() === 'id,amount', 'Mutable state');
  check(!prefs.current('recipient').includes('sender'), 'Role isolation');
  for (const keys of [[], ['id','id'], ['id','memo'], ['id','balance'],
                      ['id','__proto__'], ['id','unknown'], 'id']) {
    rejects(() => prefs.update('observer', keys), 'Invalid selection');
  }
  check(prefs.current('observer').join() === 'id,amount', 'Invalid update mutated state');
  prefs.reset('observer');
  check(prefs.current('observer').join() === 'id', 'Reset');

  for (const id of ['', null, {}, NaN, Infinity, undefined]) {
    rejects(() => ReceiptExport.serialize({id}, 'observer', ['id']), 'Invalid ID');
  }
  const embedded = {id: 1, memo: {balance: 100}};
  rejects(() => ReceiptExport.serialize(embedded, 'sender', ['id','memo']), 'Nested data');
  const view = Review.inspect(Examples[1], 'recipient', prefs.current('recipient'));
  check(view.mentions.join() === 'sender', 'Name in memo');
  check(!Review.inspect(Examples[1], 'recipient', ['id']).mentions.length, 'Memo removed');
  check(!Review.inspect(Examples[2], 'recipient', ['id','memo']).mentions.length, 'Empty memo');
  console.log(count + ' selection and export checks passed');
})();

(() => {
  let count = 0;
  function verify(value, message) {
    if (!value) throw Error(message);
    count++;
  }

  function invalid(action, name) {
    let rejected = false;
    try {
      action();
    } catch (error) {
      rejected = error instanceof TypeError ||
        error instanceof SyntaxError || error instanceof RangeError;
    }
    verify(rejected, name);
  }

  for (const name of Object.keys(ReceiptPolicies.catalog)) {
    const preset = ReceiptPolicies.preset(name);
    const json = ReceiptExport.encodeProfile(preset);
    const result = ReceiptExport.decodeProfile(json);
    verify(Receipt.difference(preset, result).length === 0, 'Round trip');
    verify(ReceiptExport.encodeProfile(result) === json, 'Stable serialization');
    const withByteOrderMark = ReceiptExport.decodeProfile('\uFEFF' + json);
    verify(withByteOrderMark.sender.includes('id'), 'Byte order mark');
    const csv = ReceiptExport.csvMatrix(result);
    const rows = csv.trim().split('\r\n');
    verify(rows.length === 7, 'CSV row count');
    verify(rows.every(row => row.split(',').length === 4), 'CSV column count');
    verify(rows[0] === 'field,observer,sender,recipient', 'CSV header');
    verify(rows[1] === 'id,visible,visible,visible', 'Required ID');
    verify(rows[6].endsWith('unavailable'), 'Recipient balance');
  }

  const base = JSON.parse(ReceiptExport.encodeProfile(ReceiptPolicies.preset('minimal')));
  for (const malformed of [
    null, [], {}, false,
    {...base, format: 'other'},
    {...base, version: 2},
    {...base, version: '1'},
    {...base, extra: true},
    {...base, roles: []},
    {...base, roles: {...base.roles, owner: ['id']}},
    {...base, roles: {...base.roles, observer: ['id', 'id']}},
    {...base, roles: {...base.roles, recipient: ['id', 'balance']}},
    {...base, roles: {...base.roles, sender: ['id', 'constructor']}}
  ]) {
    invalid(() => ReceiptExport.decodeProfile(JSON.stringify(malformed)), 'Malformed profile');
  }
  for (const text of ['{', '', ' '.repeat(17000), '{"__proto__":{}}']) {
    invalid(() => ReceiptExport.decodeProfile(text), 'Invalid JSON accepted');
  }

  const report = {
    row: 1, viewer: 'recipient',
    included: ['id', 'memo'],
    omitted: ['amount', 'recipient', 'sender'],
    matches: ['sender']
  };
  const rendered = ReceiptExport.csvReport([report]);
  verify(rendered.includes('id|memo'), 'CSV field separator');
  verify(rendered.trim().split('\r\n').length === 2, 'CSV line count');
  verify(ReceiptExport.csvReport([]).trim().split('\r\n').length === 1, 'Header only');
  for (const change of [
    {row: -1}, {row: '1'}, {row: NaN},
    {viewer: 'other'}, {matches: ['amount']},
    {included: ['balance']}, {omitted: ['=1+1']},
    {included: null}, {matches: 'recipient'}
  ]) {
    invalid(() => ReceiptExport.csvReport([{...report, ...change}]), 'Bad CSV value');
  }

  const details = Review.report(Examples, base.roles, ReceiptPolicies.preset('public'));
  const serialized = JSON.stringify(details);
  for (const example of Examples) {
    for (const value of Object.values(example)) {
      if (value) verify(!serialized.includes(value), 'Receipt value in report');
    }
  }
  console.log(count + ' rules and CSV checks passed');
})();
