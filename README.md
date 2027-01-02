# Applicator

A job application tracker. For each application it records the current status and
its history, the job description, the documents that were sent, and how long it
has gone without a response. A dashboard shows response rates, activity over
time and the applications still waiting.

**Live demo: [applicator.online](https://applicator.online)** (read-only, with
invented data; choose "Open the demo").

![The list of applications in the demo, with filters by status, country, city and applied date, and a column of days waited](docs/images/applications.png)

Built with Next.js, TypeScript, Tailwind and shadcn/ui, on Supabase (Postgres,
sign-in, file storage).

## Design decisions

- **Hexagonal architecture.** The core (`src/domain`) does not know how data is
  stored, so Supabase can be replaced later. ESLint allows the Supabase SDK in
  one folder only. A second entry point, the MCP server below, already runs on
  the same repository interfaces and validation as the web pages.
- **Supabase.** Its CLI starts the whole stack locally, so CI tests the database
  on a real Postgres, not a mock. And because it is plain Postgres, moving to a
  custom backend would mean copying the schema, not redesigning it.
- **A flat schema.** Seven tables. Company, source and city are plain text columns,
  not tables of their own: the database supports this project and is not its
  subject.
- **Three kinds of tests, and no separate integration tests, by choice.** Database tests
  (pgTAP) check access policies, constraints and triggers. Unit tests (Vitest)
  check rules, components and request handlers, with the network faked. End-to-end tests (Playwright)
  check what needs a real browser and server, plus accessibility.
- **Sign-in by emailed link, no passwords for users.** The proxy only keeps the
  session fresh. Access is controlled by the route groups, by a check at the
  start of each server action and private endpoint, and by row-level policies
  in the database.
- **A read-only demo.** A flag in the access token marks the account, and
  the database has separate policies for reading and writing. The same rule is also
  a pure domain function, so the interface can explain itself instead of showing
  a database error.
- **An MCP server.** It lets an AI assistant use the tracker. It is deployed with
  the app and authorized through OAuth. It can read applications and documents,
  create an application, upload a new document and attach documents to an
  application, but never change or delete what is stored.

## Run it locally

You need Docker and the Node version in `.nvmrc`.

```bash
npm install
cp .env.example .env.local   # already set up for the local stack
npm run db:start             # Supabase in Docker
npm run dev                  # http://localhost:3000
```

Enter any email address to sign in. The link arrives in the local mailbox at
http://127.0.0.1:54324; open it in the same browser.

| Environment variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | The Supabase project to use |
| `DEMO_ACCOUNT_EMAIL`, `DEMO_ACCOUNT_PASSWORD` | The demo account |
| `SUPABASE_SERVICE_ROLE_KEY` | End-to-end tests and the maintenance script only; never set it on a deployment |

[Operations](docs/operations.md) covers the maintenance script, filling the demo
and connecting an AI assistant.

## Tests and CI

```bash
npm test               # unit
npm run db:test        # database, needs the local stack
npm run e2e            # end-to-end; first run: npx playwright install chromium
```

On each pull request to `main`, GitHub Actions runs two jobs. One runs lint,
type check, format check and unit tests with coverage. The other starts
Supabase, runs the database tests, builds the app and runs the end-to-end tests
against that build.

`main` takes no direct pushes. A pull request can be merged only when both jobs
are green and its branch contains the current `main`, so what is merged is
exactly what was tested. Each merge deploys to Vercel; no other branch does.
[Operations](docs/operations.md#releasing-a-change) lists the steps.

## Project structure

```
src/domain/     the core: types, rules, validation, repository interfaces
src/adapters/   Supabase and the city list
src/app/        Next.js routes, server actions, the MCP endpoint
src/ui/         React components
src/lib/        utilities that know nothing about job applications
supabase/       migrations and database tests
e2e/            end-to-end tests
scripts/        maintenance and city data, run by hand
```

## Known limitations

- If storage fails while a document is deleted, its file is left behind until an
  administrative script is run; nothing clears it automatically.
- An interview is recorded as a status only. The schema has a table for its date
  and details, but the app does not use it yet.
- The demo data ages until the seeding script is run again.
- There is no registration. The public deployment is a demo; for a real tracker,
  clone the repository and set up your own.
- Sharing a tracker with someone else, such as a recruitment consultant, is not
  built. The schema allows it, because every row carries its owner.

## Attribution

City suggestions use data from [GeoNames](https://www.geonames.org/), licensed
under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The data was
changed: [`cities.json`](src/adapters/geonames/cities.json) is a selected and
reformatted extract, and it is provided as is, without warranty.

## License

The source is available under the
[PolyForm Noncommercial License 1.0.0](LICENSE.md): free to use, change and share
for noncommercial purposes. Commercial use is not permitted.

Third-party material keeps its own license: the GeoNames data in
[`cities.json`](src/adapters/geonames/cities.json) (CC BY 4.0, see
[Attribution](#attribution)) and the [shadcn/ui](https://ui.shadcn.com/)
components in [`src/ui/kit/`](src/ui/kit/) (MIT).
