const express = require('express');
const getHealth = require('./routes/health');

// Exported without listening so tests can call the app in-process.
const app = express();

app.use(express.json());
app.get('/api/health', getHealth);

module.exports = app;
