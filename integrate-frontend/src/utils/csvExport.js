/**
 * Escape a single CSV cell per RFC 4180 (protects commas, quotes, newlines, and formula injection).
 */
export function escapeCsvCell(value) {
  let str = value == null ? '' : String(value)
  // Prevent CSV formula injection when opened in Excel / Google Sheets
  if (/^[=+\-@\t\r]/.test(str)) {
    str = "'" + str
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

/**
 * Build a CSV string from header labels and row arrays.
 */
export function buildCsvContent(headers, rows) {
  const headerLine = headers.map(escapeCsvCell).join(',')
  const bodyLines = rows.map(row => row.map(escapeCsvCell).join(','))
  return [headerLine, ...bodyLines].join('\r\n')
}

/**
 * Trigger a browser download of a UTF-8 CSV file (includes BOM for Khmer text in Excel).
 */
export function downloadCsvFile(filename, headers, rows) {
  const csv = '\uFEFF' + buildCsvContent(headers, rows)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
