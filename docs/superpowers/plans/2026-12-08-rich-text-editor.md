# Rich Text Editor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Plate rich text editor with edit and view modes, per-editor feature switches, uploads through the portal's file attachments with clean-up on save, a reusable `RichTextEditorField`, and a test page.

**Architecture:** One kit per feature under `components/editor/plugins/`, composed by `buildEditorKit(features, mode)`. `RichTextEditor` provides `RichTextEditorContext` (mode, upload key, reference, resolved features, limits) to every toolbar, menu, and media node. The server side is a shared helper, `syncEditorAttachments`, that each module's upsert calls inside its transaction.

**Tech Stack:** Plate 53 (`platejs`, `@platejs/*`), shadcn `@plate` registry, react-hook-form + Zod v4, next-safe-action, Prisma 7, flydrive.

**Spec:** [docs/superpowers/specs/2026-12-08-rich-text-editor-design.md](../specs/2026-12-08-rich-text-editor-design.md)

## Global Constraints

- No test runner exists. The check for every task is `pnpm lint` plus `pnpm exec tsc --noEmit`, plus driving `/examples/rich-text-editor` where the task has UI. The final task adds `pnpm build`.
- **Never commit.** The user commits on request. Each task ends with a checkpoint: run `code -r <changed files>` and stop for review only when the user asked to review per task.
- Run `pnpm format` on new or changed files. Registry files arrive with semicolons, and prettier fixes them.
- Comments follow the concise-comments skill: `//*`, `//?`, `//!` and `//TODO:` markers, one short line each, lowercase, no em dashes.
- Icons in portal-owned files (`components/editor/rich-text-editor.tsx`, `components/forms/*`, `app/**`) come from `@/components/icons`. Registry files under `components/ui/` and `components/editor/plugins/` may keep `lucide-react`.
- **Never overwrite an existing shadcn or Plate component.** The user has modified them. Before every `pnpm dlx shadcn@latest add @plate/<name>`, run it with `--dry-run` first. If any file it would write already exists, stop and ask the user, listing those files. Never pass `--overwrite`. New files are fine.
- Feature changes to existing `components/ui/*` files are made by hand as small, in-place edits that keep the user's changes. They are never made by re-adding from the registry.
- Do not edit or wire in the AI, comment, suggestion, discussion, table, column, equation, or mention UI. Leave those files in place.
- Upload limits: image png/jpeg/webp/gif 10 MB, video mp4/webm 100 MB, audio mp3/wav/ogg/m4a 25 MB, file pdf 10 MB. The attachment tab keeps 4 MB.
- Draft reference format: `draft:<cuid>`. Drafts older than 24 hours are swept on upload.
- An empty editor (only empty or whitespace text) is stored as `null`.
- Color names, in order: Default, Gray, Brown, Orange, Yellow, Green, Blue, Purple, Pink, Red.

## Review Focus

1. **Save while an upload is still running.** The content holds a placeholder node with no attachment id. Saving must be blocked with "Wait for uploads to finish" rather than storing a placeholder. This is pinned in Task 3 (`hasPendingUploads`) and Task 9 (field schema).
2. **Remove, then undo, then save.** The image comes back and its file must still exist on disk after save. This is pinned in Task 10's drive script.
3. **Pasting a screenshot, or uploading with a key the user lacks permission for, or a file over the limit.** The user gets a toast naming the reason, the placeholder disappears, and no broken node or base64 is left behind. This is pinned in Task 5.
4. **A feature switched off while existing content uses it.** The JSON must survive an edit-and-save unchanged, and view mode must still render it. This is pinned in Task 4 (view kit ignores switches) and Task 10's drive script.
5. **Two editors on one page with different keys.** Each upload goes to its own key, and each toolbar shows only its own features. This is pinned in Task 10 (the test page renders a second editor with `features={{ video: false, audio: false }}`).

---

### Task 1: Storage, constants, and the upload key registry

**Files:**
- Modify: `prisma/schema.prisma` (`OpportunityActivity.body`)
- Create: `constants/rich-text.ts`
- Modify: `constants/file-attachment.ts`

