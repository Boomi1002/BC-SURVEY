/**
 * Recursively strips MongoDB operator keys ($...) and __proto__/constructor
 * to prevent NoSQL injection and prototype pollution.
 */
function cleanValue(val) {
  if (Array.isArray(val)) {
    return val.map(cleanValue);
  }
  if (val && typeof val === 'object' && !(val instanceof Date)) {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (k.startsWith('$') || k === '__proto__' || k === 'constructor' || k === 'prototype') {
        continue;
      }
      if (k.includes('.')) {
        continue;
      }
      out[k] = cleanValue(v);
    }
    return out;
  }
  return val;
}

export function sanitizePayload(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = cleanValue(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    req.query = cleanValue(req.query);
  }
  if (req.params && typeof req.params === 'object') {
    req.params = cleanValue(req.params);
  }
  next();
}
