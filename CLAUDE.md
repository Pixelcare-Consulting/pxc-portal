# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

Package manager is **pnpm**.

```bash
pnpm dev            # next dev
pnpm build          # next build
pnpm start          # next start (serves the production build)
pnpm lint           # eslint
pnpm format         # prettier --write .

pnpm db:push        # prisma db push + generate (schema-push workflow, no migrations dir)
pnpm db:pull        # prisma db pull
pnpm db:generate    # regenerate client into prisma/generated/
pnpm db:reset       # prisma db push --force-reset
pnpm db:seed        # db:reset then tsx prisma/seed.ts
pnpm db:studio      # prisma studio --browser none
```

**`pnpm db:seed` runs `db:reset` first, so it force-resets the database.** Never run it to pick up a new permission or reference entry against data worth keeping. Run `pnpm db:update-permission` for a permission, and add a reference row by hand. Same for `db:reset` itself.

There is no test setup in this repo. Verification is `pnpm lint` and `pnpm build`.

Environment variables are documented in [README.md](README.md); `NEXT_PUBLIC_DISABLE_REPORTING` hides every report page, tab and role report table. Account lockout reads its attempt count from Settings → Security (default 5) in [actions/auth.ts](actions/auth.ts).

After any edit to [prisma/schema.prisma](prisma/schema.prisma), run `pnpm db:push`. The generated client lives in `prisma/generated/` (gitignored, imported as `@/prisma/generated/client`), not `node_modules`, so a fresh clone must run `pnpm db:generate` before anything typechecks.

## Architecture

- Next.js 16 App Router + React 19
- Prisma 7 (PostgreSQL via `@prisma/adapter-pg`)
- better-auth
- next-safe-action
- CASL for RBAC
- TanStack Table
- Shadcn/ui + Tailwind v4
- Zod v4
- Pino.

### Request flow / auth

- [proxy.ts](proxy.ts) is the Next.js proxy (middleware equivalent). It classifies each path against `PUBLIC_ROUTES` / `AUTH_ROUTES` in [constants/routes.ts](constants/routes.ts) and redirects. **It fails closed.** Anything that isn't public, an auth route, or under `AUTH_API_PREFIX` requires a session, so a new protected route needs no route-list entry. Page-level _authorization_ is still each page's own job (see below).
- Auth is better-auth ([lib/auth.ts](lib/auth.ts), client in [lib/auth-client.ts](lib/auth-client.ts), route handler under `app/api/auth`). The session user is enriched with `roleKey`, `roleCode`, `rolePermissions`.
- App routes are split into route groups: `app/(auth)` (signin) and `app/(protected)` (sidebar/panel layout in `app/(protected)/_components`).

### Server actions, the two-layer pattern

Every feature in [actions/](actions/) exposes two layers, and this split is deliberate:

1. **Plain async functions** (`getUsers`, `getUserByCode`, `upsertUser` internals), called directly from Server Components. They swallow errors via `logger.error(err, '[GET_USERS_ERROR]:')` and return a safe fallback.
2. **`...Client` next-safe-action wrappers**, `export const getUserByCodeClient = action.use(authenticationMiddleware).inputSchema(<zod>).action(...)`, consumed from Client Components via `useAction`.

`authenticationMiddleware` in [lib/safe-action.ts](lib/safe-action.ts) re-loads the user with role + permissions and injects `ctx` (`userId`, `userCode`, `roleKey`, `ability`, …). **Never import anything into `lib/safe-action.ts` that itself imports from `actions/`.** It causes a circular-dependency `Cannot access 'action' before initialization` error (documented in-file).

Client hooks that drive these wrappers live in [hooks/safe-actions/](hooks/safe-actions/), one file per feature, mirroring `actions/`.

**Mutation return envelope.** Mutations don't throw for expected failures. They return a plain object the caller inspects:

```ts
{ status: number, error: boolean, message: string, action: 'UPSERT_USER', data?, paths? }
```

`paths` (`{ field, message }[]`) carries per-field server-side validation failures (duplicate username/email) so the form can `form.setError(field, …)`. Keep `action` as an `UPPER_SNAKE` tag matching the function name, it is the grep handle in logs. Success uses the same shape with `error: false`.

### Forms

There are two form shapes. Both share one schema and one `upsert<Entity>` action for add and edit, and both derive an **`isCreate`** flag that drives default values, redirect target, and which fields are disabled.

**Page forms** ([app/(protected)/users/\_components/user-form.tsx](<app/(protected)/users/_components/user-form.tsx>) is the reference; also `role`, `ref-common`, `ref-council`, `ref-committee`). Add and edit share one route, `/<entities>/[code]` with the literal segment `add`:

