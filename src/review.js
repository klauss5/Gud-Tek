// Show which fields were removed and flag literal names in the memo.
// This check only catches exact substrings. It cannot infer identity.
const Review = (() => {
  function inspect(record, role, keys) {
    const baseline = Receipt.project(record, 'public', role);
    const selected = ReceiptExport.select(record, role, keys);
    const omitted = Object.keys(baseline).filter(key => !(key in selected));
    const memo = String(selected.memo ?? '').normalize('NFC').toLowerCase();
    const mentions = [];
    for (const field of ['sender', 'recipient']) {
      const name = record[field];
      if (field in selected || typeof name !== 'string' || !name.trim()) continue;
      if (memo.includes(name.trim().normalize('NFC').toLowerCase())) {
        mentions.push(field);
      }
    }
    return {baseline, selected, omitted, mentions};
  }

  function assess(records, profile) {
    const checked = Selection.normalize(profile);
    return ReceiptPolicies.roles.map(viewer => {
      const matchedRows = [];
      let visibleMemos = 0;
      let shown = 0;
      records.forEach((item, index) => {
        const result = inspect(item, viewer, checked[viewer]);
        shown += Object.keys(result.selected).length;
        if (result.selected.memo) visibleMemos++;
        if (result.mentions.length) matchedRows.push(index + 1);
      });
      return {viewer, shown, visibleMemos, matchedRows};
    });
  }

  function compareBatch(records, before, after) {
    const original = assess(records, before);
    const updated = assess(records, after);
    return original.map((item, index) => {
      const next = updated[index];
      const prior = new Set(item.matchedRows);
      const now = new Set(next.matchedRows);
      return {
        viewer: item.viewer,
        before: item.shown,
        after: next.shown,
        memoCount: next.visibleMemos,
        newMatches: next.matchedRows.filter(row => !prior.has(row)),
        clearedMatches: item.matchedRows.filter(row => !now.has(row)),
        remainingMatches: next.matchedRows.filter(row => prior.has(row))
      };
    });
  }

  function report(records, before, after) {
    return {
      records: records.length,
      fields: Receipt.summarize(before, after),
      impact: compareBatch(records, before, after)
    };
  }

  return Object.freeze({inspect, assess, compareBatch, report});
})();
