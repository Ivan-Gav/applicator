# Operating Applicator

## Document files

Uploaded files live in the private `documents` storage bucket, under
`<user id>/<random id>`; the database holds that key, never a URL. The browser
gets a file only through `/api/document-files/<version id>`, which checks the
session. To save a file it redirects to a signed link valid for a minute; to
open one (`?open`: PDF, text and images) it passes the bytes on itself, so the
browser shows the file under its original name. Accepted: PDF, DOC,
DOCX, ODT, RTF, TXT, PNG, JPEG and WebP, up to 4 MiB each (Vercel refuses
request bodies over 4.5 MB, and uploads pass through the app).

Deleting a document deletes its rows first, then its files, retrying the files
once. **If both attempts fail, the files stay in storage** with nothing naming
them; the server log lists their keys. Nothing removes them automatically.
Deleting a user in the database likewise leaves their files behind.

Both are cleared by hand with the maintenance script. It needs
`SUPABASE_SERVICE_ROLE_KEY`, runs on a developer's machine only and is never
deployed. It acts on the project in `NEXT_PUBLIC_SUPABASE_URL`, from the
environment or `.env.local`, prints what it would remove, and removes nothing
until `yes` is typed. Before that, when the target is not the local stack, it
names the project and goes on only once its reference is typed:

```bash
npm run maintenance -- remove-unreferenced-files  # files no document version names, older than an hour
npm run maintenance -- delete-user <email>        # the user's files, then the user and all their rows
```

Delete users with the script, not from the Supabase dashboard: the dashboard
deletes the rows but cannot reach the files.

## Read-only accounts and the demo

An account whose Supabase `app_metadata` holds `"read_only": true` can read
everything it owns and change nothing: the database policies refuse its
writes, and every server action that writes refuses it first with
`ReadOnlyAccountError`. Only the service role can set the flag; the app never
does. It travels in the access token, so a change takes effect at the next
token refresh, up to an hour later.

The demo account is one such account. The deployed app signs visitors in to it
on the server with `DEMO_ACCOUNT_EMAIL` and `DEMO_ACCOUNT_PASSWORD` (see
`.env.example`); the service role key is not needed there and must not be set.
The maintenance script creates the account and fills it with invented data,
replacing what it holds:

```bash
npm run maintenance -- seed-demo   # needs DEMO_ACCOUNT_* and SUPABASE_SERVICE_ROLE_KEY
```

For a hosted project, keep its URL, service role key and `DEMO_ACCOUNT_*` in
a file of their own (`.env.hosted`, ignored by git) and pass it to Node; its
values take precedence over `.env.local`, which fills in any it lacks. The
password must be the deployment's own, or the demo button cannot sign in:

```bash
npx tsx --env-file=.env.hosted scripts/maintenance.mts seed-demo
```

It refuses an existing account that is not read-only. The data lives in
`scripts/demo/dataset.ts`, apart from the code that writes it
(`importDataset` in `src/adapters/supabase/maintenance.ts`), and is dated back
from the day it is seeded; reseed to bring it up to date.

**Known limitation:** nothing reseeds the demo on a schedule. Its dates stay
where the last seed put them, so it slowly goes stale: waiting times grow and
"This week" and "This month" on the dashboard empty out. Run `seed-demo` again
to refresh it.

In the demo every control looks and behaves as usual until it would write;
then nothing is sent and a popover says the demo is read-only. That popover
only explains: the refusal itself is the server's.

The Playwright setup creates the demo account (read-only, without data) from
the same `DEMO_ACCOUNT_*` variables, so they must be set for the app and the
tests alike, in `.env.local` locally.

## Importing applications

The maintenance script loads applications from a file into an account:

```bash
npm run maintenance -- import-applications <email> <file>
```

The file is an array of applications in the [JSON format](application-json.md),
each with a `statusHistory` of `{ "status", "at" }`, oldest first, `at` an
ISO 8601 instant in UTC. Each record is checked by the same schema as the
form, and every refused record is listed, with what is wrong, before
anything is written; the valid ones are imported after `yes` is typed.

Each step of the history becomes a status event, and the first step dates
the applied day. A record without history is recorded at the moment of the
import. When the history ends before the record's own `status`, that status
is dated 14 days after the first step: an estimate, counted in the output.

The account is created when there is none and signs in by magic link; a
read-only account is refused. **The import replaces, never adds: it deletes
every application the account holds**, with its history and attachments, and
documents stay. The production account is in real use: an import there
destroys everything recorded since the last one.

## Loading job descriptions

The maintenance script writes job descriptions collected by hand into
applications that already exist:

