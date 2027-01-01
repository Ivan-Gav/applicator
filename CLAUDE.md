# Applicator

Job application tracker. Personal project with two goals of equal weight: a working
tool the author uses daily, and a portfolio artifact demonstrating engineering
quality. Code quality, test coverage and CI hygiene are the point, not a nice-to-have.

## Stack

- Next.js (App Router) + TypeScript, strict mode
- Tailwind + shadcn/ui
- Supabase (Postgres, Auth, Storage) — accessed only through adapters, see below
- Vitest + React Testing Library + MSW — unit
- Playwright — E2E, `@axe-core/playwright`
- ESLint for rules, Biome for formatting
- GitHub Actions, deploy to Vercel

Always verify package versions before installing (`npm view <pkg> version`).
Do not assume versions from memory.

## Architecture: ports and adapters

The browser never talks to Supabase directly. Data flows:

```
UI  →  route handlers / server actions  →  repository interface  →  adapter  →  Supabase
```

The adapter depends on the interface, never the reverse. The domain layer must
remain free of any knowledge about how data is stored.

### Directory layout

Vocabulary is hexagonal throughout. Do not introduce FSD terms (`entities`,
`features`, `widgets`, `shared`) — mixing the two vocabularies is what this
layout exists to avoid.

```
src/
  domain/                  the core: knows nothing about Next.js or Supabase
    application/           grouped by entity, not by file kind
      model.ts             Application, ApplicationStatus
      schema.ts            zod schemas
      rules.ts             pure functions: status transitions, calculations
      repository.ts        interface ApplicationRepository
    document/
    user/
    city/                  the reference list: search
    source/                source suggestions
    dataset/               data the maintenance script imports

  adapters/                the outside world
    supabase/              the ONLY place allowed to import the Supabase SDK
      client.ts
      application.repository.ts
      application.mapper.ts
      document.storage.ts  implements the domain's DocumentStorage
      maintenance.ts       service role; for scripts/maintenance.mts only
    geonames/              the city list extract

  app/                     Next.js routing, route handlers, server actions
    auth/_utils/           non-route code of a segment: a private folder (`_`),
                           which Next.js keeps out of routing

  ui/                      everything React
    kit/                   shadcn primitives (configure the shadcn alias to @/ui/kit)
    applications/
    dashboard/             its screen is in app/, see docs/guidelines/react.md, rule 23

  lib/                     domain-free utilities: date formatting, cn()

  test/                    in-memory repositories, fixtures
```

A function belongs in `domain/` the moment it knows what an application is.
`formatDate` stays in `lib/`; `countDaysWithoutResponse(application)` moves to
`domain/application/rules.ts`.

### Hard rules

1. `@supabase/*` may be imported **only** inside `src/adapters/supabase/`.
   Enforced by ESLint `no-restricted-imports`. Never weaken or disable this rule.
2. Every adapter has a mapper converting storage shape to domain shape. Domain
   types never contain `snake_case` fields, `created_at`, or other storage artifacts.
3. Repository methods are named in domain language (`findRejectedSince`), never in
   query language (`executeQuery`, `selectWhere`).
4. Interfaces live in the domain layer. Implementations live in adapters.
5. Business logic goes in pure functions under `domain/`, not inside React
   components and not inside adapters. Anything that would survive a full stack
   rewrite belongs there.

Do not introduce a DI container, use-case classes, aggregates or domain events.
The domain is small; keep the structure proportional to it.

### Authentication

Users sign in by passwordless magic link (PKCE). Visitors enter the demo account
through `enterDemo`, a server action that signs in with its password. There is no
Supabase browser client: requesting a link is a server action, the callback is a
route handler, sign-out is a server action. The browser itself reaches Supabase
only by the emailed link, the signed link of a file download, and an
assistant's OAuth flow.

1. **Pages are protected by placement inside the `(protected)` route group.**
   Its layout calls `requireUser()` once; pages carry no check of their own. A
   page that needs the user *reads* it with `getCurrentUser()` (cached per request,
   so layout and page share one call); the layout *decides* on access. The
   mirror is the `(guest)` group (sign-in), whose layout calls
   `requireAnonymous()`. `/auth/callback` stays outside both: it must also run
   when a session already exists.
