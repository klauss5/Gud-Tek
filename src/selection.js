// Users may narrow a role's public view, but never expand it.
const Selection = (() => {
  function validate(role, requested) {
    const allowed = ReceiptPolicies.fields('public', role);
    if (!Array.isArray(requested)) throw new TypeError('Expected a field list');
    if (!requested.includes('id')) throw new RangeError('Receipt ID is required');
    const seen = new Set();
    for (const key of requested) {
      if (!allowed.includes(key)) throw new RangeError('Field outside role');
      if (seen.has(key)) throw new RangeError('Duplicate field');
      seen.add(key);
    }
    return allowed.filter(key => seen.has(key));
  }

  function create() {
    const choices = new Map();
    function current(role) {
      if (choices.has(role)) return choices.get(role).slice();
      return ReceiptPolicies.fields('minimal', role);
    }
    function update(role, keys) {
      const checked = validate(role, keys);
      choices.set(role, checked);
    }
    function reset(role) {
      ReceiptPolicies.fields('minimal', role);
      choices.delete(role);
    }
    return Object.freeze({current, update, reset});
  }

  function normalize(profile) {
    ReceiptPolicies.exactKeys(profile, ReceiptPolicies.roles, 'Roles');
    const checked = {};
    for (const role of ReceiptPolicies.roles) {
      checked[role] = Object.freeze(validate(role, profile[role]));
    }
    return Object.freeze(checked);
  }

  function capture(store) {
    const result = {};
    for (const role of ReceiptPolicies.roles) result[role] = store.current(role);
    return normalize(result);
  }

  // Check all roles first so a malformed final entry cannot cause a partial update.
  function apply(store, profile) {
    const checked = normalize(profile);
    for (const role of ReceiptPolicies.roles) {
      store.update(role, checked[role]);
    }
  }

  function timeline(initial, limit = 30) {
    if (!Number.isInteger(limit) || limit < 1) throw new RangeError('Invalid limit');
    const entries = [normalize(initial)];
    let cursor = 0;

    function current() {
      return entries[cursor];
    }

    function push(profile) {
      const next = normalize(profile);
      if (JSON.stringify(next) === JSON.stringify(current())) return false;
      entries.splice(cursor + 1);
      entries.push(next);
      if (entries.length > limit + 1) entries.shift();
      cursor = entries.length - 1;
      return true;
    }

    function undo() {
      if (cursor > 0) cursor--;
      return current();
    }

    function redo() {
      if (cursor < entries.length - 1) cursor++;
      return current();
    }

    return Object.freeze({
      current, push, undo, redo,
      canUndo: () => cursor > 0,
      canRedo: () => cursor + 1 < entries.length
    });
  }

  return Object.freeze({create, validate, normalize, capture, apply, timeline});
})();
