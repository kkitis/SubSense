const { parse } = require('csv-parse/sync');

const MAX_ROWS = 5000;

// Thrown for anything the uploader can fix. Routes turn it into a 400.
class CsvImportError extends Error {
  constructor(message, errors = []) {
    super(message);
    this.name = 'CsvImportError';
    this.errors = errors;
  }

  toJSON() {
    return this.errors.length > 0
      ? { error: this.message, errors: this.errors }
      : { error: this.message };
  }
}

// Returns [{ row, values }]. Row numbers match a spreadsheet: the header is row 1,
// so the first data row is row 2.
function parseCsv(buffer, requiredColumns) {
  if (!buffer || buffer.length === 0) {
    throw new CsvImportError('The file is empty.');
  }

  let parsed;
  try {
    parsed = parse(buffer, {
      bom: true,
      columns: (header) => header.map((name) => name.trim().toLowerCase()),
      info: true,
      skip_empty_lines: true,
      trim: true,
    });
  } catch (err) {
    throw new CsvImportError(`Could not read the CSV: ${err.message}`);
  }

  const header = parsed.length > 0 ? parsed[0].info.columns : null;
  if (!header) {
    throw new CsvImportError('The file has no data rows.');
  }

  const present = new Set(header.map((column) => column.name));
  const missing = requiredColumns.filter((column) => !present.has(column));
  if (missing.length > 0) {
    throw new CsvImportError(
      `Missing required columns: ${missing.join(', ')}. Expected: ${requiredColumns.join(', ')}.`,
    );
  }

  if (parsed.length > MAX_ROWS) {
    throw new CsvImportError(`The file has more than ${MAX_ROWS} data rows.`);
  }

  return parsed.map(({ record, info }) => ({
    row: info.lines,
    values: record,
  }));
}

module.exports = { CsvImportError, MAX_ROWS, parseCsv };