- `const isCreate = code === 'add' || !<record>`, with `code` read from `useParams()`.
- A `values` memo maps the record to form values, or returns `DEFAULT_VALUES` when `isCreate`.

**Modal forms** ([app/(protected)/references/councils/[code]/view/\_components/ref-council-member-form.tsx](<app/(protected)/references/councils/[code]/view/_components/ref-council-member-form.tsx>)) are child records edited from a tab on the parent's view page, with no route of their own:

- `const isCreate = !<record>`, there is no `code` param.
- Props are `isOpen`, the parent record, the record or `null`, plus `onClose` / `onSuccess` / `onSaveAndNew`; defaults are seeded from the parent (a member's dates default to the council's).

Shared by both:

- `useForm({ mode: 'onChange', values, resolver: zodResolver(<entity>FormSchema) })` wrapped in `FormProvider`; fields are the context-reading components in [components/forms/](components/forms/) (`InputField`, `ComboboxField`, `SwitchField`, …). Don't hand-roll `<Controller>`.
- Submit handler: `await <action>.executeAsync(values)` → map `result.paths` to `form.setError` → `toast.error/success` (sonner) → `router.refresh()` then navigate. Wrap in try/catch that logs with `logger.error(err, '[<CONTEXT>_ERROR]:')` and shows a generic toast.
- Loading state comes from `useAction(...).isExecuting` fed into `LoadingButton`.
- A save / save-and-new pair goes through `useSubmitIntent` ([hooks/use-submit-intent.ts](hooks/use-submit-intent.ts)). Both buttons post the same form, and the handler reads `consumeIntent()` to decide whether to reset or navigate.
- Every page form navigates the same way after a save. Save on create goes to the list, and Save on edit stays on the record's edit page. Save & New on create resets the form to its defaults and stays on `/<entities>/add`, and Save & New on edit goes to `/<entities>/add`. No form goes to the view page after a save. The users module set this pattern, so copy the block from [user-form.tsx](<app/(protected)/users/_components/user-form.tsx>).

The upsert action derives the same flag server-side, from whatever identifier it received: `const isCreate = !originalCode` (or `!id`). It gates the uniqueness check's `NOT` clause and the "record still exists" lookup.

### Page-level authorization

Server Components fetch data and authorize before rendering: `Promise.all([get<Entity>ByCode(...), getCurrentUserWithAbility()])`, then `notFound()` for missing records and `authorizePage(ability, action, subject)` ([lib/authorization.ts](lib/authorization.ts)), which redirects to `UNAUTHORIZED_ROUTE` when the check fails. Call the helper rather than hand-rolling the `ability.can(...)` + `redirect` pair; it takes an already-resolved ability so the page keeps fetching it in parallel with its record. Client-side `<CanView>` only hides UI, so always keep the server check too.

### RBAC

Permission codes and allowed actions are declared in [constants/permission.ts](constants/permission.ts) (`PERMISSIONS_CODES`, `PERMISSIONS_ALLOWED_ACTIONS`, `DEFAULT_PERMISSIONS`, seeded by `pnpm db:seed`). Roles map to permissions via the `RolePermission` join model with an `actions` string array.

[lib/rbac.ts](lib/rbac.ts) turns `{ roleKey, rolePermissions }` into a CASL `Ability` where **subject = permission code** and **action = the action string**. The role whose key is `SUPER_USER_ROLE_KEY` ([constants/role.ts](constants/role.ts)) gets `can('manage', 'all')`.

- Server side: `ctx.ability` from the middleware, or `getCurrentUserWithAbility()` in [actions/user.ts](actions/user.ts).
- Client side: `AbilityContext` ([contexts/ability.ts](contexts/ability.ts)) provided by `components/providers/rbac-guard-provider.tsx`; gate UI with `<Can I='edit' a='p-users'>` ([components/rbac/can.tsx](components/rbac/can.tsx)) or `CanView`.

A permission that only makes sense inside another module sits under it. Set `parentCode` to the module's code, set `isParent: true` on the module, and drop the repeated prefix from the child's name. Lead and opportunity Stage Updates sit under Leads and Opportunities, and References sits under Settings. The nesting only draws the role form's tree (`buildPermissionTree`). CASL still checks each code on its own, so granting a parent never grants its children.

Adding a module means: add a `PERMISSIONS_CODES` entry + `DEFAULT_PERMISSIONS` record, run `pnpm db:update-permission`, then guard the UI and the page. The script only adds permissions and actions, so it is safe on any database. It never touches role grants, so give the new permission to a role on the role form.

### Data tables

Two modes, pick per page:

