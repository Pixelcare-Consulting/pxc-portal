# Rich text editor design

## Why

The portal needs a Notion-style rich text editor for long content, starting with `OpportunityActivity.body`. The same component has to edit inside a form and show the saved content on a view page. This work builds the editor, a reusable `RichTextEditorField`, and a test page. Wiring it into a real module comes later.

## Goals

- One `RichTextEditor` component with two modes: `edit` and `view`.
- `RichTextEditorField` that works like the other fields in `components/forms/`.
- Uploads go through the portal's own file attachments, not UploadThing.
- Removing a file from the content removes it from storage once the record saves.
- Built the Plate way: one plugin kit per feature, editor state through Plate hooks, custom logic in custom hooks.

## Non-goals (later)

AI, tables, and column layouts come in a later round, so the structure must leave room for them. Comments, suggestions, and import or export are out. No @mentions and no character limit.

## Anti-goals

- Content that can't round-trip exactly: what was saved has to come back the same way.
- Base64 images inside the stored JSON.
- A file deleted from storage while a saved record still points at it.

## Features

**Fixed toolbar (edit mode)**, holding every feature: undo and redo, insert, turn into, font size up and down, bold, italic, underline, strikethrough, inline code, keyboard input, superscript, subscript, text color, background color, highlight, link, align, line height, bulleted list, numbered list, to-do list, indent, outdent, emoji, image, video, audio, file, date, full screen, and an info button.

**Floating toolbar** on text selection: turn into, bold, italic, underline, strikethrough, inline code, keyboard input, superscript, subscript, link, and a color menu. The color menu lists text and background colors the way Notion does: a swatch showing the color plus its name (Default, Gray, Brown, Orange, Yellow, Green, Blue, Purple, Pink, Red). The fixed toolbar's color menus use the same list.

**Blocks:** paragraph, headings 1 to 3, blockquote, callout, toggle, code block (with syntax highlighting), divider, bulleted, numbered and to-do lists, image, video, audio, file (PDF), and embed (YouTube and Vimeo by URL).

**Inline:** link, date, emoji, inline code, keyboard input.

**Slash menu.** Typing `/` opens it, and typing more filters it by label and keywords. Everything you can insert from the toolbar is in it, grouped as:

| Group | Items |
|---|---|
| Basic blocks | Text, Heading 1, Heading 2, Heading 3, Bulleted list, Numbered list, To-do list, Blockquote |
| Advanced blocks | Toggle, Callout, Code block, Divider |
| Media | Image, Video, Audio, File, Embed |
| Inline | Date, Emoji, Link, Inline code |

The menu ends with a "Keyboard shortcuts" row that opens the info dialog.

