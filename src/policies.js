// Display rules only. The browser has the original record in every view.
const ReceiptPolicies = (() => {
  const full = ['id', 'sender', 'recipient', 'amount', 'memo', 'balance'];
  const standard = ['id', 'sender', 'recipient', 'amount'];
  const rules = {
    public: {
      observer: standard,
      sender: full,
      recipient: [...standard, 'memo']
    },
    minimal: {
      observer: ['id'],
      sender: full,
      recipient: ['id', 'recipient', 'amount', 'memo']
    }
  };

  function fields(mode, role) {
    const owns = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
    if (!owns(rules, mode) || !owns(rules[mode], role)) {
      throw new RangeError('Unknown receipt view');
    }
    return rules[mode][role].slice();
  }

  const roles = Object.freeze(Object.keys(rules.public));
  const catalog = Object.freeze({
    minimal: 'Minimal defaults',
    public: 'All permitted fields',
    identifiers: 'Receipt IDs only',
    noMemo: 'Exclude free text',
    amounts: 'Amounts and IDs'
  });

  function preset(name) {
    if (!Object.prototype.hasOwnProperty.call(catalog, name)) {
      throw new RangeError('Unknown preset');
    }
    const result = {};
    for (const role of roles) {
      switch (name) {
        case 'identifiers':
          result[role] = ['id'];
          break;
        case 'amounts':
          result[role] = ['id', 'amount'];
          break;
        case 'noMemo':
          result[role] = fields('minimal', role).filter(key => key !== 'memo');
          break;
        default:
          result[role] = fields(name, role);
      }
    }
    return result;
  }

  function exactKeys(input, required, label) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new TypeError(label + ' must be an object.');
    }
    const actual = Object.keys(input);
    if (required.length !== actual.length || required.some(key => !actual.includes(key))) {
      throw new TypeError(label + ' must contain exactly ' + required.join(', ') + '.');
    }
  }

  function matrix(profile) {
    exactKeys(profile, roles, 'Profile');
    return full.map(field => {
      const row = {field};
      for (const viewer of roles) {
        if (!fields('public', viewer).includes(field)) {
          row[viewer] = 'unavailable';
        } else {
          row[viewer] = profile[viewer].includes(field) ? 'visible' : 'hidden';
        }
      }
      return row;
    });
  }

  return Object.freeze({fields, roles, catalog, preset, exactKeys, matrix});
})();