- **Client-side**: `useDataTableClient` ([hooks/use-data-table-client.ts](hooks/use-data-table-client.ts)) over a fully-loaded array.
- **Server-side**: `useDataTableServer` + a `getDataTable<Entity>Svr(params)` action. `params` is validated by `dataTableParamsSchema` ([schema/data-table.ts](schema/data-table.ts)); [lib/data-table.ts](lib/data-table.ts) provides `buildColumnFiltersWhere` / `buildGlobalFilterWhere` that translate filter state into Prisma `where` input. The same action serves exports (`isExport` flag) via [lib/xlsx.ts](lib/xlsx.ts).

Shared table UI is in [components/data-table/](components/data-table/); column meta typing is extended in [types/react-table.d.ts](types/react-table.d.ts).

### Soft deletes

Most models carry `deletedAt/deletedBy` plus `createdBy/updatedBy` (`Int` user codes, not ids). Queries are expected to filter `deletedAt: null`; delete actions set the fields, and `restore` actions clear them.

## Conventions

Prettier: no semicolons, single quotes (incl. JSX), 140 print width, no trailing comma. Run `pnpm format` rather than hand-formatting.

Naming (from [README.md](README.md)):

- Files kebab-case; suffixes `-form`, `-field`, `-provider`.
- Route-local components go in a `_components/` folder next to the route; routes plural where possible.
- Server actions `<Verb><Noun>`; their safe-action wrappers add a `Client` suffix. Server-only data-table variants use an `Svr` suffix.
- Components `<Entity>Form`, `<Entity>Field`, `<Entity>Provider`; hooks `use<Entity>`; contexts `<Entity>Context`.
- Zod: `<entity>FormSchema` → type `<Entity>Form`; non-form `<entity>Schema` → `<Entity>`.
- Handler props `on<Event>`, implementations `handle<Event>`. Constants `UPPER_SNAKE_CASE`. Booleans prefixed `is`/`has`/`should`/`can`.
- Prisma models `PascalCase` singular (`User`, `RoleReport`).
- Named Prisma relations, only where Prisma can't infer one (two relations between the same pair, or a self-relation), use `"<Verb><Plural target>"`, e.g. `"PreparedLogs"`, `"ApprovedItems"`, `"AssignedTasks"`; it reads clearly from both sides.

Comment markers used throughout: `//*` explanatory note, `//?` known issue/question, `//!` warning, `//TODO:` todo. These are the `Better Comments` default markers.

**Comments are short labels in plain, everyday words.** Three to six words for most (`//* initialize where input`, `//* check if existing`), one line always, lowercase, no trailing period. Add a reason only when the code can't show it, and keep it to the same line (`//! navigate before refresh, refreshing here 404s when the code was renamed`). Skip the comment entirely when the name already says it. This applies to every comment you write or edit, not just ones the user asks about. The [concise-comments skill](.claude/skills/concise-comments/SKILL.md) has the word-swap table and before/after examples.

Theming is driven by a shadcn preset (`b6F9Pinaq`); see the README section on applying/altering the theme rather than editing tokens ad hoc.

Add shadcn primitives with `pnpm dlx shadcn@latest add <component>` instead of writing them by hand; treat [components/ui/](components/ui/) as generated-ish and put project-specific wrappers one level up in `components/`.

Icons are re-exported through [components/icons.ts](components/icons.ts). Import `Icons.save`, not `lucide-react` directly.

## Recipe: adding a CRUD module

Mirror the `users` module end to end; touching fewer than these files usually means something is unguarded.

1. **Model.** Add to [prisma/schema.prisma](prisma/schema.prisma) with the standard audit columns (`code @unique @default(autoincrement())`, `createdAt/updatedAt/deletedAt`, `createdBy/updatedBy/deletedBy`), then `pnpm db:push`.
2. **Permission.** Add a `PERMISSIONS_CODES` entry and a `DEFAULT_PERMISSIONS` record in [constants/permission.ts](constants/permission.ts), then run `pnpm db:update-permission`.
3. **Schema.** `schema/<entity>.ts` exporting `<entity>FormSchema` + inferred `<Entity>Form`.
4. **Actions.** `actions/<entity>.ts`: a `COMMON_<ENTITY>_INCLUDE` constant + exported `Prisma.<Entity>GetPayload` type, plain read functions, `getDataTable<Entity>Svr`, `upsert<Entity>`, `delete/restore`, plus the `...Client` wrappers.
5. **Hooks.** `hooks/safe-actions/<entity>.ts`.
6. **UI.** `app/(protected)/<entities>/page.tsx` (list), `[code]/page.tsx` (add/edit), `[code]/view/page.tsx` (view), with local pieces under `_components/`.
7. **Nav.** Add a `MenuItem` to `MENU_GROUPS` in [constants/config.ts](constants/config.ts) with `subjects`/`actions` set to the new permission; the sidebar renders and filters from that data, so no component edit is needed.

