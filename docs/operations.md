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
until `yes` is typed:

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

It refuses an existing account that is not read-only. The data lives in
`scripts/demo/dataset.ts`, apart from the code that writes it
(`importDataset` in `src/adapters/supabase/maintenance.ts`), and is dated back
from the day it is seeded; reseed to bring it up to date.

**Known limitation:** nothing reseeds the demo on a schedule. Its dates stay
where the last seed put them, so it slowly goes stale: waiting times grow and
"Last 30 days" on the dashboard empties out. Run `seed-demo` again to refresh it.

In the demo every control looks and behaves as usual until it would write;
then nothing is sent and a popover says the demo is read-only. That popover
only explains: the refusal itself is the server's.

The Playwright setup creates the demo account (read-only, without data) from
the same `DEMO_ACCOUNT_*` variables, so they must be set for the app and the
tests alike, in `.env.local` locally.

## MCP server for an assistant

`/api/mcp` exposes the tracker to an AI assistant over MCP (Streamable
HTTP), deployed with the app. Four tools: the applications (optionally by company name), one application
whole (status history, documents sent), the documents with their versions,
and creating an application. Nothing updates or deletes.

Applications are read and created in one shape: the JSON format of
[application-json.md](application-json.md), checked by the same
schema as the form. Creating refuses a company the owner has applied to
before, archived applications included, and returns those instead.

The assistant signs in through Supabase's OAuth 2.1 server: it asks the user
on `/oauth/consent` and then holds an ordinary access token of theirs, so RLS
limits it to their rows. Days are read and written in the time zone the
user's browser last saved on the account; UTC until it has.

To connect one (clients are registered by hand):

1. In the Supabase dashboard, under **Authentication → OAuth Server**, enable
   the server and set the authorization path to `/oauth/consent`; the Site
   URL must be the deployed app's address. Locally `supabase/config.toml`
   does this.
2. Under **Authentication → OAuth Apps**, add a client with the assistant's
   redirect URI (claude.ai: `https://claude.ai/api/mcp/auth_callback`). Note
   the client id and secret, shown once.
3. In the assistant, add a custom connector with the URL
   `https://<app>/api/mcp` and that client id and secret.

## Setting up a Supabase project

`supabase/migrations/` creates everything inside the database: tables,
policies, functions, grants and the `documents` bucket with its storage
policies. Apply it with `npx supabase link --project-ref <ref>` and
`npx supabase db push`. What follows is project configuration that no
migration carries. `supabase/config.toml` sets some of it for the local stack
only; a hosted project ignores that file, so set each item in the dashboard.

1. **Data API.** Leave it enabled when creating the project. The migration
   grants the API roles explicitly, so the "expose new tables" choice does not
   matter.
2. **Site URL** (Authentication → URL Configuration): the deployed app's
   address. Auth sends a link there when its redirect is not allowed, and the
   OAuth server builds the consent page's address from it.
3. **Redirect URLs** (same page): `https://<app>/auth/callback?**`. The
   callback carries `redirectTo` in its query, and the `?**` is needed to match
   it; a link to an address not on the list silently goes to the Site URL
   instead. Add a preview deployment's address the same way if previews should
   sign in.
4. **New user sign-ups** (Authentication → Sign In / Providers, "Allow new
   users to sign up"). Requesting a magic link creates an account for an
   address that has none, so with sign-ups on, anyone who opens `/sign-in`
   gets an account. With them off, create the owner's account first (Users →
   Add user); an address without an account is then refused, and the
   sign-in page reports it as the service being unavailable.
5. **Email sending** (Authentication → Emails → SMTP Settings). Supabase's
   own sender delivers only to addresses of the organization's team members
   and only a few mails an hour. The owner's address must be a team member's,
   or set up a custom SMTP server.
6. **Email templates.** The default Magic Link and Confirm sign up templates
   work: their `{{ .ConfirmationURL }}` returns to the callback with a code. A
   changed template must keep that link.
7. **OAuth server and the assistant's client.** Steps 1 and 2 under
   [MCP server for an assistant](#mcp-server-for-an-assistant): enable the
   server, set the authorization path to `/oauth/consent`, keep dynamic client
   registration off, and register the client. A new project issues a new
   client id and secret, so update the assistant's connector with them.
8. **The deployment's environment.** `NEXT_PUBLIC_SUPABASE_URL` and
   `NEXT_PUBLIC_SUPABASE_ANON_KEY` from the project's API settings, and
   `DEMO_ACCOUNT_*`.
9. **The demo account.** Run `seed-demo` against the project, as described in
   [Read-only accounts and the demo](#read-only-accounts-and-the-demo).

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