**Interfaces:**
- Produces:
  - `OpportunityActivity.body Json? //* plate json`
  - `RICH_TEXT_FEATURE_KEYS` (readonly tuple of the 36 names in the spec's Feature switches section), `type RichTextFeature = (typeof RICH_TEXT_FEATURE_KEYS)[number]`, `type RichTextFeatures = Record<RichTextFeature, boolean>`, `DEFAULT_RICH_TEXT_FEATURES: RichTextFeatures` (all `true`)
  - `RICH_TEXT_UPLOAD_FEATURES = ['image', 'video', 'audio', 'file'] as const`
  - `type RichTextMode = 'edit' | 'view'`
  - `RICH_TEXT_COLORS: { name: string; text: string; background: string }[]`, using the 10 names in order. `Default` uses `''` for both, which clears the mark. The values are CSS colors that read well in light and dark, for example oklch from Notion's palette.
  - `RICH_TEXT_DRAFT_PREFIX = 'draft:'`, `RICH_TEXT_DRAFT_MAX_AGE_MS = 24 * 60 * 60 * 1000`
  - In `constants/file-attachment.ts`: `FILE_ATTACHMENT_MODULES.OPPORTUNITY_ACTIVITIES = 'opportunity-activities'`. Its permission is `PERMISSIONS_CODES.OPPORTUNITIES` and its upload action is `EDIT`.
  - `type FileAttachmentLimit = { kind: 'image' | 'video' | 'audio' | 'file'; label: string; types: Record<string, string[]>; maxSizeMb: number }`
  - `EDITOR_FILE_ATTACHMENT_LIMITS: FileAttachmentLimit[]`, holding the four rows from Global Constraints with mime → extensions (gif `.gif`, mp4 `.mp4`, webm `.webm`, mp3 `audio/mpeg` `.mp3`, wav `audio/wav` `.wav`, ogg `audio/ogg` `.ogg`, m4a `audio/mp4` `.m4a`)
  - `DEFAULT_FILE_ATTACHMENT_LIMITS: FileAttachmentLimit[]`: the existing 4 MB png/jpeg/webp/pdf rules expressed as limits
  - `FILE_ATTACHMENT_MODULE_LIMITS: Partial<Record<string, FileAttachmentLimit[]>>` mapping `opportunity-activities` → `EDITOR_FILE_ATTACHMENT_LIMITS`
  - `getFileAttachmentLimits(moduleName: string): FileAttachmentLimit[]` returns the module's limits or the defaults
  - `findFileAttachmentLimit(limits: FileAttachmentLimit[], file: { type: string; name: string }): FileAttachmentLimit | undefined` matches both the mime type and the extension

- [ ] **Step 1:** Change `body` to `Json?` and update its comment. Run `pnpm db:push` and accept the data-loss prompt (dev only). Expected: "Your database is now in sync" and a regenerated client.
- [ ] **Step 2:** Write `constants/rich-text.ts` and the `constants/file-attachment.ts` additions above. Keep the existing exports working, since the settings image field and the attachment tab still read `FILE_ATTACHMENT_ACCEPTED_TYPES` and `FILE_ATTACHMENT_MAX_SIZE_MB`.
- [ ] **Step 3:** Run `pnpm exec tsc --noEmit` and `pnpm lint`. Expected: no new errors.

### Task 2: Upload route: per-key limits and the draft sweep

**Files:**
- Modify: `app/api/file-attachments/route.ts`
- Create: `lib/file-attachment-server.ts`

**Interfaces:**
- Consumes: `getFileAttachmentLimits`, `findFileAttachmentLimit`, `RICH_TEXT_DRAFT_PREFIX`, `RICH_TEXT_DRAFT_MAX_AGE_MS`
- Produces: `deleteFileAttachmentRows(tx: Prisma.TransactionClient, attachments: FileAttachment[]): Promise<void>` in `lib/file-attachment-server.ts` (`server-only`). It deletes the rows, then each object, inside the caller's transaction. Lift this from `actions/setting.ts:76-83` and have `upsertSetting` call it.
- Produces: `sweepStaleDrafts(): Promise<void>` in the same file. It finds rows with `referenceId startsWith 'draft:'` and `uploadedAt < now - 24h` and deletes them through `deleteFileAttachmentRows`. It logs and swallows its own errors under `[SWEEP_STALE_DRAFTS_ERROR]:`.

- [ ] **Step 1:** In the route, replace the fixed size and type checks with `findFileAttachmentLimit(getFileAttachmentLimits(moduleName), file)`. No match gives 400 "File type is not allowed". Over `maxSizeMb` gives 400 "`<label>` must be `<n>`MB or less".
- [ ] **Step 2:** After a successful create, call `void sweepStaleDrafts()`. Don't await it, so the upload response isn't held up.
- [ ] **Step 3:** Point `upsertSetting` at `deleteFileAttachmentRows`.
- [ ] **Step 4:** Run `pnpm exec tsc --noEmit` and `pnpm lint`. Then drive Settings → General and upload a logo. Expected: it still works, a 5 MB png is still rejected with the 4 MB message, and replacing the logo still deletes the old file from `STORAGE_PATH`.

### Task 3: Shared rich text helpers, schema, and `syncEditorAttachments`

**Files:**
- Create: `lib/rich-text.ts` (no server imports, used on both sides)
- Create: `schema/rich-text.ts`
- Create: `actions/rich-text.ts`

**Interfaces:**
- Produces, in `lib/rich-text.ts`:
  - `getRichTextPlainText(value: Value | null | undefined): string` walks text leaves, joins blocks with `\n`, and trims.
  - `isRichTextEmpty(value): boolean` is true when the plain text is empty **and** there are no media, date, emoji, or divider nodes.
  - `normalizeRichTextValue(value): Value | null` returns `null` when `isRichTextEmpty`, otherwise the value.
  - `collectAttachmentIds(value): string[]` reads `attachmentId` from every node, deduped.
  - `hasPendingUploads(value): boolean` is true when any node has type `KEYS.placeholder`.
  - `countRichText(value): { words: number; characters: number }`.
- Produces, in `schema/rich-text.ts`:
  - `richTextSchema = z.array(z.any()).nullable()` refined with `!hasPendingUploads` and the message "Wait for uploads to finish"
  - `requiredRichTextSchema(message = 'Required')`, which also refines `!isRichTextEmpty`
- Produces, in `actions/rich-text.ts` (plain async, server only, no `Client` wrapper):
  - `syncEditorAttachments(tx: Prisma.TransactionClient, input: { uploadKey: string; referenceId: string; content: Value | null; ability: AppAbility }): Promise<void>`
  - It collects the ids. When any of them are drafts, it checks `ability.can(uploadAction, permission)` for the key and throws `Error('Not allowed to attach these files')` if that fails. It moves rows where `id in ids`, `moduleName = uploadKey`, and `referenceId startsWith 'draft:'` to `referenceId`. It then calls `deleteFileAttachmentRows` for rows of `uploadKey` + `referenceId` whose id isn't in `ids`. The object key isn't renamed, because the row's `disk` + `key` still locate it.

- [ ] **Step 1:** Write the three files.
- [ ] **Step 2:** Run `pnpm exec tsc --noEmit` and `pnpm lint`. Expected: clean. The behaviour is checked in Task 10.

### Task 4: Editor core: kits, feature switches, context, modes

**Files:**
- Add via shadcn: `@plate/basic-blocks-kit`, `@plate/code-block-kit`, `@plate/callout-kit`, `@plate/toggle-kit`, `@plate/list-kit`, `@plate/align-kit`, `@plate/line-height-kit`, `@plate/indent-kit`, `@plate/font-kit`, `@plate/link-kit`, `@plate/media-kit`, `@plate/date-kit`, `@plate/emoji-kit`, `@plate/autoformat-kit`, `@plate/dnd-kit`, `@plate/block-menu-kit`, `@plate/slash-kit`, `@plate/fixed-toolbar-kit`, `@plate/floating-toolbar-kit`, `@plate/markdown-kit`, `@plate/exit-break-kit`, `@plate/block-placeholder-kit`. If a name isn't in the registry, list them with `pnpm dlx shadcn@latest search @plate` and take the closest kit.
- Delete: `lib/uploadthing.ts`, `hooks/use-upload-file.ts`, and run `pnpm remove uploadthing @uploadthing/react`
- Create: `components/editor/editor-kit.tsx`, `contexts/rich-text-editor.ts`, `hooks/use-rich-text-features.ts`, `components/editor/rich-text-editor.tsx`

**Interfaces:**
- Consumes: Task 1 constants.
- Produces:
  - `resolveRichTextFeatures(overrides?: Partial<RichTextFeatures>): RichTextFeatures` (in `hooks/use-rich-text-features.ts`, exported next to the hook)
  - `useRichTextFeatures(): RichTextFeatures` reads the context.
  - `buildEditorKit({ features, mode }: { features: RichTextFeatures; mode: RichTextMode })` returns a plugin array. In `view` mode it returns every node plugin with **all features on**, and leaves out the toolbars, slash, dnd, block menu, autoformat, and placeholder kits. In `edit` mode it leaves out each kit whose feature is off.
  - `RichTextEditorContext` / `RichTextEditorContextValue = { mode: RichTextMode; uploadKey?: string; referenceId: string; features: RichTextFeatures; limits: FileAttachmentLimit[] }`, plus `useRichTextEditorContext()`.
  - `RichTextEditor` props, as a discriminated union so `uploadKey` is required while any upload feature is on:
    ```ts
    type RichTextEditorBaseProps = {
      value: Value | null
      onChange?: (value: Value | null) => void
      mode?: RichTextMode
      placeholder?: string
      isDisabled?: boolean
      referenceId: string
      className?: string
      onUploadingChange?: (isUploading: boolean) => void
    }
    type NoUploadFeatures = { image: false; video: false; audio: false; file: false }
    export type RichTextEditorProps = RichTextEditorBaseProps &
      (
        | { uploadKey: string; features?: Partial<RichTextFeatures> }
        | { uploadKey?: undefined; features: Partial<RichTextFeatures> & NoUploadFeatures }
      )
    ```
  - `onChange` sends `normalizeRichTextValue(editor.children)`. A `null` value seeds one empty paragraph.
  - `mode`, `features`, and `isDisabled` changes rebuild the editor (key the `Plate` on them). The value stays the same.

- [ ] **Step 1:** Add the kits, then remove UploadThing and fix any imports that break (`media-placeholder-node.tsx` gets a temporary `TODO:` stub until Task 5).
- [ ] **Step 2:** Strip AI, comment, suggestion, and table references from the kits that came in (`slash-kit`, `block-menu-kit`, the toolbar buttons). Mark each strip with `//* ai and tables come later` so they're easy to find.
- [ ] **Step 3:** Write `editor-kit.tsx` (always include `TrailingBlockPlugin` from `platejs` in edit mode), the context, the features hook, and `RichTextEditor`. Use `usePlateEditor` with `plugins: buildEditorKit(...)`, `readOnly` in view mode, and `EditorContainer`/`Editor` from `components/ui/editor.tsx`.
- [ ] **Step 4:** Point `app/examples/_components/example-rich-text-editor.tsx` at `<RichTextEditor uploadKey='opportunity-activities' referenceId='example' />`. Run `pnpm dev` and open `/examples/rich-text-editor`. Expected: typing works, headings work through Markdown (`# `), `features={{ headings: false }}` stops `# ` from making a heading, and `mode='view'` shows no caret or drag handles.
- [ ] **Step 5:** Run `pnpm exec tsc --noEmit` and `pnpm lint`.

### Task 5: Uploads through file attachments

**Files:**
- Create: `hooks/use-editor-upload.ts`
- Modify: `components/ui/media-placeholder-node.tsx`, the media kit's placeholder config, and `components/ui/media-toolbar-button.tsx` (insert by URL, embed)

**Interfaces:**
- Consumes: `uploadFileAttachment` and `buildFileAttachmentUrl` (`lib/file-attachment.ts`), `findFileAttachmentLimit`, `useRichTextEditorContext`
- Produces: `useEditorUpload()` returns `{ uploadFile(file: File): Promise<FileAttachment | null>; isUploading: boolean; progress: number; uploadingFile?: File; uploadedFile?: FileAttachment }`. It checks the file against the context's limits first. A miss shows a toast with "`<name>`: `<label>` must be `<n>`MB or less" or "`<name>`: type not allowed" and returns `null`. A route error shows `toast.error(err.message)` and returns `null`. A missing `uploadKey` throws, which is a dev error.
- Uploaded node: `{ type, url: buildFileAttachmentUrl(id), attachmentId: id, name, isUpload: true, ... }`. `attachmentId` is the field `collectAttachmentIds` reads.

- [ ] **Step 1:** Write `use-editor-upload.ts` and swap `useUploadFile` for it in the placeholder node. On a `null` result, remove the placeholder node with `editor.tf.withoutSaving`, so undo never brings back a dead placeholder. Report uploading state up through `onUploadingChange` (a context callback).
- [ ] **Step 2:** Limit each placeholder's `accept` to that kind's types from the context limits.
- [ ] **Step 3:** Drive these checks:
  - A 2 MB png uploads, `STORAGE_PATH/opportunity-activities/example/...` appears, and the image renders from `/api/file-attachments/<id>`.
  - A 12 MB png shows a toast and leaves no node behind.
  - A pasted screenshot uploads, and the JSON has no `data:` url.
  - YouTube and Vimeo URLs embed, and an image URL inserts without uploading.
  - A PDF shows as a file node with its name.
  - Switching to `uploadKey='settings'` with an image gives a toast with the route's message (the settings key allows only 4 MB).
- [ ] **Step 4:** Run `pnpm exec tsc --noEmit` and `pnpm lint`.

### Task 6: Fixed toolbar, floating toolbar, Notion colors

**Files:**
- Modify: `components/ui/fixed-toolbar-buttons.tsx` (comes with the kit), `components/ui/floating-toolbar-buttons.tsx`, `components/ui/font-color-toolbar-button.tsx`
- Create: `components/ui/rich-text-color-menu.tsx`

**Interfaces:**
- Consumes: `useRichTextFeatures`, `RICH_TEXT_COLORS`
- Produces: `RichTextColorMenu({ tooltip, children })`, a dropdown with two sections, **Color** and **Background**. Each row shows an "A" in a swatch (text color, or background fill) and the color name. The current color gets a check. `Default` removes the mark. The fixed toolbar's text-color and background buttons open the same menu.

- [ ] **Step 1:** Fixed toolbar order, with groups split by separators and each item hidden when its feature is off:
  - undo/redo
  - insert, turn into
  - font size − / +
  - bold, italic, underline, strikethrough, inline code, kbd, superscript, subscript
  - color menu, highlight
  - link
  - align, line height
  - bulleted, numbered, to-do
  - indent, outdent
  - emoji, image, video, audio, file, date
  - (pushed right) info, full screen

  Info and full screen are placeholders until Tasks 7 and 8.
- [ ] **Step 2:** Floating toolbar order: turn into | bold, italic, underline, strikethrough, inline code, kbd, superscript, subscript | link | color menu.
- [ ] **Step 3:** Drive: every button applies and removes its format, both toolbars' color menus show 10 named swatches per section, Default clears, `features={{ textColor: false, backgroundColor: false, highlight: false }}` hides the menu and the highlight button, and the floating toolbar doesn't appear in view mode.
- [ ] **Step 4:** Run `pnpm exec tsc --noEmit` and `pnpm lint`.

### Task 7: Slash menu, info dialog, right-click block menu

**Files:**
- Modify: `components/ui/slash-node.tsx`, `components/ui/block-context-menu.tsx`, `components/ui/insert-toolbar-button.tsx`, `components/ui/turn-into-toolbar-button.tsx`
- Create: `components/editor/rich-text-insert-items.tsx`, `components/editor/rich-text-info-dialog.tsx`

**Interfaces:**
- Produces: `RICH_TEXT_INSERT_GROUPS: { group: 'Basic blocks' | 'Advanced blocks' | 'Media' | 'Inline'; items: { value: string; label: string; keywords: string[]; icon: ReactNode; feature?: RichTextFeature; onSelect: (editor) => void }[] }[]`. The groups and items match the spec's table exactly. The slash menu, the Insert button, and Turn into (block items only) all read this list, filtered by `features`.
- Produces: `RichTextInfoDialog({ open, onOpenChange })` with three sections:
  - **Keyboard shortcuts:** each mark and action with its `Kbd` keys, reading the shortcuts configured in the kits (bold `mod+b`, code `mod+e`, strikethrough `mod+shift+x`, subscript `mod+comma`, superscript `mod+period`, highlight `mod+shift+h`, undo, redo, link `mod+k`, slash `/`).
  - **Markdown shortcuts:** `# `, `## `, `### `, `- `, `1. `, `[] `, `> `, ` ``` `, `---`, `**b**`, `*i*`, `` `c` ``, `~~s~~`, `==h==`.
  - **Upload limits:** one row per kind from the context limits, showing label, extensions, and max MB.

  Rows whose feature is off are hidden.

- [ ] **Step 1:** Build the shared item list and rewire the slash menu, Insert, and Turn into to read it. Add a last slash row, "Keyboard shortcuts" (keywords `help`, `shortcut`, `info`), that opens the dialog.
- [ ] **Step 2:** Trim the block context menu to: turn into, duplicate, delete, align, indent and outdent. Each is hidden when its feature is off.
- [ ] **Step 3:** Drive these checks:
  - `/` shows the four groups.
  - `/head` shows only the headings.
  - `/xyz` shows the empty state.
  - Enter inserts the selected item.
  - Esc closes the menu.
  - `features={{ callout: false }}` removes Callout from the slash menu, Insert, and Turn into.
  - Right-clicking a block shows the trimmed menu.
  - The info dialog lists the limits from Task 1.
- [ ] **Step 4:** Run `pnpm exec tsc --noEmit` and `pnpm lint`.

### Task 8: Word count and full screen

**Files:**
- Modify: `components/editor/rich-text-editor.tsx`
- Create: `components/editor/rich-text-footer.tsx`

**Interfaces:**
- Consumes: `countRichText`
- Produces: `RichTextFooter`, shown in edit mode when `wordCount` is on, displaying "`<n>` words · `<n>` characters". It recounts from `editor.children` on change, debounced at 300 ms with `use-debounce`.
- Full screen is state inside `RichTextEditor`, shared with the toolbar button through the context (`isFullScreen`, `toggleFullScreen`). When on, the editor wrapper becomes `fixed inset-0 z-50 bg-background` and the body scroll is locked. Esc exits, but only when no menu or dialog is open.

- [ ] **Step 1:** Implement both.
- [ ] **Step 2:** Drive these checks:
  - "Hello world" shows 2 words · 11 characters.
  - The full screen button fills the window, and Esc exits.
  - Esc while the slash menu is open closes the menu, not full screen.
  - `features={{ wordCount: false, fullScreen: false }}` hides both.
- [ ] **Step 3:** Run `pnpm exec tsc --noEmit` and `pnpm lint`.

### Task 9: `RichTextEditorField`

**Files:**
- Create: `components/forms/rich-text-editor-field.tsx`
- Modify: `types/common.ts` (only if a `RichTextEditorExtendedProps` type is needed)

**Interfaces:**
- Consumes: `RichTextEditor`, `RichTextEditorProps`, `RICH_TEXT_DRAFT_PREFIX`
- Produces:
  ```ts
  type RichTextEditorFieldProps<T extends FieldValues, N extends FieldPath<T>> = {
    control: Control<T>
    name: N
    label?: string
    placeholder?: string
    description?: string
    isRequired?: boolean
    isHideLabel?: boolean
    mode?: RichTextMode
    referenceId?: string //* leave out on create, a draft id is made
    extendedProps?: FormExtendedProps & { editorProps?: { isDisabled?: boolean; className?: string } }
  } & Pick<RichTextEditorProps, 'uploadKey' | 'features'>
  ```
  The layout matches `TextareaField` (`Controller`, `Field`, `FieldLabel`, `FieldDescription`, `FieldError`). When `referenceId` is missing, the draft id is `RICH_TEXT_DRAFT_PREFIX + createId()` from a `useState` initializer, so it stays stable across renders. While an upload runs, the field calls `field.onChange` again when it finishes, so `richTextSchema` re-validates.

- [ ] **Step 1:** Write the field.
- [ ] **Step 2:** Run `pnpm exec tsc --noEmit` and `pnpm lint`. It's driven in Task 10.

### Task 10: Test page, example save action, end-to-end check

**Files:**
- Modify: `app/examples/rich-text-editor/page.tsx`, `app/examples/_components/example-rich-text-editor.tsx`
- Modify: `schema/examples.ts`, `actions/example.ts`

**Interfaces:**
- Consumes: `RichTextEditorField`, `requiredRichTextSchema`, `richTextSchema`, `syncEditorAttachments`, `getRichTextPlainText`
- Produces:
  - `exampleRichTextFormSchema = z.object({ body: requiredRichTextSchema(), notes: richTextSchema })`
  - `saveExampleRichTextClient = action.use(authenticationMiddleware).inputSchema(exampleRichTextFormSchema).action(...)`. It runs `db.$transaction(tx => syncEditorAttachments(tx, { uploadKey: 'opportunity-activities', referenceId: 'example', content: body, ability: ctx.ability }))` and returns the usual envelope, `action: 'SAVE_EXAMPLE_RICH_TEXT'`, with `data: { body, notes, bodyText }`.
  - Page layout:
    - a form with `body` (all features, `referenceId` left out so it starts as a draft) and `notes` (`features={{ video: false, audio: false }}`, same key)
    - a Save button (`LoadingButton`)
    - a "Saved" panel rendering both values with `mode='view'`
    - the `bodyText` in a `<pre>`

  After the first save, the page passes `referenceId='example'` to `body`.

- [ ] **Step 1:** Build it.
- [ ] **Step 2:** Drive the full check, watching `STORAGE_PATH/opportunity-activities/` as you go:
  1. Upload an image into body (it's a draft row), then save. The row's `referenceId` becomes `example`, and the view panel shows the image.
  2. Delete the image, then save. The row and the file are gone.
  3. Upload an image and save. Delete it, undo, then save. The file still exists.
  4. Save during an upload. You get "Wait for uploads to finish".
  5. Save with body holding only spaces. You get "Required". Notes left empty saves as `null`.
  6. Insert a video into body, save, then reload with body set to `features={{ video: false }}`. The view panel still renders the video, and editing and saving keep the video node in the JSON.
  7. Set an old draft row's `uploadedAt` to 2 days ago in `pnpm db:studio`, then upload anything. That row and its file are gone.
- [ ] **Step 3:** Run `pnpm exec tsc --noEmit` and `pnpm lint`.

### Task 11: Docs and final verification

**Files:**
- Modify: `CLAUDE.md`, adding a short "Rich text editor" section using the concise-docs skill. It covers where the kits live, `features`, `uploadKey` registration (the three maps), calling `syncEditorAttachments` in the upsert, storing `bodyText`, `null` for empty, and that AI and tables come later.

- [ ] **Step 1:** Write the section.
- [ ] **Step 2:** Run `pnpm format`, `pnpm lint`, and `pnpm build`. Expected: all pass. Report any failure with its output.
- [ ] **Step 3:** Run `code -r` on every changed file and hand over for the user's review and commit.