No route-guard step is needed: [proxy.ts](proxy.ts) fails closed, so any path that is not in `PUBLIC_ROUTES` / `AUTH_ROUTES` already requires a session.

## Gotchas

- `code` (`Int`) is the user-facing/URL/foreign-key identifier throughout; `id` (cuid) is mostly internal. Audit columns store `code`, not `id`, so read `ctx.userCode` for these, not `ctx.userId`.
- The Prisma client is a global singleton in [lib/db.ts](lib/db.ts). Always `import db from '@/lib/db'`, never `new PrismaClient()`.
- Types come from `@/prisma/generated/client`, not `@prisma/client`.
- Multi-write mutations use `db.$transaction(async (tx) => …)` (e.g. user + credential account password), so keep new mutations consistent.
- Passwords go through better-auth's `hashPassword` from `better-auth/crypto`, stored on the `Account` row with `providerId: 'credential'`, never on `User`.
- Data freshness relies on `router.refresh()` after mutations; there is no `revalidatePath`/`revalidateTag` in use, so don't mix in a second cache strategy without a reason.
- `logger` is pino and is imported in both server and client files here; keep messages tagged `'[CONTEXT_ERROR]:'`.
- `bp.update` replaces a business partner's addresses and contacts. Each existing contact must carry its `InternalCode`, or SAP tries to remove it and refuses one a document uses.
- `app/examples/` is knowingly stale. Skip it in refactors and lint sweeps, it is maintained separately.

## Shared helpers worth knowing before writing your own

- `withCurrentOption` ([lib/form.ts](lib/form.ts)) keeps a record's own deleted/inactive related row selectable in a picker, labelled `(Deleted)`/`(Inactive)`. Any select fed by a "live rows only" query needs it, or editing an old record silently blanks the field.
- `withShowDeletedAllowed` ([lib/authorization.ts](lib/authorization.ts)) turns off a list read's `isShowDeleted` unless the user has `restore` on the subject. Wrap the params with it in every `getDataTable<Entity>SvrClient`, because hiding the Show deleted button doesn't stop a hand-made request.
- `buildPermissionTree` ([lib/permissions.ts](lib/permissions.ts)) turns a flat `Permission[]` into a nested tree.
- `findMenuItemByUrl` ([lib/config.ts](lib/config.ts)) resolves the current path to its `MenuItem`, prefix-matching without letting `/users` claim `/usersettings`.
- `handleTabChange` ([lib/event-handler.ts](lib/event-handler.ts)) holds tab state in the `?tab=` search param.
- `useConfirmAction` ([hooks/use-confirm-action.ts](hooks/use-confirm-action.ts)) is the confirm-modal-then-mutate flow used by delete/restore buttons.
- `add`, `subtract`, `multiply`, `divide`, `round` ([lib/math.ts](lib/math.ts)) do money math on mathjs BigNumbers, since plain floats drift. Use them for any amount, not `+` and `*`.

## Sales quotations and sales orders

Neither module has a Prisma model. Every read and write goes to the SAP Service Layer on the session's `dbCode`, the same as Business Partners. Quotations are SAP `Quotations` (object `23`), orders are `Orders` (object `17`). Each module keeps its own actions, schema, hooks and form. Only the document parts below are shared, so a change to one module never needs the other.

- **Shared code.** [lib/sales-document.ts](lib/sales-document.ts) holds the row types, totals, line mapping and doc no. search. [constants/sales-document.ts](constants/sales-document.ts) holds the status, currency and type options. [components/sales-document/](components/sales-document/) holds the lines table, totals, summary and status badges.
- **Where the SAP reads live.** BP defaults, the sales BP picker and `checkBpActive` are in [actions/business-partner.ts](actions/business-partner.ts). The item picker and item defaults are in [actions/item.ts](actions/item.ts). Lookups, the G/L picker, exchange rates, series and owners stay in [actions/sales-quotation.ts](actions/sales-quotation.ts), and the order actions call them.
- **Pickers.** Every picker modal lives in [components/picker-modals.tsx](components/picker-modals.tsx) and shares one `PickerTable`, including the lead, opportunity and BP pickers that activities and calendar use. Add a new picker there. Their server tables load through `useServerTable` in [hooks/use-server-table.ts](hooks/use-server-table.ts).
- **G/L account.** A Service line picks its account from a modal backed by `getDataTableGLAccountsSvr`, not a search combobox. A chart of accounts can be too large to list in a dropdown.
- **Saving lines.** `quotations.update` and `orders.update` send `B1S-ReplaceCollectionsOnPatch: true`, so SAP drops any line the PATCH leaves out. Always send the full set of lines and text rows, or SAP deletes the missing ones.
- **Totals.** [lib/sales-document.ts](lib/sales-document.ts) works out the live totals with [lib/math.ts](lib/math.ts). The form's figures are a preview, and the view page shows SAP's numbers.
- **Copy to Sales Order.** The quotation list's copy button opens `/sales-orders/add?quotation=<DocEntry>`, shown only for an open quotation and a user with `p-sales-orders` create. The form starts with the quotation's open lines at their remaining quantity, each linked by `BaseType`, `BaseEntry` and `BaseLine`. The BP and type are locked. `toSapLine` sends the link only on a new line, and the upsert returns 409 when the quotation closed or changed in the meantime.
- **Order line rules.** These match the SAP client. A closed line is fully locked. A partly delivered line keeps its item, price, discount and tax code and can't be removed, and its quantity can't drop below what was delivered. SAP rejects a new price, discount or tax code there with ODBC -1029. `checkOrderLineRules` in [lib/sales-order.ts](lib/sales-order.ts) checks the same rules on the server.
- **Order fields.** The Delivery Date is required and starts empty. Ship-to defaults to the BP's `ShipToDefault`. The order module has no Report tab.

