# PF Website

Public website and council dashboard for PF, built as one Next.js application
with Payload CMS and PostgreSQL.

- **Public website** (`/`): content managed by PF staff in the CMS. Pages are
  composed from predefined blocks, news posts are written in the admin panel.
- **Council dashboard** (`/council`): internal application where each council
  manages its own events, finances and members. PF finance and FAKU have their
  own review views.
- **CMS admin** (`/admin`): Payload admin panel for website content and
  technical administration.

Both areas share one database, one login and one deployment.

> Status: scaffolded from the Payload `website` template. The folder structure
> below is the target structure; see [Roadmap](#roadmap) for what is built.

## Tech stack

| Area | Technology |
|---|---|
| Framework | Next.js (App Router), TypeScript (strict) |
| CMS and data layer | Payload CMS (embedded in the Next.js app) |
| Database | PostgreSQL |
| UI | Tailwind CSS, shadcn/ui |
| Validation | Zod |
| Package manager | pnpm |

## Quick start

Requirements: Node.js (see the version range in the Payload docs), pnpm and
Docker (for local PostgreSQL).

```bash
git clone <repo-url> pf-website && cd pf-website
cp .env.example .env          # then fill in the values
docker-compose up -d          # local PostgreSQL
pnpm install
pnpm dev
```

Open `http://localhost:3000`. Go to `http://localhost:3000/admin` and follow the
on-screen instructions to create the first admin user.

### Environment variables

See `.env.example`. The important ones:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` / `POSTGRES_URL` | PostgreSQL connection string (use the name from `.env.example`) |
| `PAYLOAD_SECRET` | secret used to sign tokens, long random string |
| `PREVIEW_SECRET` | secret for draft and live preview |
| `NEXT_PUBLIC_SERVER_URL` | public URL of the app |

Never commit `.env`. Only variables prefixed with `NEXT_PUBLIC_` reach the
browser.

### Seed data

The admin dashboard has a "Seed database" button that fills the app with demo
pages and posts. **Seeding is destructive: it drops the current database.** Use
it only on a fresh local database, never on shared or production data.

## Architecture

One application (modular monolith) with two clearly separated areas.

```
PUBLIC WEBSITE                COUNCIL DASHBOARD            CONTENT EDITORS
(site/, CMS blocks)           (council/, hard-coded app)   (/admin)
       |                              |                         |
  read from Payload          Server Actions -> services    Payload admin
       |                              |                         |
       +--------------------- Payload (collections, auth, access) ---------+
                                      |
                              PostgreSQL + file storage
```

### What Payload does and what we write

| Payload provides | We write |
|---|---|
| Tables and migrations from collections | the data model (collections) |
| Authentication and users | roles and membership rules |
| Access control mechanism | the actual permission rules |
| File uploads, admin panel, REST API | dashboard pages and forms |
| Drafts, versions, live preview | blocks (design and fields) |
| | business logic (services) and integrations |

Payload Local API acts as the data access layer, so there is **no repository
layer** by default. Add one only for complex queries reused in several places.

### Data flow

```
Public page:      (site) page -> Payload -> PostgreSQL
Dashboard read:   page -> service -> Payload -> PostgreSQL
Dashboard write:  ui component -> Server Action -> service -> Payload -> PostgreSQL
Content editing:  /admin -> Payload -> PostgreSQL
```

- **Server Actions** are thin "controllers": get the current user, call a
  service, revalidate the page.
- **Services** hold the business rules and permission checks.
- Simple CRUD without business rules may go straight through Payload with
  access rules in place.

## Project structure

```
src/
├─ app/                              # Next.js routing only, keep files thin
│  ├─ (site)/                        # public website
│  │  ├─ [[...slug]]/page.tsx        # renders CMS pages from blocks
│  │  └─ posts/                      # news list and single post
│  ├─ (council)/council/             # dashboard
│  │  ├─ login/page.tsx
│  │  └─ (protected)/                # layout with session check and sidebar
│  │     ├─ events/  funding/  finance/  bookings/  members/
│  ├─ (payload)/                     # Payload admin and API (generated, do not edit)
│  └─ api/                           # only webhooks and external callers
│
├─ site/                             # public website code
│  ├─ blocks/<Block>/                # config.ts (Payload schema) + Component.tsx
│  ├─ components/                    # header, footer, layout
│  └─ RenderBlocks.tsx               # maps block type -> React component
│
├─ council/                          # dashboard code, split by feature
│  ├─ shared/ui/                     # components used by several features
│  ├─ shared/server/                 # requireUser, requireRole, membership checks
│  └─ <feature>/                     # funding, events, finance, members, bookings, email-requests
│     ├─ ui/                         # FRONTEND client components ('use client')
│     ├─ server/                     # BACKEND
│     │  ├─ <feature>.actions.ts     # Server Actions ('use server')
│     │  └─ <feature>.service.ts     # business rules ('server-only')
│     ├─ <feature>.schema.ts         # Zod schemas shared by form and server
│     └─ index.ts                    # public entry for other features
│
├─ collections/
│  ├─ content/                       # Pages, Posts, Media, Categories
│  └─ app/                           # Users, Councils, Memberships, Events, Funding...
├─ globals/                          # Header, Footer
├─ access/                           # reusable permission rules
├─ ui/                               # shadcn/ui, shared by site and council
├─ integrations/                     # bank, room booking system, email
├─ lib/                              # small helpers
├─ migrations/                       # database migrations, committed to git
└─ payload.config.ts
tests/                               # permissions (council A vs B), services
```

### Rules

1. `site/` and `council/` never import from each other. Shared code goes to
   `ui/` or `lib/`.
2. Inside a feature, `ui/` may import from `server/` only Server Actions (and
   types). `server/` never imports from `ui/`.
3. Server files start with `import 'server-only'` (actions use `'use server'`).
4. Features call each other only through their `index.ts`. It exports server
   functions and types only; export client components separately. No circular
   dependencies.
5. Each feature owns its collections and writes only to them.
6. Business logic lives in services, not in components, pages or actions.
7. Move code to a shared folder only when at least two features need it.
8. Create folders only when they are needed.

## Domain model

- PF has many **Councils**.
- A user can belong to several councils. **Roles belong to the membership**
  (user + council + roles), not to the user.
- Global roles (`admin`, `pf_finance`, `faku`) are set only by admins.
- Every council-owned record has a `council` relationship. **One council must
  never see another council's data.**
- Events are one shared collection: the dashboard creates them, the public
  calendar block shows published ones.

## Dashboard features

| Feature | Notes |
|---|---|
| Overview | summary for the user's council |
| Events | create and manage; registration through the app is optional |
| Our page | council edits its public page content (via CMS) |
| Account statement | view-only; councils never add or remove money |
| Expenses and reimbursements | request, receipts, approval by PF finance |
| Funding | councils apply for FAKU funding; FAKU reviews. Status flow with history |
| Invoices | records and approval |
| Bookings | planned integration with PF's room booking system |
| Members and roles | assign roles per council |
| Email requests | request a PF email address, handled manually at first |

## Working with CMS content

### Adding a block

1. Create `src/site/blocks/<Name>/config.ts` with the fields editors can fill.
2. Create `src/site/blocks/<Name>/Component.tsx` with the design.
3. Add the block to the `layout` field of the `pages` collection.
4. Map it in `src/site/RenderBlocks.tsx`.

Editors add, reorder and fill blocks; they do not change block design. Expose
choices (variant, background, alignment) as `select` fields only where the
design allows them. Keep blocks free of business logic.

### Rules for editors vs dashboard

- Website content (pages, posts, media, header, footer) is edited in `/admin`.
- Dashboard data (funding, expenses, members...) is edited only through the
  dashboard, so business rules cannot be bypassed. Restrict it in `access`.

## Security

- Check authentication and permissions **on the server**. Hiding things in the
  UI is not enough.
- Payload REST and GraphQL bypass services, so **every collection needs correct
  `access` rules**. Collections written only through services deny
  create/update/delete over the API.
- Payload Local API skips access rules by default. When reading on behalf of a
  user, pass `user` and `overrideAccess: false`. Where a service checks
  permissions itself, bypassing is fine.
- Never trust a `councilId` from the browser; verify the user's membership.
- Validate all input with Zod. Server Actions are public endpoints.
- Money-related changes need an audit trail and protection against double
  submission (transaction or conditional update).
- Tests must prove that council A cannot read or change council B's data.

## Database and migrations

We work **code-first**: the schema is defined by collections, never changed by
hand in the database.

```bash
# 1. edit a collection in src/collections
pnpm payload generate:types     # TypeScript types
pnpm payload migrate:create     # create a migration
# 2. review the generated SQL in src/migrations
pnpm payload migrate            # apply it
# 3. commit the migration
```

- Locally the Postgres adapter pushes schema changes automatically
  (`push: true`). Never point a push-enabled environment at shared or
  production data. For production and shared databases use `push: false` and
  migrations only.
- Renaming a field drops a column and creates a new one. Edit the migration to
  keep the data (e.g. `RENAME COLUMN`).
- Back up the database before running migrations in production.
- The template generated about 66 tables. Unused template collections and
  plugins (for example search or form builder, if unused) should be removed
  before the first production migration.

## Scripts

```bash
pnpm dev                        # development server
pnpm build                      # production build
pnpm start                      # serve the production build
pnpm lint                       # ESLint
pnpm payload generate:types     # regenerate payload-types.ts
pnpm payload migrate:create     # create a migration
pnpm payload migrate            # run pending migrations
```

Run `lint`, `tsc --noEmit` and tests in CI. Do not merge on red.

## Deployment

The app is a Node.js server plus PostgreSQL, deployed together (for example in
Docker on a VPS). Before deploying:

1. Make sure `pnpm build` succeeds.
2. Run `pnpm payload migrate` after the build and before `pnpm start`.
3. Store uploaded files in object storage (not on a local disk) if the app runs
   in containers.
4. Set all environment variables, including `PAYLOAD_SECRET`.

Hosting is not decided yet.

## Roadmap

1. Website with CMS, login, councils, members and roles
2. Events (without registration first)
3. Funding and reimbursements with approval
4. Account statements, registrations and bookings, once integrations are clear
