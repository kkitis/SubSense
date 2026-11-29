# SubSense: Project Context for the Coding Agent

> **Decisions for this repository.** Postgres is hosted on Neon. There is no local database. Docker is not used: no Compose file and no Dockerfiles. The Express API and the React app run locally with npm. Sections below that mention a Postgres container, `docker-compose.yml`, or `docker compose` are the original brief and do not apply here. Phase 6 is documentation and polish only.

Read this whole file before planning. Then propose a short plan, confirm it matches Phase 0 below, and build phase by phase.

## 1. Goal

SubSense is a SaaS spend and license optimizer. It answers: "What software are we paying for, who is using it, and what can we safely cut?"

It centralizes subscriptions, costs, owners and contracts, then runs rule-based detection to flag:
- inactive seats
- upcoming renewals and trial conversions
- redundant tools across departments
- spend with no known subscription (possible shadow IT)

## 2. Context and hard constraints

- This is a **resume/portfolio MVP** built by a student. It is not a startup product.
- **Synthetic data only.** A seed script generates a fake company with deliberately planted waste cases. No real company data, no real vendor integrations.
- **No real credentials.** No API keys, tokens or secrets in the repo. Use `.env.example` with placeholders; `.env` is git-ignored.
- **Recommend-only.** The system never cancels, downgrades, or modifies any subscription or seat anywhere. It only produces flags. A human marks each flag `resolved` or `dismissed`.
- **Unknown is not inactive.** If an app has no usage data, its seats are `unknown`, never `inactive`. Never guess.
- **No unearned claims.** UI copy, README and docs must say the data is synthetic and must not claim real savings. Show "potential savings (demo data)".
- The developer knows JavaScript well. Prefer plain, readable JavaScript (or TypeScript if you choose, but keep it simple and consistent). Explain non-obvious choices in short code comments.

## 3. Stack (fixed)

| Layer | Choice |
|---|---|
| Backend API | Node.js + Express |
| ORM + migrations | Prisma |
| Database | PostgreSQL |
| Frontend | React (Vite) + Recharts |
| Scheduler | node-cron |
| Tests | Jest (plus Supertest for API tests) |
| Packaging | Docker + docker-compose |

Do not substitute Python, FastAPI, SQLAlchemy, Alembic, APScheduler or pytest.

Suggested layout:
```
subsense/
  backend/   (src/, prisma/, tests/)
  frontend/  (src/)
  docker-compose.yml
  .env.example
  README.md
  PROJECT_CONTEXT.md
```

## 4. Data flow

CSV upload (or seed script) -> Express API validates -> Prisma writes to Postgres -> detection engine (scheduled daily, also runnable on demand) writes flags -> React dashboard reads flags -> human resolves or dismisses.

## 5. Data model (Prisma, adjust names as needed)

- **Tool**: id, name, category (e.g. design, project-management, communication), vendorKnown (bool).
- **Subscription**: id, toolId, department, ownerName, ownerEmail (fake), costPerSeatMonthly, seatsPaid, billingCycle, renewalDate, trialEndDate (nullable), status (`active|trial|cancelled`).
- **Seat**: id, subscriptionId, userEmail (fake), assignedAt.
- **UsageEvent**: id, seatId, toolId, lastActiveAt. (One latest-activity record per seat is enough for MVP.)
- **Contract**: id, subscriptionId, startDate, endDate, noticePeriodDays, autoRenew (bool).
- **SpendRecord**: id, vendorName, amount, date, department, matchedSubscriptionId (nullable). Used for shadow-IT detection.
- **Flag**: id, type (`INACTIVE_SEAT|UNKNOWN_USAGE|RENEWAL_SOON|TRIAL_ENDING|REDUNDANT_TOOLS|SHADOW_IT`), subscriptionId (nullable), seatId (nullable), reason (human-readable text), estimatedMonthlySavings (nullable), ownerName, dueDate (nullable), status (`open|resolved|dismissed`), createdAt, resolvedAt, dedupeKey (unique, prevents duplicate flags across runs).

Use Prisma migrations for all schema changes. Commit the migrations.

## 6. Detection rules (exact thresholds)

Put these in one module (`backend/src/detection/`) as pure functions that take data and a reference date `now`, so they are easy to test. Put thresholds in a single constants file.

1. **Inactive seat**: a seat whose tool has usage data and `lastActiveAt` is **60 or more days** before `now` -> `INACTIVE_SEAT`. Reason must include the days inactive. Savings = that seat's monthly cost.
2. **Unknown usage**: if the tool/subscription has **no usage data at all**, its seats are NOT flagged inactive. Mark as `UNKNOWN_USAGE` (informational) with reason "No usage data available." Never guess.
3. **Renewal soon**: `renewalDate` within the next **30 days** -> `RENEWAL_SOON`, include owner and date. If a contract has `noticePeriodDays`, set dueDate to renewalDate minus noticePeriodDays when that is later than today, and say so.
4. **Trial ending**: `trialEndDate` within the next **30 days** and status `trial` -> `TRIAL_ENDING`, include owner and date.
5. **Redundant tools**: two or more **different departments** with active subscriptions to **different tools in the same category** -> `REDUNDANT_TOOLS` (one flag per category, listing the tools and departments). Wording: "possible overlap, review".
6. **Shadow IT**: a `SpendRecord` with no matching known subscription/tool -> `SHADOW_IT` ("possible shadow IT").

