const path = require('path');
const { spawnSync } = require('child_process');
const { loadRootEnv } = require('../src/load-env');

// Prisma CLI reads backend/.env. This project keeps the real file at the repo root.
loadRootEnv();

const command = process.argv.slice(2).join(' ');
if (!command) {
  console.error('Usage: node scripts/with-root-env.js <command>');
  process.exit(1);
}

const result = spawnSync(command, {
  stdio: 'inherit',
  env: process.env,
  shell: true,
  cwd: path.join(__dirname, '..'),
});

process.exit(result.status === null ? 1 : result.status);