2. **Every route handler and server action begins with `requireUser()`**, since
   no layout runs for them: they are independent HTTP entry points. An action
   that changes data begins with `requireWriter()`, which also refuses read-only
   accounts. The only exceptions are the sign-in entry points
   (`requestMagicLink`, `enterDemo` and `/auth/callback`), which exist to create a session; `/api/mcp`, which
   checks a bearer token instead (see MCP server); `POST /api/document-files`,
   which checks an upload token (same section); and the OAuth metadata at
   `/.well-known/oauth-protected-resource`, public by standard.
3. **The proxy handles token refresh only** and is never an authorisation
   check. It keeps no list of public or protected paths and never redirects: a
   request without a session passes through, and the layout or `requireUser()`
   redirects it. When Supabase refuses to renew a session, the proxy tags the
   request (`SIGN_IN_REASON_HEADER`) so `requireUser()` can tell the user why. It
   also records the requested path (`REQUESTED_PATH_HEADER`), which layouts
   cannot read otherwise.
4. **`redirectTo` is untrusted everywhere.** It carries the destination
   through sign-in, and every place that reads it passes it through
   `toSameSitePath()` (`src/lib/same-site-path.ts`), including the callback,
   where it returns from an email round trip.
5. **RLS in the database is the last line of defence.** Every query runs with
   the user's access token through the request-bound server client; policies in
   the migrations isolate users even if a check is forgotten.

**The landing page deliberately has no link to the sign-in page.** The owner
opens `/sign-in` directly. Do not add one.

`requireUser()` and `getCurrentUser()` (`src/app/auth/_utils/`) call `getUser()`, which
verifies the token with Supabase. Never use `getSession()` for identity on the
server: it decodes the cookie without verifying the signature, and a cookie can
be forged. (The proxy calls it so the SDK decides when to refresh, and checks
the result for presence only; the comment there explains why.)

An unreachable Supabase is not a signed-out user. `authenticate()` reports it
as `Unavailable`, `requireUser()` throws `AuthUnavailableError`, and
`app/error.tsx` recognises it by its digest. Session cookies are never cleared
because of a network error.

Deliberate exception to ports and adapters: auth is **not** behind a repository
interface. It is genuinely coupled to the framework's request lifecycle (cookies,
redirects), and a port would be ceremony without benefit. Do not "fix" this.
`src/adapters/supabase/auth.ts` is the whole surface for the browser, and
`bearer-session.ts` and `upload-permission.ts` for a bearer token.

The service role key is read only by `src/adapters/supabase/service-role.client.ts`,
which only `e2e/` and `src/adapters/supabase/maintenance.ts` import; only
`scripts/` may import `maintenance.ts` (ESLint `no-restricted-imports`). It
bypasses RLS and must never serve a user request or ship in the deployed app.

### MCP server

`/api/mcp` is another entry point into the same core, for an AI assistant:
an MCP server over Streamable HTTP, deployed with the app. It is stateless
(no MCP session, JSON answers, POST only) and writes no SQL; the tools
(`src/app/api/mcp/_utils/`) use the same repositories as the pages.

Its access tokens come from **Supabase's OAuth 2.1 server**: the assistant
finds it through `/.well-known/oauth-protected-resource` (RFC 9728), the
user decides on `/oauth/consent` (in `(protected)`; allow and deny are a
server action, refused to read-only accounts), and Supabase issues an
ordinary user token. `resolveBearerSession()` verifies it with `getUser()` and
queries with it, so RLS applies as for the web app. Clients are **registered
by hand** in the Supabase dashboard; dynamic registration stays off.

Days in the tools are read and written in the zone saved on the account
(`user_metadata`, see Dates), UTC until one is.

Its tools return applications in one shape, the JSON format
(`ApplicationJson`, `docs/application-json.md`), and creating takes that same
shape, read by `readApplicationObject` and checked by `createApplicationSchema`
like the form. Creating refuses a company already applied to
(`findApplicationsToCompany`). No tool updates or deletes.