Rules must be idempotent: running twice creates no duplicate flags (use `dedupeKey`). Do not reopen flags the user dismissed or resolved. Edge cases: use `>=`/`<=` consistently and test the boundaries (59 vs 60 days, 30 days exactly).

## 7. API surface

Base path `/api`. JSON responses. Validate input and return clear 4xx errors.

- `POST /api/import/spend` : multipart CSV. Required columns validated; invalid rows rejected with row numbers; nothing partially saved if the file is invalid.
- `POST /api/import/usage` : multipart CSV (user email, tool, last active date). Same validation.
- `GET /api/subscriptions` : list with owner, department, cost, renewal date.
- `GET /api/spend/summary?groupBy=app|department|month` : totals for charts.
- `GET /api/seats?status=inactive|unknown|active` : seats with computed status.
- `GET /api/flags?type=&status=` : list flags.
- `PATCH /api/flags/:id` : body `{ status: "resolved" | "dismissed" }`. This is the only write on flags from the UI.
- `POST /api/detection/run` : run the engine now; returns counts of new flags by type.
- `GET /api/health`.

No endpoint may cancel or change a subscription or seat.

Provide sample CSVs in `backend/sample-data/` with the expected column headers documented in the README.

## 8. Scheduler

- node-cron runs the detection engine **once a day** (default 02:00, configurable via env `DETECTION_CRON`).
- It calls the same function as `POST /api/detection/run`.
- Log start, finish and counts. Failures must be logged and must not crash the server.
- Make the cron expression and an on/off switch env-configurable so tests do not start it.

## 9. Dashboard (React + Recharts)

Views:
1. **Overview**: total monthly spend, number of open flags, potential monthly savings (labeled demo data). Charts: spend by app, by department, by month.
2. **Inactive seats**: table of flagged seats with tool, user, days inactive, monthly cost. Separate section for "unknown usage" apps, clearly distinct from inactive.
3. **Renewals and trials**: upcoming items sorted by date with owner and due date.
4. **Overlaps and shadow IT**: redundant-tool groups and unmatched spend.
5. **Suggested savings**: each recommendation with its reason text.

Each flag row has Resolve and Dismiss buttons that call `PATCH /api/flags/:id`. Show a visible banner: "Demo with synthetic data. SubSense only recommends; it never changes subscriptions." Handle loading and error states.

## 10. Seed script

`npm run seed` creates a fake company (about 8 to 12 tools, 4 departments, 40 to 80 users) and plants these cases so the dashboard has flags on first load:
- **1 forgotten trial** ending within 30 days.
- **5 dead seats** (last active 60+ days ago) on one tool.
- **2 overlapping project-management tools** used by different departments.
- **1 renewal** inside 30 days with a notice period.
- **1 unmatched spend record** (shadow IT).
- **1 tool with no usage data** (must come out `unknown`, not inactive).
- Control cases that must NOT be flagged: a seat active 59 days ago, a renewal 31 days out.

Seed must be deterministic (fixed dates relative to a fixed reference date or a seeded RNG) so tests are stable. All names and emails are obviously fake (e.g. `@example.com`).

## 11. Testing (Jest)

- **Unit tests** for each rule, including boundaries (59/60 days, 30/31 days) and the unknown-usage rule.
- **Integration test**: seed, run detection, assert each planted case produced the expected flag and each control case produced none.
- **Idempotency test**: run detection twice, flag count unchanged; dismissed flags stay dismissed.
- **API tests** (Supertest): CSV import accepts valid files, rejects bad columns and bad dates; PATCH only accepts `resolved|dismissed`.
- Use a separate test database. `npm test` must pass in a clean checkout.

## 12. Docker

- `docker-compose.yml` with services: `db` (postgres), `backend`, `frontend`.
- `docker compose up` brings up everything; backend runs migrations on start; a documented command seeds data.
- Env via `.env`; provide `.env.example`. Add healthchecks so backend waits for the db.
- README must give a "run the demo in 3 commands" section.

## 13. Build order (follow in sequence, stop and summarize after each phase)

- **Phase 0, scaffold**: repo layout, backend and frontend skeletons, docker-compose with Postgres, Prisma init, `/api/health`, lint/format, `.env.example`.
- **Phase 1, data layer**: Prisma schema, first migration, seed script with planted cases.
- **Phase 2, detection engine**: pure rule functions, constants, flag persistence with dedupe, `POST /api/detection/run`, unit and integration tests. This is the core; get it right before UI.
- **Phase 3, API**: CSV import endpoints with validation, read endpoints, flag PATCH, API tests.
- **Phase 4, scheduler**: node-cron daily job, env config, logging.
- **Phase 5, dashboard**: the five views, charts, resolve/dismiss, demo banner.
- **Phase 6, polish**: Dockerize fully, README with architecture diagram, screenshots, how to run, how to test, honest limitations section.

## 14. Definition of done

- `docker compose up` plus seed shows a dashboard with all planted flags.
- `npm test` passes, including the planted-case test.
- No real credentials or data anywhere. Nothing in the code can mutate an external subscription.
- README states the data is synthetic and lists limitations (no real integrations, rule-based only, no savings claims).

## 15. Working agreements for the coding agent

- Ask before adding any dependency outside the stack above.
- Keep functions small and tested; detection logic stays free of Express and Prisma so it can be unit tested.
- Do not add auth, multi-tenancy or AI features unless asked; they are out of scope for the MVP.
- After each phase, list what was built, how to run it, and what is next.