## Leads and opportunities

Both live in Postgres, scoped per company by `dbCode`. A lead starts in the portal only, with a blank `cardCode`. It gets a name-only SAP Lead BP (`CardType` `cLid`) when it enters a stage with `shouldCreateSapLead` on. The lead-only fields stay in the portal so SAP needs no UDFs.

- **Creating the SAP lead.** A stage update does it in [actions/lead-stage-update.ts](actions/lead-stage-update.ts), for the form and a kanban drop. If SAP fails, the stage doesn't move. A new lead takes the default stage, so [actions/lead.ts](actions/lead.ts) calls SAP only when that stage has the flag on. Turning the flag on does nothing to leads already in the stage. SAP numbers leads from the customer series, so `BP_SUB_TYPES.cLid` is `'C'`.
- **Keeping the SAP lead.** Once saved, the portal never removes it, whatever stage the lead moves to. A lead with a `cardCode` never gets a second one.
- **Portal only.** A lead with no `cardCode` can't be converted or quoted, but an opportunity can link it. Nothing stores the SAP Status filter, so `splitSapStatusFilter` in [lib/lead.ts](lib/lead.ts) works it out from `cardCode` and `convertedAt`.
- **Undoing SAP.** If the Postgres write fails after SAP succeeds, the action undoes the SAP side (`undoSapLead` on create or a stage update, the old `CardName` on rename, `cLid` again on convert) so the user can retry. In a stage update the row lock comes first, so a second tab can't create another SAP lead.
- **Converting.** "Convert to Customer" PATCHes the same `CardCode` to `cCustomer` with the BP fields from the dialog. A converted lead is read-only, its edit URL redirects to the view page, and the opportunity lead picker leaves it out.
- **SAP leads elsewhere.** The Business Partners module hides `cLid` (`BP_MODULE_BASE_FILTER`) and 404s on one. The quotation business partner picker lists them, so a lead with a `cardCode` can get a quote before it converts.
- **Opportunity link.** An opportunity links either an unconverted portal lead or a SAP customer or supplier, picked with the `linkType` toggle. A BP link is checked against SAP and saves SAP's `CardName`.
- **Stages.** The stage field is always disabled on both forms. Stages change only through a stage update (`LeadStageUpdate`, `OpportunityStageUpdate`), each with its own permission. The update is guarded on the stage it read, so a second tab gets a 409. An opportunity's status comes from its stage, and a closing stage fills a blank actual close date.
- **Opportunity value.** `value` is a Prisma Decimal, so it crosses to the client as a string through `toOpportunityRow`.
- **Kanban.** Both list pages open on the kanban board, one column per stage, and `?view=table` switches to the table. Dropping a card opens the stage update form with the new stage locked. Cards sort by `stageChangedAt`, then `id`, newest first. Only a stage update or a convert sets `stageChangedAt`, so an ordinary edit leaves a card where it is. [lib/kanban-server.ts](lib/kanban-server.ts) holds the order and the Show more cursor.

## Activities

An activity is a task or an event, either on an opportunity or general with no opportunity. [actions/activity.ts](actions/activity.ts) holds every read and write, guarded by `p-activities`.

- **Company.** `Activity.dbCode` scopes every query, so a general activity still belongs to one company. The upsert sets it from the session on create and never changes it.