**Info dialog.** It opens from the toolbar info button and the slash menu. It lists the keyboard shortcuts, the Markdown shortcuts (`# `, `- `, `1. `, `[] `, `> `, ` ``` `, `---`), and the upload limits.

**Right-click block menu.** Turn into, duplicate, delete, align, and indent for the block under the cursor. Uses the installed `block-context-menu.tsx`.

**Editing helpers.** Markdown shortcuts (autoformat), drag handle to move blocks, block selection, placeholder text on an empty line, paste handling (HTML and Markdown keep their formatting, pasted or dropped files upload), exit break, and a trailing empty line.

**Footer (edit mode).** Word and character count.

**Full screen.** A toolbar button that expands the editor to fill the window. Esc or the button again closes it.

**View mode.** The same plugins in a read-only editor, with no toolbars, no slash menu, no drag handles, and no footer. Toggles still open and close, and links still work.

## Feature switches

Each editor can turn features on or off by name. `features` is an object merged over `DEFAULT_RICH_TEXT_FEATURES` ([constants/rich-text.ts](../../../constants/rich-text.ts)), so you only list what differs:

```tsx
<RichTextEditorField control={form.control} name='body' features={{ video: false, audio: false, embed: false }} />
```

- **Names:** `headings`, `blockquote`, `callout`, `toggle`, `codeBlock`, `divider`, `lists`, `todo`, `link`, `date`, `emoji`, `image`, `video`, `audio`, `file`, `embed`, `fontSize`, `textColor`, `backgroundColor`, `highlight`, `strikethrough`, `inlineCode`, `kbd`, `superscript`, `subscript`, `align`, `lineHeight`, `indent`, `autoformat`, `dragAndDrop`, `blockMenu`, `slashMenu`, `fixedToolbar`, `floatingToolbar`, `wordCount`, `fullScreen`. Paragraph, bold, italic, underline, undo and redo are always on.
- **Defaults:** every feature above is on. AI, tables and layouts join the list later with a default of off, so turning them on is one entry.
- **Turning one off** removes it everywhere at once: its plugin, its toolbar buttons, its slash items, its autoformat rule, and its rows in the info dialog. `hooks/use-rich-text-features.ts` resolves the merged map once, and each toolbar, menu and kit reads from it.
- **View mode always loads every node plugin**, whatever is switched off, so a record saved with a feature that's later turned off still shows correctly.
- Both `RichTextEditor` and `RichTextEditorField` take the prop.

## Storage

- The stored value is the Plate JSON (`Value`). An editor holding only an empty paragraph saves as `null`.
- `OpportunityActivity.body` becomes `Json?`. Its comment changes from "rich text html" to Plate JSON. `bodyText` stays and holds the plain text, filled on the server from the JSON, for search and list previews.
- HTML, if ever needed (email, a Stimulsoft report), is made from the JSON with Plate's `serializeHtml` and never stored.

## Uploads

**Route.** Image, video, audio and file uploads use `uploadFileAttachment` ([lib/file-attachment.ts](../../../lib/file-attachment.ts)) to `POST /api/file-attachments`, with progress shown on the placeholder node. The node's `url` is `buildFileAttachmentUrl(id)`, and the node also stores the attachment `id`. Reading goes through `GET /api/file-attachments/[id]`, which already checks the module's view permission.

**Limits** (editor only, the attachment tab keeps its 4 MB):

| Kind | Types | Max |
|---|---|---|
| Image | png, jpeg, webp, gif | 10 MB |
| Video | mp4, webm | 100 MB |
| Audio | mp3, wav, ogg, m4a | 25 MB |
| File | pdf | 10 MB |

They live in [constants/file-attachment.ts](../../../constants/file-attachment.ts), are checked before upload on the client, checked again in the route, and listed in the info dialog. The route picks limits by upload key (below).

**Upload key.** Each editor takes an `uploadKey` prop, for example `uploadKey='opportunity-activities'`. It becomes the attachment's `moduleName`, so each module keeps its own files, permission, and limits. Any key can be passed, but the route only accepts a key registered in [constants/file-attachment.ts](../../../constants/file-attachment.ts):

- `FILE_ATTACHMENT_MODULES` gets the key.
- `FILE_ATTACHMENT_MODULE_PERMISSIONS` and `FILE_ATTACHMENT_MODULE_UPLOAD_ACTIONS` say which permission and action can upload and read it.
- A new `FILE_ATTACHMENT_MODULE_LIMITS` map says which limits apply. Editor keys point at the shared editor limits above, and a key can have its own.

An unregistered key fails on upload with the route's existing 403, so a typo shows up the first time you test. `uploadKey` is required only when an upload feature (`image`, `video`, `audio`, `file`) is on, which the prop types enforce. This round registers `opportunity-activities` (opportunities permission, `edit` to upload), and the test page uses it.

**Draft uploads.** A new record has no code yet, so its uploads get `referenceId: 'draft:<cuid>'`. The field makes the draft id once per form.

**Clean up on save.** A server helper, `syncEditorAttachments(tx, { uploadKey, referenceId, content, ability })`, runs inside a module's upsert transaction:

1. Collect the attachment ids found in the content.
2. Point any `draft:` attachments in that list at the real record. Only drafts under the same upload key can be moved, and only by someone who has that key's upload permission. Who uploaded the draft doesn't matter.
3. Delete that record's attachments in the module that the content no longer uses, both the row and the file on disk, the same way `upsertSetting` does.

Undo keeps working, because nothing is deleted until the save. Cancelling an edit deletes nothing.

**Old drafts.** Each upload deletes `draft:` attachments older than 24 hours, row and file. There's no cron job.

## Structure

- `components/editor/plugins/<feature>-kit.tsx`: one kit per feature (basic blocks, marks, font, align, line height, indent, list, link, media, callout, toggle, code block, date, emoji, autoformat, dnd, block menu, slash, fixed and floating toolbars, markdown, exit break, trailing block). New kits come from `pnpm dlx shadcn@latest add @plate/<kit>` and are trimmed only where this design asks.
- `components/editor/editor-kit.tsx`: the full plugin list for edit mode. View mode uses the same list with the toolbar, slash, dnd and block menu plugins left out.
- `components/editor/rich-text-editor.tsx`: `RichTextEditor` with props `value`, `onChange`, `mode`, `placeholder`, `isDisabled`, `features`, `uploadKey`, `referenceId`, `className`.
- `contexts/rich-text-editor.ts`: `RichTextEditorContext` holding `mode`, `uploadKey`, `referenceId`, the resolved features, and the limits for that key, read by the upload hook and the info dialog.
- `hooks/use-editor-upload.ts`: replaces `hooks/use-upload-file.ts`, uploading through `uploadFileAttachment`.
- `lib/rich-text.ts`: `getRichTextPlainText`, `isRichTextEmpty`, `collectAttachmentIds`, used on both client and server.
- `actions/rich-text.ts` (or inside `actions/file-attachment.ts`): `syncEditorAttachments`.
- `schema/rich-text.ts`: `richTextSchema` (nullable Plate value) and a required variant that checks the plain text.
- `components/forms/rich-text-editor-field.tsx`: `RichTextEditorField` taking `control`, `name`, `label`, `description`, `placeholder`, `isRequired`, `isHideLabel`, `features`, `uploadKey`, `referenceId`, and `extendedProps`, laid out like `TextareaField`. On the field, `referenceId` is optional. Leaving it out makes a draft id.
- UploadThing goes: `lib/uploadthing.ts`, `hooks/use-upload-file.ts`, and the `uploadthing` and `@uploadthing/react` packages. AI, comment, suggestion and table UI files stay installed but unused.

## Test page

`/examples/rich-text-editor` (already hidden in production) holds a form with `RichTextEditorField`, a Save button, and a view-mode panel below showing what was saved. Saving calls a small `saveExampleRichText` action that runs `syncEditorAttachments` with `uploadKey: 'opportunity-activities'` and the reference `example`, then returns the value. The page keeps the saved value in its own state.

## Builder calls

- Read-only Plate editor for view mode rather than `PlateStatic`, so toggles stay interactive.
- `RichTextEditorContext` rather than plugin options, to match `contexts/` in this repo.
- Packages missing today (`@platejs/autoformat`, `@platejs/markdown`, `react-dnd`, and any others a kit needs) come in with their kits.
- Changing `body` from `String?` to `Json?` drops existing text in that column on `pnpm db:push`. That's fine in dev. Production has no rows yet.

## Verification

`pnpm lint`, `pnpm build`, and driving the test page: every toolbar item, the slash menu filter, the right-click menu, colors, full screen, the count, upload of each kind over and at its limit, remove-then-save deleting the file from disk, undo-after-remove keeping the image, and the view panel rendering the saved value.