The format carries the job description (`jobDescription`):
`create_application` accepts it and `get_application` returns it.
**`list_applications` never returns it**, nor does any other tool, and it answers a page at a time
(`APPLICATIONS_PER_PAGE`) with the total and a cursor, the id of the last
application shown, so a walk is not shifted by applications created meanwhile.

**`attach_document` is the only tool that links a document to an application**,
a newly uploaded one included. It adds one version
(`ApplicationRepository.attachVersion`, atomic because tools are called in
parallel) and refuses another version of a document already attached.

**A file travels over plain HTTP, not in a tool call.** `request_document_upload`
fixes the new document's type, title and language and returns this app's
`/api/document-files` with a single-use token (ten minutes, set by the
`upload_permission` table); the assistant posts the file with the token in the
`Authorization` header. The address is never the storage provider's. The
request runs the browser's upload path (`src/domain/document/upload.ts`), knows
nothing about applications, and offers no new version of an existing document.

The request has no session of its own, and the service role must not serve it.
So the permission keeps the caller's access token, encrypted with a key derived
from the upload token, of which only a hash is stored.
`redeemUploadPermission()` takes the row out (`redeem_upload_permission`, the one
security definer function, callable without a session), decrypts the access
token and acts with it, so RLS applies.

### Deliberately denormalised

Company, source and contact are plain text columns on `application`, not
tables. Recurrence is real but rare; for the source, suggestions from known
job boards (`knownSources`) and the user's own distinct values
(`ApplicationRepository.listDistinctValues`) cover it without lookup UI, duplicate
merging or joins on every read. Do not reintroduce lookup tables for them.

### Documents and their files

A `document` is an identity (type, title, language); a `document_version`
is one file, whose file type is its `format`. **Versions are immutable**: no
update policy on the table or on the storage objects, no "replace file"
action, and no deleting a single version. A revision is a new version, and
the newest version is always the current one.

An application links to a **version**, not a document (`application_document`):
which version was sent is the point. A document is attached to an application
once; changing the version sent changes that link. The version is stored
explicitly, and nothing moves a link to a newer version. Attachments are form
state, written with the other fields by the form's save button, and only when
changed there: an assistant may have attached a document meanwhile.
**A document with an attached version cannot be deleted**: the foreign key to
`document_version` restricts, and the documents page explains the refusal
instead of confirming. Archived and closed applications count.

Files go through the `DocumentStorage` port (`src/domain/document/storage.ts`).
The database stores an opaque key (`<user id>/<random id>`, never the uploaded
name, never a URL). The browser fetches a file only through
`/api/document-files/[versionId]`, which checks the user and then does what the
adapter delivers: to save, a redirect to a 60-second signed link that names the
file; to open (`?open`, formats with `canOpenInBrowser`), the bytes, served
inline under the original name with `nosniff`. Storage
policies on `storage.objects` are separate from table RLS and are tested in
pgTAP like it.

Upload stores the file, then the row, and removes the file again only once it
has checked that no row names it: a failed write may have been stored. Deletion deletes the row, then the file,
retrying the file once. A file left behind by a failed storage call, or by a
user deleted outside the script, is cleared by hand with
`npm run maintenance` (`docs/operations.md`). There is deliberately no scheduled sweep and
no cron route; do not add one.

### Cities

**The database is the only source of truth.** `city` and `country` are plain
text, stored exactly as sent. Nothing rewrites them to match a reference list.

A GeoNames extract (`src/adapters/geonames/cities.json`, written by hand with
`npm run data:cities`, never in the build) only helps:

- **Suggestions while typing.** The city field searches `/api/cities`; the
  browser never receives the extract. Picking a suggestion fills in city and
  country; any text is accepted either way.
- **Wider list search.** `matchesAlternateName` lets "мюнхен" find a city
  stored as "Munich", only when the stored city is the list's canonical name in
  a country the list knows, and only one city there has that name. It reads,
  never writes.

