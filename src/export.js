// Rebuild the exported object from the allowlist even when the caller
// passes the complete source record. A nested object could expose extra keys.
const ReceiptExport = (() => {
  function select(record, role, keys) {
    const checked = Selection.validate(role, keys);
    const result = {};
    for (const key of checked) {
      const field = Object.getOwnPropertyDescriptor(record, key);
      if (!field) {
        if (key === 'id') throw new TypeError('Missing receipt ID');
        continue;
      }
      const value = field.value;
      if (typeof value !== 'string' && !Number.isFinite(value)) {
        throw new TypeError('Expected a string or finite number for ' + key);
      }
      if (key === 'id' && String(value).trim() === '') {
        throw new TypeError('Empty receipt ID');
      }
      result[key] = value;
    }
    return result;
  }

  function serialize(record, role, keys) {
    return JSON.stringify(select(record, role, keys), null, 2);
  }

  function download(record, role, keys) {
    const content = serialize(record, role, keys);
    const blob = new Blob([content], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    try {
      link.href = url;
      link.download = 'gud-tek-' + role + '.json';
      document.body.append(link);
      link.click();
    } finally {
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }
  }

  const format = 'gud-tek/display-rules';
  const maxBytes = 16384;

  function encodeProfile(profile) {
    return JSON.stringify({
      format,
      version: 1,
      roles: Selection.normalize(profile)
    }, null, 2);
  }

  function decodeProfile(text) {
    if (typeof text !== 'string' || text.length > maxBytes) {
      throw new RangeError('Use a profile of at most 16 KB.');
    }
    let input;
    try {
      input = JSON.parse(text.replace(/^\uFEFF/, ''));
    } catch {
      throw new SyntaxError('The profile is not valid JSON.');
    }
    ReceiptPolicies.exactKeys(input, ['format', 'version', 'roles'], 'File');
    if (input.format !== format || input.version !== 1) {
      throw new RangeError('Expected Gud Tek display rules version 1.');
    }
    return Selection.normalize(input.roles);
  }

  async function readProfile(file) {
    if (!file || file.size > maxBytes) {
      throw new RangeError('Choose a profile file of at most 16 KB.');
    }
    return decodeProfile(await file.text());
  }

  // Only accept known role and field names, never arbitrary cell contents.
  function csvMatrix(profile) {
    const matrix = ReceiptPolicies.matrix(Selection.normalize(profile));
    const columns = ['field', ...ReceiptPolicies.roles];
    const lines = [columns.join(',')];
    for (const row of matrix) {
      lines.push(columns.map(column => row[column]).join(','));
    }
    return lines.join('\r\n') + '\r\n';
  }

  function csvReport(items) {
    const columns = ['row', 'viewer', 'included', 'omitted', 'matches'];
    const lines = [columns.join(',')];
    for (const item of items) {
      const fields = ReceiptPolicies.fields('public', item.viewer);
      if (!Number.isSafeInteger(item.row) || item.row < 1) {
        throw new TypeError('Invalid row number');
      }
      const cells = [item.row, item.viewer];
      for (const name of ['included', 'omitted', 'matches']) {
        const allowed = name === 'matches' ? ['sender', 'recipient'] : fields;
        if (!Array.isArray(item[name]) || item[name].some(key => !allowed.includes(key))) {
          throw new TypeError('Unexpected report field');
        }
        cells.push(item[name].join('|'));
      }
      lines.push(cells.join(','));
    }
    return lines.join('\r\n') + '\r\n';
  }

  function save(name, text) {
    const type = name.endsWith('.csv') ? 'text/csv' : 'application/json';
    const url = URL.createObjectURL(new Blob([text], {type: type + ';charset=utf-8'}));
    const link = document.createElement('a');
    try {
      link.href = url;
      link.download = name;
      document.body.append(link);
      link.click();
    } finally {
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }
  }

  return Object.freeze({
    select, serialize, download,
    encodeProfile, decodeProfile, readProfile,
    csvMatrix, csvReport, save
  });
})();
