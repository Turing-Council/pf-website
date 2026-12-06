# Claude Code

This project uses the Payload CMS skill at `.claude/skills/payload/`.
Start with `.claude/skills/payload/SKILL.md` for a quick reference, then see `.claude/skills/payload/reference/` for detailed docs.

# Project: PF Website and Council Dashboard

You are helping build a web application for PF, an association with several
councils under it. PF currently runs its public site (pf.dk) on WordPress and
wants a redesign that keeps content editable by PF staff, plus an internal
dashboard for councils. Everything lives in ONE Next.js application with two
clearly separated areas:

1. **Public website (`site/`)**: content managed in the CMS. PF staff create
   pages by composing predefined blocks, write news posts and edit media
   without a developer. Developers design the blocks.
2. **Council dashboard (`council/`)**: a hard-coded, logged-in application
   (under `/council`). Each council manages its own events, finances and
   members. PF finance and FAKU have their own review views. Editors cannot
   change the dashboard layout; it is regular application code.

The two areas share data (events, councils, members) and one login.

## Tech stack
- Next.js (App Router), TypeScript in strict mode
- Payload CMS embedded in the Next.js app, PostgreSQL
- shadcn/ui for UI, Zod for validation
- One application, one deployment (modular monolith). No separate backend yet.

## Architecture
- Payload owns the data model (collections), migrations, authentication, file
  uploads, the admin panel (`/admin`) and the auto-generated REST API. Payload
  Local API is the data access layer. Do NOT add a repository layer on top of
  it unless a query is complex or reused in several places.
- Business logic lives in services. Server Actions are thin entry points
  ("controllers"): get the current user, call a service, revalidate the page.
- Simple CRUD without business rules may go straight through Payload with
  access rules in place. Anything with rules, multiple steps or external
  systems goes through a service.
- Public pages read content directly from Payload. Dashboard pages call
  services.
- Public site content is edited in Payload admin. Dashboard data (funding,
  expenses, members...) must NOT be edited in Payload admin; restrict that
  with `access` rules so business rules cannot be bypassed.

## Folder structure
```
src/
  app/                       routing only, keep files thin
    (site)/                  public website; [[...slug]]/page.tsx renders CMS pages from blocks
    (council)/council/       dashboard routes (login, then (protected)/ with session check)
    (payload)/               admin + REST API, generated, do not edit
    api/                     only webhooks / external callers
  site/                      public website code
    blocks/<Block>/          config.ts (Payload schema) + Component.tsx (React)
    components/              header, footer, layout
    RenderBlocks.tsx         maps block type -> component
  council/                   dashboard code, split by feature
    shared/ui/               components used by several features
    shared/server/           requireUser, requireRole, membership checks
    <feature>/               funding, events, finance, members, bookings, email-requests
      ui/                    FRONTEND client components ('use client')
      server/                BACKEND: <feature>.actions.ts ('use server'),
                             <feature>.service.ts ('server-only')
      <feature>.schema.ts    Zod schemas shared by form and server (no DB, no secrets)
      index.ts               public entry for other features
  collections/               content/ (Pages, Posts, Media...) and app/ (Users, Councils, Memberships, Events, Funding...)
  globals/                   Header, Footer
  access/                    reusable permission rules
  ui/                        shadcn/ui, shared by site and council
  integrations/              bank, room booking system, email
  lib/                       small helpers
  migrations/                committed to git
  payload.config.ts
tests/                       permissions (council A vs council B), services
```

Rules:
- `site/` and `council/` never import from each other. Shared code goes to
  `ui/` or `lib/`.
- Inside a feature, `ui/` may import from `server/` only Server Actions (and
  types). `server/` never imports from `ui/`.
- Server files start with `import 'server-only'` (actions use `'use server'`).
- Features call each other only through their `index.ts`. `index.ts` exports
  server functions and types only; export client components separately
  (e.g. `client.ts`). No circular dependencies.