The list's city filter offers the cities stored in the user's own applications,
spellings differing only in case or accents counted as one; the country filter
follows the same rule. Different names for one place ("Munich", "München")
stay apart. Do not reintroduce resolving a stored city against the list: that
made two sources of truth. GeoNames is CC BY 4.0, credited in the footer.

### Job description

`application.job_description` is markdown from the open web, stored exactly as
typed or pasted (blank becomes null; its length is checked by the schema only).
**Safety lives in the display, never in the stored text.**
`JobDescriptionMarkdown` renders an allowlist of elements without `rehype-raw`,
so raw HTML shows as text; a link becomes its text and an image is dropped, so
nothing in it can run code or make the browser fetch anything. The same holds
for any writer, the demo seed and assistants included. Do not add `rehype-raw`,
links or images. The JSON format carries it, so it can be pasted into the
form, imported and written by an assistant; of the MCP tools only
`get_application` returns it (see MCP server). The reader takes text of any
length as given and the schema checks it, so an overlong paste fills the field
and is refused on saving, where it can be shortened.

### Status history

`application.status` holds the current status. A trigger on `application`
journals it into `status_event`: one row after insert, one after each update
that changes it, inside the same transaction and carrying the row's `user_id`
so RLS covers the journal. Code writes `status` only; it never inserts into
`status_event` itself.

**Any status may follow any status.** Nothing refuses a status change: not
the domain, not the server action, not the database. Real processes break any
fixed path (an offer after a rejection, an offer without an interview, a
recruiter skipping stages), correcting a mis-click is itself a transition, and
the record has one user with no one else's mistakes to guard against. Do not
reintroduce a restriction.

**Every status but `draft` and `withdrawn` requires an applied date**
(`isAppliedDateRequired`; a draft can be withdrawn without ever being sent):
`createApplicationSchema` refuses a new application without one, and a status
change sets a missing one to its own instant.

An application **waits** in `applied`, `screening`, `assignment` and
`interview` only (`waitingStatuses`), on the list and the dashboard alike. A
draft was never sent, an offer is an answer, the rest is closed. An archived
application never waits; its list shows days since contact instead.

What remains is a suggestion: `isLikelyTransition` and `getLikelyNextStatuses` in
`src/domain/application/rules.ts` say which moves usually come next, and the
status menu lists those first. That knowledge stays in the domain; the trigger
only journals what happened and the CHECKs only list the values.

**`assignment` is a take-home task**, recorded by the status alone and dated
by the status history. The `interview` table records conversations; an
assignment is not one, so it is neither an interview `format` nor a `kind`.

### Actions on several applications

The list can change the status of, archive, restore or delete the selected
applications. Each is handled on its own (`settleEach`): one that fails leaves
the others done, and the action returns the ids that succeeded
(`BulkOutcome`). One call takes up to `MAX_BULK_APPLICATIONS`; the browser
splits a larger selection into batches. An application already in the chosen
status is left as it is, unless another round of a repeating status is asked for
(`isStatusChange`).

### Dashboard

Its figures are computed in `src/domain/application/dashboard.ts` and count two
different things over the chosen period:

- **The summary and the chart count events by their own day**, whenever the
  application was sent: a rejection this week counts this week.
- **First response, response rate and the breakdowns count applications sent in
  the period**, whenever the answer came.

A draft still not sent counts in the summary only, by the day it was created.
"Waiting now" ignores the period.

### Dates and time zones

One rule for every date: it is an **instant** (`timestamptz` in the database,
`Date` in the domain), stored in UTC and shown in the viewer's time zone.

- **Input.** A day picked in a form becomes the start of that day in the
  browser's time zone, converted in the browser (`getStartOfLocalDay`). The server
  never interprets a bare `YYYY-MM-DD`; the schema accepts only a `Date`.
