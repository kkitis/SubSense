# SubSense

SubSense is a portfolio MVP that tracks software subscriptions and flags seats and spend a team might review. It only recommends. It never cancels, downgrades, or edits a subscription.

The Express API and the React app run on your machine. Postgres is hosted on [Neon](https://neon.tech). There is no local database and no Docker setup. Data in this project is synthetic. Figures are not real savings.

## Status

This is the Phase 0 scaffold: a health check, Prisma pointed at Neon, and a page that shows that check. Subscriptions, seed data, detection, and the dashboard come in later phases.

## Run the scaffold

You need Node.js 22 or newer and a Neon database.

### 1. Create the Neon database

Create a free Neon project and a database. In the Neon console, copy both connection strings:

- **Pooled** connection (the host contains `-pooler`) into `DATABASE_URL`
- **Direct** connection into `DIRECT_URL`

Keep `sslmode=require` on both. Leave the password out of git.

### 2. Configure the environment

From the repo root in PowerShell:

```powershell
Copy-Item .env.example .env
```

Paste your Neon strings into `.env`. `.env` is gitignored.

`TEST_DATABASE_URL` is unused in this phase. Later tests must use a different Neon database or branch so they do not write into the database the app reads.

Neon’s free compute sleeps when idle. The first health check after that can take a few seconds.

### 3. Start the API

```powershell
cd backend
npm install
npm run generate
npm run dev
```

`npm run generate` reads the root `.env` and runs `prisma generate`. Use that script rather than a bare `npx prisma generate`: Prisma would look for `backend/.env` and would not see the root file.

The API listens on http://localhost:3001. Check http://localhost:3001/api/health.

### 4. Start the UI

In a second terminal, from the repo root:

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. The page calls `/api/health` through the Vite proxy. When Neon answers, the page shows `"db": "up"`.

## Tests

From `backend`:

```powershell
npm test
```

The health test mocks the database client, so it does not need Neon credentials.

## Lint and format

From `backend` or `frontend`:

```powershell
npm run lint
npm run format
```

## Limitations

- No vendor integrations. Nothing here can change a subscription at a real provider.
- Rule-based flags and the dashboard are not built yet.
- When savings appear in a later phase, they are potential savings on demo data, not measured savings.
- Detection and CSV import are not part of this scaffold.

## Next

Phase 1 adds the Prisma models, the first migration against Neon (`DIRECT_URL`), and a deterministic seed with planted demo cases.