- Each feature owns its collections and writes only to them; other features
  call its public functions.
- Move code to a shared folder only when at least two features need it.
- Create only the folders that are needed now.

## CMS blocks (public site)
- A block = `config.ts` (fields editors can fill) + `Component.tsx` (design).
  Register it in the `pages` layout field and in `RenderBlocks.tsx`.
- Editors add, reorder and fill blocks; they do not change block design.
  Expose choices (variant, background, alignment) as `select` fields only
  where a design allows them.
- Keep blocks free of business logic. Data-driven blocks (News, EventsList)
  fetch through Payload and respect access rules.
- Rich text in the dashboard is not needed by default. Use plain fields; long
  content (pages, news) is edited in Payload admin. If rich text is required in
  the dashboard, prototype Payload's `RenderLexical` first (marked experimental
  in the docs).

## Domain model
- Organisation PF has many Councils.
- Users can belong to several councils. Roles belong to the membership
  (user + council + roles), not to the user.
- Global roles (admin, pf_finance, faku) are set only by admins.
- Every council-owned record has a `council` relationship. Data of one council
  must never be visible to another council.
- Events are one shared collection: dashboard creates/edits them, the public
  calendar block reads published ones.

## Dashboard features
- Overview
- Events (registration through the app is an option)
- Our page: council editing its public page content (via CMS)
- Account statement: view-only for councils; councils never add or remove
  money. PF finance may get a view where they approve or deny reimbursements.
- Expenses and reimbursements: request, attach receipts, approval
- Funding: councils apply for FAKU funding (event, amount, budget); FAKU has its
  own review view. Status flow: submitted, approved or rejected, with history
  of who changed what and when.
- Invoices
- Bookings: planned integration with PF's room booking system
- Members and roles
- Email requests: members request a PF email address (handled manually by an
  admin at first)

## Security rules (important)
- Check authentication and permissions on the server, always. Hiding things in
  the UI is not enough.
- Payload REST/GraphQL bypass services, so every collection needs correct
  `access` rules. Collections written only via services deny
  create/update/delete over the API.
- Payload Local API skips access rules by default. When reading on behalf of a
  user, pass `user` and `overrideAccess: false`. Where a service checks
  permissions itself, bypassing is fine.
- Never trust a `councilId` from the browser. Verify the user's membership.
- Validate all input with Zod. Server Actions are public endpoints.
- No secrets in client code. Only NEXT_PUBLIC_ variables reach the browser.
- Money-related changes need an audit trail and protection against double
  submission (transaction or conditional update).
- Write tests that council A cannot access council B's data and that roles are
  enforced.

## Database and migrations
- Code-first. Change collections in code, then run
  `pnpm payload generate:types`, `pnpm payload migrate:create`, review the
  generated SQL, then `pnpm payload migrate`. Commit migrations.
- Never change tables by hand in the database.
- Renaming a field drops a column and creates a new one. Edit the migration to
  keep the data.
- The project was scaffolded from the Payload `website` template, which
  generated about 66 tables. Remove unused template collections and plugins
  (e.g. search, form builder if unused) before the first production migration.
  Use `push: false` outside quick local prototyping and create an initial
  migration.

## Working style
- Keep it simple: no abstraction without a concrete need.
- Business rules go in services, not in components, pages or actions.
- Before large changes, state the plan briefly. Ask when a requirement is
  unclear instead of guessing.
- Mark anything not run or tested as untested.

## Open questions (do not assume answers)
- Source of account statements: manual CSV upload or a bank integration?
- Does PF's room booking system (Lån af lokaler / PolyJoint Booking) have an
  API, and may bookings be approved through it?
- Exact roles inside a council and what each may do.
- Does PF see all councils? Does each council have its own public page?
- Languages: Danish and English? Which content in which language?
- Migration of existing WordPress content and URLs (301 redirects).
- Do councils write news posts, or only PF staff?
- Is event registration in scope for the first version?
- Where will the app be hosted?
