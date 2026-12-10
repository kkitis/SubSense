const multer = require('multer');
const { withDirectClient } = require('../db-direct');
const { SEED_NOW } = require('../seed/clock');
const { CsvImportError, parseCsv } = require('../import/csv');
const { SPEND_COLUMNS, importSpend } = require('../import/spend');
const { USAGE_COLUMNS, importUsage } = require('../import/usage');
const { sendDegraded } = require('./errors');

const MAX_FILE_BYTES = 1024 * 1024;

// Memory storage: the file is parsed in-process and never written to disk.
const uploadCsv = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: 1 },
}).single('file');

function importRoute({ columns, label, run }) {
  return async (req, res) => {
    if (!req.file) {
      return res
        .status(400)
        .json({ error: 'Attach a CSV file in the "file" form field.' });
    }
    if (!/\.csv$/i.test(req.file.originalname || '')) {
      return res
        .status(400)
        .json({ error: 'The file must have a .csv extension.' });
    }

    try {
      // Header and format errors are caught before a database connection opens.
      const rows = parseCsv(req.file.buffer, columns);
      const result = await withDirectClient((prisma) => run(prisma, rows));
      return res.status(201).json(result);
    } catch (err) {
      if (err instanceof CsvImportError) {
        return res.status(400).json(err.toJSON());
      }
      return sendDegraded(res, err, label);
    }
  };
}

const postSpendImport = importRoute({
  columns: SPEND_COLUMNS,
  label: 'Spend import',
  run: importSpend,
});

const postUsageImport = importRoute({
  columns: USAGE_COLUMNS,
  label: 'Usage import',
  run: (prisma, rows) => importUsage(prisma, rows, SEED_NOW),
});

module.exports = {
  MAX_FILE_BYTES,
  uploadCsv,
  postSpendImport,
  postUsageImport,
};
