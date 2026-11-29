const fs = require('fs');
const path = require('path');

function loadRootEnv() {
  const envPath = path.join(__dirname, '../../.env');
  if (!fs.existsSync(envPath)) {
    console.error(
      'Missing .env at the repo root. Copy .env.example to .env and add your Neon connection strings.',
    );
    process.exit(1);
  }

  // Existing process env wins, so a shell override is kept.
  process.loadEnvFile(envPath);
}

module.exports = { loadRootEnv };
