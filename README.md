# SubSense

SubSense is a portfolio MVP that tracks software subscriptions and flags seats and spend a team might review. It only recommends. It never cancels, downgrades, or edits a subscription.

The Express API and the React app run on your machine. Postgres is hosted on [Neon](https://neon.tech). There is no local database and no Docker setup. Data in this project is synthetic. Figures are not real savings.

## Status

Phase 5 is done. The API imports spend and usage CSVs, lists subscriptions, spend, seats, and flags, runs detection on demand and once a day, and lets a person resolve or dismiss a flag. The React dashboard shows spend, the open flags in five views, and Resolve and Dismiss buttons.

`npm run seed` writes the company and zero flags. Call the detection endpoint to create flags. It uses 1 June 2026, the same date as the seed.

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

`TEST_DATABASE_URL` is only for the integration test (see Tests). It must be a different Neon database or branch, so the test does not write into the database the app reads.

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

Open http://localhost:5173. The dashboard calls the API through the Vite proxy (`/api` goes to port 3001). If the API is not running, the page says so and offers Retry. After a fresh seed there are no flags until you run detection (see below).

## Dashboard

Every view shows the banner "Demo with synthetic data. SubSense only recommends; it never changes subscriptions." The tabs are links (`#overview`, `#seats`, `#renewals`, `#overlaps`, `#savings`), and each shows its count of open flags.

- **Overview**: four cards and three bar charts. The monthly run rate is seat price times seats paid for active subscriptions; trials and cancelled plans are left out, and annual plans count at their per-month price. Spend in the latest recorded month includes one-off and unmatched charges, so May 2026 includes the Northwind charge. The cards also show the open flag count and the potential monthly savings (demo data), which is the sum of estimates on open flags. The charts show all recorded spend by app, by department, and by month.
- **Inactive seats**: flagged seats with tool, user, days inactive, last active date, and monthly cost. A separate **Unknown usage** section lists tools with no usage data. Those are not called inactive and carry no savings estimate.
- **Renewals and trials**: soonest first, with owner, renewal or trial end date, and the notice due date when there is one.
- **Overlaps and shadow IT**: each project-management overlap with the subscriptions involved, and each unmatched spend record. A shadow IT flag shows only its reason; no endpoint lists individual spend records.
- **Suggested savings**: flags with a savings estimate, highest first, each with its reason.

Each open flag has **Resolve** and **Dismiss**. They call `PATCH /api/flags/:id`, the only write the dashboard makes. Closed flags are hidden unless you tick **Show resolved and dismissed**. To bring back the 10 open flags, run `npm run seed` and then the detection call below.

## Migrate and seed

From `backend`, after `.env` has your Neon strings:

```powershell
npm run migrate -- --name init
npm run seed
```

Run the migration once. It uses `DIRECT_URL` (the direct Neon connection) and creates the tables. `npm run seed` replaces the demo company. It is synthetic data fixed to 1 June 2026, not the day you run it. Running it again deletes those demo rows and writes them again. It does not write flags.

## Run detection

With the API running, from another terminal:

```powershell
curl.exe -X POST http://localhost:3001/api/detection/run
```

The run uses 1 June 2026, not today's date. The first call inserts 10 flags:

- 5 inactive Figma seats (60, 75, 90, 120, and 180 days)
- Amplitude, because that tool has no usage data
- the GitHub renewal, with a notice deadline of 7 June 2026
- the Loom trial
- Linear and Jira as a possible project-management overlap
- the unmatched Northwind Analytics spend

The 59-day Figma seat and the Google Workspace renewal 31 days out are not flagged. A second call inserts nothing. Dismissed or resolved flags stay closed. Detection only writes flags. It does not change a subscription or a seat.

Only one detection run can work at a time. Each run first takes a Postgres advisory lock (`pg_try_advisory_xact_lock`) inside its transaction. A call made while another run holds the lock changes nothing and gets `409` `{ "status": "busy" }`. Try again a few seconds later. The lock lives in the database, so it also covers two API processes, and Postgres releases it when the run commits or fails.

## Scheduler

When the API starts, it also schedules a daily detection run with node-cron. The job calls the same function as `POST /api/detection/run`, with the same 1 June 2026 demo date. Two variables in `.env` control it:

| Variable | Meaning |
|---|---|
| `DETECTION_ENABLED` | `true` (or `1`) turns the job on. `false` (or `0`) turns it off. If it is unset or has any other value, the job stays off. |
| `DETECTION_CRON` | A 5-field cron expression, evaluated in UTC. The default `0 2 * * *` is 02:00 UTC (07:30 IST). |

The API logs one line at startup saying whether the job was scheduled. An invalid cron expression or an unknown `DETECTION_ENABLED` value is logged and the job is skipped, but the API still starts. Each run logs its start and its finish with the count of new flags by type:

```
[detection-job] scheduled "0 2 * * *" (UTC)
[detection-job] started (demo date 2026-06-01)
[detection-job] finished in 3888 ms: 0 new flags (INACTIVE_SEAT=0, UNKNOWN_USAGE=0, ...)
```

A failed run logs `[detection-job] failed` with the error, with connection strings removed. The server keeps running. If a run is still going when the next one is due, that tick is skipped. If a manual run holds the detection lock when the job fires, the job logs `[detection-job] skipped: another detection run is in progress` and tries again at the next scheduled time.

The demo clock does not move, so every run after the first finds nothing new and creates zero flags. That is expected: the rules are idempotent. New flags appear only after new data arrives, for example from a CSV import.

To watch it run, start the API with a one-minute schedule. The shell value overrides `.env`:

```powershell
$env:DETECTION_CRON='* * * * *'; npm run dev
```

The override stays set in that PowerShell window. Run `Remove-Item Env:DETECTION_CRON` afterwards.

The job starts only from `src/index.js`, which is the process entry point. Tests import `src/app.js`, so they never start it.

## API

Base path `/api`. Every response is JSON. Bad input gets a `400` with an `error` message. If Neon cannot be reached, the response is `503` `{ "status": "degraded" }`.

| Method and path | What it does |
|---|---|
| `GET /api/health` | Checks the database with `SELECT 1`. |
| `POST /api/detection/run` | Runs the rules at 1 June 2026 and returns new flag counts by type. Returns `409` busy if another run is in progress. |
| `POST /api/import/spend` | Imports a spend CSV (form field `file`). |
| `POST /api/import/usage` | Imports a usage CSV (form field `file`). |
| `GET /api/subscriptions` | Subscriptions with tool, owner, department, cost, and renewal date, soonest renewal first. |
| `GET /api/spend/summary?groupBy=app\|department\|month` | Spend totals for charts. `groupBy` is required. |
| `GET /api/seats?status=inactive\|unknown\|active` | Seats with a status computed at 1 June 2026. `status` is optional. |
| `GET /api/flags?type=&status=` | Flags, filtered by type and status if given. |
| `PATCH /api/flags/:id` | Body `{ "status": "resolved" }` or `{ "status": "dismissed" }`. Nothing else is accepted. |

Seat status uses the same rule code as detection. A seat with no usage row is `unknown`, never `inactive`. No endpoint changes a subscription, a seat, a tool, or a contract. The only flag write is a status change to `resolved` or `dismissed`, and nothing sets a flag back to `open`.

Spend totals come only from spend records. The seed includes six months of matched monthly invoices (December 2025 to May 2026), so the charts have data. All of it is synthetic.

## CSV import

Both imports are all-or-nothing. If any row is invalid, the response is `400` with one entry per problem, and nothing is saved. Row numbers match a spreadsheet: the header is row 1 and the first data row is row 2. Header names are case-insensitive. Extra columns are ignored. Dates must be `YYYY-MM-DD`. Files must end in `.csv`, be at most 1 MB, and have at most 5000 rows.

**Spend** (`POST /api/import/spend`): `vendor_name,amount,date,department`

- `amount` is a positive number with at most 2 decimals, such as `150.00`.
- A row is matched to a subscription when `vendor_name` is a known tool and that tool has a subscription in the same department. An unknown vendor stays unmatched, and the next detection run flags it as possible shadow IT.
- A row identical to an existing record (same vendor, amount, date, and department) is skipped, so uploading the same file twice does not double the spend.
- The response is `201` with `{ "created", "skipped", "matched" }`.

**Usage** (`POST /api/import/usage`): `user_email,tool,last_active_date`

- Each row must name an existing seat: that user must hold a seat on that tool. The import never creates seats.
- `last_active_date` cannot be after 1 June 2026, the demo date.
- Each seat keeps one latest-activity date. An older date never replaces a newer one.
- The response is `201` with `{ "created", "updated", "unchanged" }`.

Imports do not run detection. Call `POST /api/detection/run` afterwards.

Sample files are in `backend/sample-data/`. From `backend`, with the API running:

```powershell
curl.exe -F "file=@sample-data/spend.csv" http://localhost:3001/api/import/spend
curl.exe -F "file=@sample-data/usage.csv" http://localhost:3001/api/import/usage
curl.exe -F "file=@sample-data/spend-invalid.csv" http://localhost:3001/api/import/spend
```

The first two leave the 10 demo flags unchanged. The third returns row errors for rows 2, 3, and 4 and saves nothing.

Read and resolve:

```powershell
curl.exe "http://localhost:3001/api/spend/summary?groupBy=month"
curl.exe "http://localhost:3001/api/seats?status=inactive"
curl.exe "http://localhost:3001/api/flags?status=open"
curl.exe -X PATCH -H "Content-Type: application/json" -d '{\"status\":\"dismissed\"}' http://localhost:3001/api/flags/<id>
```

## Tests

From `backend`:

```powershell
npm test
```

The API tests (health, detection, import, read, and flags) mock the database. The rule, CSV validation, spend summary, and seed fixture tests only read in-memory data. All of those pass without Neon.

The planted-case integration test runs only when `TEST_DATABASE_URL` is a direct connection string for a second Neon database or branch. Leave the example placeholder in place to skip it. Do not point it at the pooled URL, and do not point it at the database the app uses.

From `frontend`:

```powershell
npm test
```

These use Node's built-in test runner (`node:test`), so they need no extra packages and no API. They cover the money helpers and the functions that turn API responses into dashboard rows and totals. The React components are checked by hand in the browser.

## Lint and format

From `backend` or `frontend`:

```powershell
npm run lint
npm run format
```

## Limitations

- No vendor integrations. Nothing here can change a subscription at a real provider.
- The dashboard has no automated component tests. Only its data logic is tested.
- `npm run seed` does not take the detection lock. Do not reseed while a detection run is going.
- There is no auth. Anyone who can reach the API can import CSVs and close flags.
- The demo clock is fixed at 1 June 2026. Seat status and detection ignore today's date.
- Flag savings are potential savings on demo data, not measured savings.
- The seeded company is synthetic. Nothing in it is a real subscription or a real saving.

## Next

Phase 6 is README polish: an architecture overview, screenshots, and a final pass on how to run and test. No Docker.
