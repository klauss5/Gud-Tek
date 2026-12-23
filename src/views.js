const Receipt = (() => {
  function project(record, mode, role) {
    const result = {};
    for (const key of ReceiptPolicies.fields(mode, role)) {
      if (Object.prototype.hasOwnProperty.call(record, key)) {
        result[key] = record[key];
      }
    }
    return result;
  }

  function compare(record, role) {
    const standard = project(record, 'public', role);
    const minimal = project(record, 'minimal', role);
    const omitted = Object.keys(standard).filter(key => !(key in minimal));
    return {public: standard, minimal, omitted};
  }


  function difference(before, after) {
    const left = Selection.normalize(before);
    const right = Selection.normalize(after);
    const changes = [];
    for (const viewer of ReceiptPolicies.roles) {
      for (const field of ReceiptPolicies.fields('public', viewer)) {
        const wasVisible = left[viewer].includes(field);
        const isVisible = right[viewer].includes(field);
        if (wasVisible === isVisible) continue;
        changes.push({
          viewer,
          field,
          action: isVisible ? 'added' : 'removed'
        });
      }
    }
    return changes;
  }

  function summarize(before, after) {
    const changes = difference(before, after);
    const added = changes.filter(item => item.action === 'added');
    const removed = changes.filter(item => item.action === 'removed');
    const affected = new Set(changes.map(item => item.viewer));
    return {
      changes,
      added: added.length,
      removed: removed.length,
      viewers: Array.from(affected)
    };
  }

  function visibleFields(profile, role) {
    const matrix = ReceiptPolicies.matrix(Selection.normalize(profile));
    if (!ReceiptPolicies.roles.includes(role)) throw new RangeError('Unknown viewer');
    return matrix.filter(row => row[role] === 'visible').map(row => row.field);
  }

  return Object.freeze({project, compare, difference, summarize, visibleFields});
})();