```bash
npx tsx --env-file=.env.hosted scripts/maintenance.mts load-descriptions <email> <file> --dry-run
npx tsx --env-file=.env.hosted scripts/maintenance.mts load-descriptions <email> <file>
```

The file is an array with one entry per application:
`{ "id", "company", "appliedAt", "result", "markdown" }`. `result` is
`collected`, `gone`, `blocked` or `empty`; only `collected` entries carry text
and only they are written. The others leave their application untouched.

Every entry is checked before anything is written, and one problem refuses the
whole file: an id the account does not hold or the file repeats, a `collected`
entry without text, any other entry with text, a text over the form's limit, or
one with a character the database cannot store (NUL, half of a surrogate pair).
`company` only names an entry in the output; `appliedAt` is not read.

`--dry-run` ends after the report. Without it the same report comes first, and
the descriptions are written after `yes` is typed, replacing any already there,
edits made in the app included. The writes are not one transaction: if one
fails, the run stops and says how many were written. Running the same file
again is safe and completes it.

## MCP server for an assistant

`/api/mcp` exposes the tracker to an AI assistant over MCP (Streamable
HTTP), deployed with the app. Six tools: the applications (optionally by
company name, 50 to an answer, without job descriptions), one application whole
(job description, status history, documents sent), the documents with their
versions, creating an application, asking for permission to upload a document,
and attaching a document version to an application. Nothing updates or deletes.

Applications are read and created in one shape: the JSON format of
[application-json.md](application-json.md), checked by the same
schema as the form. Creating refuses a company the owner has applied to
before, archived applications included, and returns those instead.

The assistant signs in through Supabase's OAuth 2.1 server: it asks the user
on `/oauth/consent` and then holds an ordinary access token of theirs, so RLS
limits it to their rows. Days are read and written in the time zone the
user's browser last saved on the account; UTC until it has.

A file is not sent through a tool call. The assistant asks for permission,
naming the document's type, title and language, and gets this app's
`/api/document-files` and a token; it then posts the file there as
`multipart/form-data` (field `file`) with the token in the `Authorization`
header, and attaches the version the answer names.

- The token works for one request, whatever its outcome, and for ten minutes.
  It stops working sooner if the access token it was issued under expires first;
  the `expiresAt` the assistant gets is the earlier of the two.
- A token never used stops working when it expires. Its row, which holds no
  readable secret, is deleted when the same user next asks for a permission.
- A file over 4 MiB is refused with `413` and `"refusal": "too_large"`. A request
  over 4.5 MB never reaches the app: Vercel answers `413`
  `FUNCTION_PAYLOAD_TOO_LARGE` itself.
- The assistant's sandbox must be allowed to reach the app's domain. Where its
  network access is limited to a list, add the domain there.

To connect one (clients are registered by hand):

