const { loadRootEnv } = require('./load-env');

loadRootEnv();

const app = require('./app');
const { startScheduler } = require('./scheduler');

const port = Number(process.env.PORT) || 3001;

// The daily job starts here and not in app.js, so tests that import the app never start it.
app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
  startScheduler();
});