- **Two ways in.** The `/activities` page lists every activity in the company as a table, with add, edit and view pages where the opportunity is optional. The Activities tab on an opportunity's view page shows a timeline and a reading pane, and adds through a modal with the opportunity fixed. The opportunities list's Create Activity row action opens that modal. Both forms share [use-activity-form.ts](hooks/use-activity-form.ts) and `activity-form-fields.tsx`, so a field change goes in one place.
- **Opportunity link.** A general activity can get an opportunity on edit. Once linked, it never moves to another one, and the server rejects the change.
- **Lead.** Only a general event stores a lead (`CalendarEvent.leadCode`). With an opportunity, the server clears it, and the pane shows the opportunity's lead or business partner instead, so the two never disagree.
- **Its event.** Each `Activity` owns one `CalendarEvent`. The upsert copies the title and description to it, and delete and restore move both rows together. A task's due date is the event's start and end, with the system event type `TASK` (`CALENDAR_EVENT_TYPE_CODES`), which the form never lists.
- **Who sees what.** The super user sees every activity in the current company. Everyone else sees tasks assigned to them, plus events they take part in or created. `getActivityVisibilityWhere` in [lib/activity.ts](lib/activity.ts) builds the filter, and every read and mutation applies it, so a code from someone else's activity reads as missing.
- **Assignee.** A new task starts assigned to the sender, except for the super user, who picks one. Without the `assign` action, the server sets a new task's assignee to the sender and keeps the stored one on edit, whatever the request says.
- **Status.** Mark as done needs `complete`, and the user must be the assignee or have `assign`. Cancel and Reopen need only `cancel` or `reopen`, and work on tasks and events. The upsert never changes a status, so these are the only way to change it.
- **Cancel.** Cancel asks for a reason. The reason, who and when live only on the activity's `CalendarEvent` (`isCancelled`, `cancelReason`), and the activity gets status `CANCELLED` in the same transaction. Reopen clears them and sets `OPEN`. An event has a status too, only `OPEN` or `CANCELLED`, so overdue checks must test `type === 'TASK'` first. A cancelled activity can't be edited until it is reopened, and the upsert returns 409.
- **Other actions.** Show deleted needs `restore` and export needs `export`. The server drops the flag or returns no rows without them, so hiding the button is not the only check. A body upload accepts `create` or `edit`.
- **Overdue.** An open task past its due time, and an all-day task once its day ends. Nothing stores it, so `splitOverdueFilter` in [lib/activity.ts](lib/activity.ts) turns the Yes or No filter into a date check, and the column can't sort. A new task is due tomorrow at 5 PM, so it never starts overdue.
- **Reading pane.** A search, filter or Show deleted change clears `?activity=`. The first load keeps it, so a shared link still opens the activity.
- **All day.** The form runs `normalizeAllDayRange` in the browser before it submits. The server stores the dates as sent, because `startOfDay` there uses the server's time zone and moves the day.
- **Paging.** Both lists show the newest first, by `createdAt` then `id`. The timeline pages by cursor, and `id` breaks ties so rows never repeat or skip. `sortDate` (a copy of the event start) backs the date filter and the table's Due / When sort.
- **Body.** Plate JSON in `body`, plain text in `bodyText` for search, uploads under the `activities` key.

## Calendar

`/calendar` shows every `CalendarEvent` the user can see, guarded by `p-calendar`. [actions/calendar-event.ts](actions/calendar-event.ts) holds the reads and writes. The UI kit is in [components/full-calendar/](components/full-calendar/), ported from LIS.

- **Two kinds of event.** A standalone event is made on the calendar. An activity's event belongs to its `Activity` and is locked here. The server returns 403 on edit, move, resize, delete or restore, and the page opens its details instead of the form. Change it from Activities.
- **Who sees what.** The super user sees every event in the company. Everyone else sees standalone events they created or take part in, plus activity events that `getActivityVisibilityWhere` lets them see. `getCalendarEventVisibilityWhere` in [lib/calendar-event.ts](lib/calendar-event.ts) builds the filter. It goes in `where.AND`, because the global search sets its own `OR` and would replace it.
- **Type.** An event takes its color from its type, and the type form offers solid colors only, since a soft fill is too pale for a dot. The form never lists the `TASK` type, and the upsert rejects it, but the legend and type filter show it so tasks can be filtered.
- **Drag and resize.** Both open a confirm before saving. The upsert replaces every field, so the move re-sends the row's participants, lead, link and notes.
- **Cancel.** `p-calendar` `cancel` and `reopen` cover standalone events only. An activity's event cancels and reopens with its activity, so both return 403 for one. A cancelled event shows faded and struck through, and can't be edited, moved or resized until reopened. The upsert returns 409. Show cancelled is on by default and filters on the server.
- **Notes.** Only a standalone event has notes, plain text in `CalendarEvent.notes`. An activity keeps its notes in its rich text body.
- **All day.** Same as Activities. The browser runs `normalizeAllDayRange` before every save.
- **Permissions.** Show deleted needs `restore` on the server too. Export needs `export` but is only hidden in the UI, since it writes the rows already loaded. The details box's Open activity link needs `p-activities` view.