- **Display.** Pages render on the server, which cannot see the browser's
  zone. `TimeZoneSync` (in the root layout) reports it in the `tz` cookie and
  refreshes the page when it changes; `readRequestTimeZone()` reads it and dates
  are formatted with `formatDay(instant, timeZone)`. Until the cookie exists
  (a browser's very first page), dates render in UTC.
- **Without a browser.** `TimeZoneSave` (in the protected layout) saves the
  browser's zone in the account's `user_metadata` when it differs, so the MCP
  tools read and write days in the zone of the browser last used
  (`getStartOfDayIn`, `toIsoDay`). Read-only accounts save nothing.

**Trade-off, accepted deliberately:** a day entered by hand is pinned to the
zone it was entered in. "1 September" entered in Berlin is 31 August 22:00 UTC,
and a viewer in New York sees 31 August. Moving or travelling west shifts such
dates back by a day; travelling east never does. The alternative, a separate
calendar-day type (Postgres `date`), would split dates into two kinds with
different rules, while transitions record real instants anyway.

## No magic strings

- **Routes and our query parameters** live in `src/app/routes.ts`. Build URLs
  with its helpers (`buildSignInPath({ reason })`), never by hand.
- **Values with meaning** (failure reasons, request statuses) are `as const`
  objects in the domain, with a same-named type:
  `SignInFailureReason.LinkExpired`, not `"link_expired"`.
- **Supabase's own vocabulary** (callback parameters, error codes, cookie names)
  lives in `src/adapters/supabase/auth.constants.ts`, and only adapters read it.
- **Every user-facing string** lives in `src/ui/messages.ts`, grouped by screen.
  The domain carries no display text. A future translation catalogue starts from this file.
- Tests read texts, routes and codes from the same places, so a wording change
  touches exactly one file.

Literals stay where they are standard vocabulary rather than ours: HTTP header
names, arguments typed by an SDK union (`scope: "local"`), DOM ids, and the
proxy matcher, which Next.js requires as a static literal.

## Naming conventions

- Use `type` everywhere. Reserve `interface` for repository contracts only — the
  keyword itself signals a system boundary.
- No `I` or `T` prefixes. `ApplicationRepository`, not `IApplicationRepository`.
- Distinguish by role suffix, not by declaration syntax:
  `Application` (domain) / `ApplicationRow` (DB shape) / `ApplicationJson` (API shape) /
  `ApplicationRecord` (MCP shape) / `ApplicationProps` (component props).
- Implementations name what makes them different: `SupabaseApplicationRepository`,
  `InMemoryApplicationRepository`.

## Code style guidelines

All code follows these two guides; they are part of these instructions.
Functions are named with a verb that says what they do (`formatDay`, not `day`).

- Naming: @docs/guidelines/naming.md
- React: @docs/guidelines/react.md

## Testing

- Pure domain logic and mappers: Vitest, no mocks, no DB.
- Components: React Testing Library, query by role and accessible name, never by
  test id unless there is no alternative.
- API boundaries in tests: MSW.
- Repositories in unit tests: substitute an in-memory implementation of the interface.
- E2E: Playwright with `storageState` for auth. `seed.sql` is deliberately empty: each test
  stores the data it needs (`e2e/support/`).
- **E2E is for what breaks at the seams**: cookies arriving, redirects
  happening, data surviving a reload. Everything else belongs in faster tests
  one level down. Needing a server is not needing a browser: a route handler
  is a function from a request to a response, so call `GET`/`POST` with a
  constructed `Request` and assert on the response. Fake Supabase at the
  network with MSW, so the adapter and the SDK still run and every shape
  matches what the real client produces.
- **Against production** (`npm run e2e:production`) only tests tagged
  `@production-safe` run: they write nothing and need no account of their own.
- Every new feature ships with tests in the same commit. Do not defer tests.

## Git

**Never perform git operations autonomously.** Do not create or delete branches,
do not stage, do not commit, do not push, do not rebase, do not stash.
Report what changed and let the author handle version control.
This applies even when a task seems to imply a commit.

## Working style

- One task at a time. Do not scaffold unrelated features because they seem next.
- When a decision is ambiguous, ask instead of guessing.
- Explain non-obvious choices briefly — the author is reviewing everything to learn,
  not just accepting output.
- No placeholder or mock data left in source files.
- Comments state only the minimal current fact the code cannot show: a
  constraint, a contract or an external quirk. No restating the code, no
  history, no argued motives.
