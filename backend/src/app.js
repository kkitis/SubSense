const express = require('express');
const multer = require('multer');
const getHealth = require('./routes/health');
const postDetectionRun = require('./routes/detection');
const {
  uploadCsv,
  postSpendImport,
  postUsageImport,
} = require('./routes/import');
const getSubscriptions = require('./routes/subscriptions');
const getSpendSummary = require('./routes/spend');
const getSeats = require('./routes/seats');
const { getFlags, patchFlag } = require('./routes/flags');
const { safeErrorText } = require('./routes/errors');

// Exported without listening so tests can call the app in-process.
const app = express();

app.use(express.json());
app.get('/api/health', getHealth);
app.post('/api/detection/run', postDetectionRun);
app.post('/api/import/spend', uploadCsv, postSpendImport);
app.post('/api/import/usage', uploadCsv, postUsageImport);
app.get('/api/subscriptions', getSubscriptions);
app.get('/api/spend/summary', getSpendSummary);
app.get('/api/seats', getSeats);
app.get('/api/flags', getFlags);
app.patch('/api/flags/:id', patchFlag);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found.' });
});

// Upload and JSON body errors are the client's to fix, so they get a 4xx, not a 500.
app.use((err, _req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'The file is larger than 1 MB.' });
    }
    return res
      .status(400)
      .json({ error: 'Send one CSV file in the "file" form field.' });
  }
  if (err && err.type === 'entity.parse.failed') {
    return res
      .status(400)
      .json({ error: 'The request body is not valid JSON.' });
  }
  if (err && err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ error: 'Bad request.' });
  }
  return next(err);
});

app.use((err, _req, res, _next) => {
  console.error('Unhandled request error.');
  console.error(safeErrorText(err));
  res.status(500).json({ error: 'Internal error.' });
});

module.exports = app;