## Imports

Leads import from `.xlsx` on the list page, ported from LIS. Import only adds records and never updates one.

- **Parts.** [components/import-modal.tsx](components/import-modal.tsx) is shared. Each module adds a small wrapper (`lead-import-modal.tsx`) that passes its action, headers, template path and batch size.
- **Columns map by position.** Nothing checks the header text. Keep the column map in [constants/import.ts](constants/import.ts), the row schema and the template in the same order. The schema keys are the header labels, so a Zod issue path is the field the error table shows.
- **Permission.** The `import` action guards the button and the server action.
- **Leads save one row at a time.** `importLeads` in [actions/lead.ts](actions/lead.ts) takes 10 rows per call and checks every code first. When the row's stage has `shouldCreateSapLead`, SAP goes first, then Postgres. If Postgres fails, `undoSapLead` removes the SAP lead and the row is listed. Don't wrap the batch in a transaction, SAP can't roll back.
- **Legacy ID.** `Lead.legacyCode` is the ID from the old system, unique per company and stored uppercase. Import and the lead form both set it, and both check it is free. A deleted lead still holds its ID.
- **Last result.** `useLastImport` keeps the last result that had errors in localStorage, per module, company and user.
- **Templates.** `public/import-templates/<module>-import-template.xlsx`, sheet `IMPORT_TEMPLATE`. Yellow headers are required and gray are optional. Every cell is text, so leading zeros survive. Each header has a note in the `Required / Type / Values` format, in Excel's default color, sized to its text. The note says when a code comes from SAP.
- **Adding one.** A column map, a row and batch schema, an `import<Entity>` action, a wrapper modal, the Import button before Export, a template, then `pnpm db:update-permission`.

## File attachments

- **Where the files are.** On a flydrive disk at `STORAGE_PATH` (default `../pxc-portal-storage`), outside the project so uploads stay out of the dev watcher and the build. [lib/storage.ts](lib/storage.ts) owns it: `getDisk`, `getActiveDiskName`, `generateAttachmentKey`.
- **Where the metadata is.** The `FileAttachment` model, keyed by `moduleName` + `referenceId`. Generic on purpose: another module reuses the same table and routes, and only picks its own permission and limits. Limits live in [constants/file-attachment.ts](constants/file-attachment.ts).
- **Uploading.** `POST /api/file-attachments`, one file per request, called over XHR. It is a route handler and not a server action because only XHR can report upload progress.
- **Reading.** `GET /api/file-attachments/[id]`, session required. Previews inline; `?download=1` saves.
- **Everything else.** Reads, deletes and links use the normal safe-action pattern.
- **Deletes are permanent** for both attachments and links, so neither model has `deletedAt`. `deleteItem` only soft deletes, so an item's attachments survive for restore.
- **Changing storage.** `pnpm files:migrate --from=<disk> --to=<disk>`, any two disks, either direction. See [docs/file-attachment-migration.md](docs/file-attachment-migration.md).

## Rich text editor

A Plate editor, used in forms as `RichTextEditorField` and on view pages as `<RichTextEditor mode='view' />`. [docs/rich-text-editor.md](docs/rich-text-editor.md) covers feature switches, uploads, saving and the focus fixes. Update that doc in the same change whenever the editor changes.

- **Saving.** Store Plate JSON in a `Json?` column and call `syncEditorAttachments` inside the upsert transaction, or uploads stay as drafts and removed files never leave disk.
- **Upload key.** Register each `uploadKey` in [constants/file-attachment.ts](constants/file-attachment.ts). An unregistered key gets a 403.
- **Plate files.** Files under `components/ui/` came from the Plate registry and carry fixes, so don't re-add them with shadcn over the top.

## Reports

Stimulsoft reports live in the `Report` table, the `.mrt` JSON in `data`. Admins design them at `/reports`, and users open them on a module page or at `/report-viewer`.