1. Enable the server with the authorization path `/oauth/consent` and dynamic
   registration off. `[auth.oauth_server]` in `supabase/config.toml` does this
   locally and, by `config push`, on a hosted project (see
   [Setting up a Supabase project](#setting-up-a-supabase-project)); the Site
   URL must be the deployed app's address.
2. In the Supabase dashboard, under **Authentication → OAuth Apps**, add a client with the assistant's
   redirect URI (claude.ai: `https://claude.ai/api/mcp/auth_callback`). Note
   the client id and secret, shown once.
3. In the assistant, add a custom connector with the URL
   `https://<app>/api/mcp` and that client id and secret.

## Setting up a Supabase project

`supabase/migrations/` creates everything inside the database: tables,
policies, functions, grants and the `documents` bucket with its storage
policies. Apply it with:

```bash
npx supabase link <ref>
npx supabase db push --remote
```

Without `--remote`, `db push` applies to the local stack. Every command that
changes a hosted project asks first and defaults to no; an unattended run
needs `--yes`.

The rest is project configuration that no migration carries. Part of it is
pushed from `supabase/config.toml`, part is set by hand.

### Pushed from `config.toml`

`npx supabase config push` sends `[api]`, `[auth]` (with
`[auth.oauth_server]` and email templates) and `[storage]` to the linked
project; settings the file does not declare keep their hosted values. The top
level of the file holds the local stack's values, so the hosted project's own
go in a `[remotes.<name>]` block matched by its ref, which overrides them for
that project only:

```toml
[remotes.production]
project_id = "<ref>"

[remotes.production.auth]
site_url = "https://<app>"
additional_redirect_urls = ["https://<app>/auth/callback?**"]
enable_signup = false
```

```bash
npx supabase config validate
npx supabase config diff --remote
npx supabase config push --remote
```

Read the diff before pushing: every value it lists replaces the hosted one, and
a local value that should not reach the hosted project goes into the block.

1. **Site URL** (`site_url`): the deployed app's address. Auth sends a link
   there when its redirect is not allowed, and the OAuth server builds the
   consent page's address from it.
2. **Redirect URLs** (`additional_redirect_urls`):
   `https://<app>/auth/callback?**`. The callback carries `redirectTo` in its
   query, and the `?**` is needed to match it; a link to an address not on the
   list silently goes to the Site URL instead.
3. **New user sign-ups** (`enable_signup`). Requesting a magic link creates an
   account for an address that has none, so with sign-ups on, anyone who
   opens `/sign-in` gets an account. The top level turns them on for the local
   stack; a block without the key turns them on in the hosted project as well.
   With them off, create the owner's account first (Users → Add user). Supabase
   then refuses an address without an account (`signup_disabled`), and the
   sign-in page answers exactly as for one with an account: if an account
   exists, a link is on its way. A real failure is still reported on the page
   as sign-in being unavailable, and logged (`Supabase refused a sign-in
   link: …`) in the function logs, without the address. A per-address wait
   between links is answered the same way too, since only an address with an
   account can reach it. When the project's hourly email quota is spent, the
   page still says a link is on its way, and the log says `Supabase sends no
   more email for now`.
4. **OAuth server** (`[auth.oauth_server]`): enabled, authorization path
   `/oauth/consent`, dynamic client registration off. The top level already
   holds these values.
5. **Email templates.** The file declares none, so the hosted defaults stay.
   The default Magic Link and Confirm sign up templates work: their
   `{{ .ConfirmationURL }}` returns to the callback with a code. A changed
   template must keep that link.

### Set by hand

1. **Data API.** Leave it enabled when creating the project. The migration
   grants the API roles explicitly, so the "expose new tables" choice does not
   matter.
2. **Email sending** (Authentication → Emails → SMTP Settings). Supabase's
   own sender delivers only to addresses of the organization's team members
   and only a few mails an hour. The owner's address must be a team member's,
   or set up a custom SMTP server.
3. **The assistant's client.** Step 2 under
   [MCP server for an assistant](#mcp-server-for-an-assistant): no
   configuration file registers one. A new project issues a new client id and
   secret, so update the assistant's connector with them.
4. **The deployment's environment.** `NEXT_PUBLIC_SUPABASE_URL` and
   `NEXT_PUBLIC_SUPABASE_ANON_KEY` from the project's API settings, and
   `DEMO_ACCOUNT_*`.
5. **The demo account.** Run `seed-demo` against the project, as described in
   [Read-only accounts and the demo](#read-only-accounts-and-the-demo).

## Releasing a change

Merging a pull request into `main` releases it: Vercel deploys `main` to
production at once, and no other branch (`vercel.json`).

A ruleset on `main` in GitHub refuses direct pushes and allows a merge only
when the `Quality` and `E2E` checks are green and the branch contains the
current `main`. The checks run on pull requests only; nothing runs again after
the merge.

1. Push `dev` and open a pull request to `main`.
2. **If the pull request adds a migration, apply it to the hosted project
   before merging**, once the checks are green: `npx supabase db push --remote`
   (see [Setting up a Supabase project](#setting-up-a-supabase-project)). Until
   the deployment finishes, the previous version of the app runs on the new
   schema, so a migration must not remove or rename anything that version uses.
   Leave auto-merge off for such a pull request: it does not wait for this step.
3. Merge with a merge commit. After a squash or a rebase the next step fails.
4. On `dev`, run `git pull --ff-only origin main`. The merge commit reaches the
   remote `dev` with the next push.

The Node version is set in two places, to be changed together: `.nvmrc` for
development and the checks, `engines` in `package.json` for Vercel, where it
overrides the project setting.

## Checking production

```bash
npm run e2e:production
```

runs the end-to-end tests tagged `@production-safe` against
https://applicator.online (`playwright.production.config.ts`): those that
write nothing and need no account of their own. That is the public pages'
accessibility and width checks, the redirects for a missing, forged or
expired session, and a visit to the demo, which needs it seeded. It reads no
`.env.local`, starts no server and has no setup project. The rest of the
suite creates users and data through the service role, which production
neither has for tests nor should receive.

## Signing in locally

Sign-in is passwordless: enter an email address on `/sign-in` and open the link
from the mail. Locally nothing leaves the machine; the mail lands in Mailpit at
http://127.0.0.1:54324. Links work once and expire after an hour
(`otp_expiry` in `supabase/config.toml`). Open the link in the same browser
that requested it, otherwise the PKCE verifier cookie is missing.

The Playwright suite never reads a mailbox. Its setup project mints a link
through the Supabase admin API with `SUPABASE_SERVICE_ROLE_KEY` (already in
`.env.example` for the local stack) and stores the resulting session for the
specs that only need to be signed in.
