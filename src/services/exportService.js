function escapeCsvCell(value) {
  if (value === null || value === undefined) return '';
  let str = '';
  if (Array.isArray(value)) {
    str = value.join('; ');
  } else if (typeof value === 'object') {
    if ('hours' in value || 'minutes' in value) {
      str = `${value.hours || 0}h ${value.minutes || 0}m`;
    } else {
      str = JSON.stringify(value);
    }
  } else {
    str = String(value);
  }
  // Mitigate CSV formula injection
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsv(headers, rows) {
  const headerLine = headers.map((h) => escapeCsvCell(h.label)).join(',');
  const bodyLines = rows.map((row) => headers.map((h) => escapeCsvCell(row[h.key])).join(','));
  return [headerLine, ...bodyLines].join('\r\n');
}