- **Modules.** `REPORT_MODULES` in [constants/report.ts](constants/report.ts) lists every page that opens reports and the variables it fills in. `STANDALONE` is the Report Viewer page. A report has one `moduleKey`, and the upsert keeps one `isDefault` per module and type. The Report Viewer shows dashboards and paginated reports in separate tabs, each opening its own default.
- **Adding a module.** Add a `REPORT_MODULES` entry with its variables, then a tab that renders `ModuleReportContent` ([components/report/module-report-viewer.tsx](components/report/module-report-viewer.tsx)) with those params, and its `ReportPicker` in the page header like the Sales Quotation view. The viewer checks the report declares them before it runs.
- **Who sees what.** `RoleReport` links roles to reports, set on the role form. The super user sees all. `getViewableReports` applies both rules, so use it for anything a user opens.
- **Data never goes to the adapter directly.** Stimulsoft posts to `POST /api/reports/data`. The route swaps the connection name `SAP` or `PORTAL` for the env string, adds `Database=<session dbCode>` for `SAP`, and forwards to `REPORT_ADAPTER_URL`. A report never holds a password, and the adapter must not be reachable from the internet. [docs/report-data-connections.md](docs/report-data-connections.md) walks through it with the code.
- **Report authors.** Use `SAP` (MS SQL) or `PORTAL` (PostgreSQL) as a data source's connection string. Never name the database in SQL, write `FROM OQUT`, or the report always reads one company.
- **Type.** `ReportType` is `DASHBOARD` or `PAGINATED`, picked from the Add menu (`/reports/add?type=dashboard`, lowercase in the URL) and fixed after. The designer offers only PostgreSQL and MS SQL data sources.

## Settings

`/settings` holds the app's branding, sign-in page text, theme, references, and security defaults. Each tab except References is one `Setting` row with a JSON `value`, keyed by a `SETTING_KEYS` entry in [constants/setting.ts](constants/setting.ts).

- **Reading.** Server code calls `getSetting(key)` from [lib/setting.ts](lib/setting.ts). It merges the stored row over `SETTING_DEFAULTS`, so a missing row or field still reads. Client components under the protected layout read the General tab through `useAppSettings()`.
- **Saving.** Every tab posts to `upsertSetting` through `useSettingForm`, which uploads staged images first. Only `p-settings` edit can save. A viewer gets the default password blanked by `redactSettings`.
- **Adding a tab.** Add a `SETTING_KEYS` entry, its schema to `SETTING_SCHEMAS` and `upsertSettingFormSchema`, a default, a `SETTING_TABS` entry, and its case in `settings-content.tsx`.
- **Logo and mark.** `/api/settings/app-logo` and `/api/settings/app-mark` are public because the sign-in page needs them. No image means the app shows the name as text.
- **Theme.** The setting stores one preset key from [constants/theme-presets.ts](constants/theme-presets.ts). The root layout turns it into a `<style>` of CSS variable overrides, and `globals.css` works out the lighter and darker shades with `color-mix()`. Use `bg-sidebar`, `text-primary`, `--loading-bar`, `--highlight`, and `--signin-*`, never a fixed color, or that spot stops following the theme. [constants/theme-palette.ts](constants/theme-palette.ts) is generated from Tailwind's palette, so regenerate it rather than edit it.
- **Per request.** The root layout and sign-in page call `await connection()`. Without it the build bakes the settings in and a save never shows.
- **System references.** Seeded rows with `isSystem: true` are the ones the code depends on, so they can't be deleted. Their code is fixed, and the upsert actions reject a change. The lead stage `CONVERTED` is read by code through `LEAD_STAGE_CODES`. System lead stages can't turn on `shouldCreateSapLead`. Closed won and Closed lost also lock status and probability, because closing logic reads the stage's `status` (`WON`/`LOST`), never its code. Any other stage with status Won or Lost closes an opportunity the same way.
- **References.** They live under `/settings/references`, and `/settings/references` itself redirects to the References tab. A save that keeps the code only refreshes. A new or renamed code only replaces the URL, because a refresh right after it cancels the navigation.
- **Reference order.** Only the Reorder dialog on each list sets `sortOrder`, through `reorderReferences`. The forms show Order read-only. A new or restored entry goes last through `getNextRefSortOrder`. The save returns 409 if an entry was added, deleted or restored while the dialog was open. A new reference model also needs an entry in `REF_COMMON_MODELS` or `REF_UNCOMMON_MODELS`, which `getRefOrderModel` reads.
- **Reference permissions.** Every reference change checks `p-references` on the server, and the reorder needs `edit`. The plain reads stay open to any signed-in user, because pickers on other forms load them.

## Superpowers plugin in this repo

The plugin is enabled at user scope and its bootstrap claims skills are mandatory. These instructions take precedence; this section is the deliberate scoping.

- **Use** `brainstorming` and `writing-plans` before any new module or non-trivial feature (the CRUD recipe spans 7 files), `systematic-debugging` before proposing any bug fix, and `receiving-code-review` / `dispatching-parallel-agents` as they come up.
- **Skip** `test-driven-development` (no test runner exists, and the skill deletes implementation written before its test, which here deletes work for nothing; don't add a suite just to satisfy the plugin), `using-git-worktrees` (parallel worktrees contend over the single shared Postgres and the generated Prisma client), and `finishing-a-development-branch` (gates on a passing suite, use normal git flow).
- **Adapt** `verification-before-completion` to mean evidence before claiming success, where the evidence is `pnpm lint`, `pnpm build`, and driving the affected page. Report failures with their output.
