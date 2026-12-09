# Rich text editor

`RichTextEditor` is a Plate editor with two modes, `edit` and `view`, in [components/editor/rich-text-editor.tsx](../components/editor/rich-text-editor.tsx). Forms use `RichTextEditorField` from [components/forms/rich-text-editor-field.tsx](../components/forms/rich-text-editor-field.tsx), laid out like `TextareaField`. Try every feature at `/examples/rich-text-editor`.

```tsx
<RichTextEditorField control={form.control} name='body' uploadKey='activities' features={{ video: false }} />

<RichTextEditor mode='view' value={record.body} uploadKey='activities' referenceId={String(record.code)} />
```

## Storing the value

The editor saves Plate JSON in a `Json?` column, like `Activity.body`. An editor holding only an empty paragraph saves as `null`. Keep a plain text column next to it for search and list previews, filled on the server with `getRichTextPlainText`.

Validate with `richTextSchema` from [schema/rich-text.ts](../schema/rich-text.ts), or `requiredRichTextSchema()` for a required field. Both block a save while an upload is still running.

Never store HTML. If an email or report needs it, make it from the JSON with Plate's `serializeHtml`.

## Feature switches

`features` merges over `DEFAULT_RICH_TEXT_FEATURES` in [constants/rich-text.ts](../constants/rich-text.ts), so list only what differs. Every feature is on by default. Paragraph, bold, italic, underline, undo and redo can't be switched off.

Turning a feature off removes its plugin, its toolbar buttons, its slash menu items, its markdown shortcut and its rows in the info dialog. [components/editor/editor-kit.tsx](../components/editor/editor-kit.tsx) builds the plugin list from the switches, and the toolbars read them through `useRichTextEditor()`.

View mode loads every node plugin whatever is switched off. A record saved before a feature was turned off still shows correctly.

To add a feature, add its key to `RICH_TEXT_FEATURE_KEYS`, push its kit in `buildEditorKit`, and gate its buttons and info dialog rows on `features.<key>`.

## Uploads

Image, video, audio and file uploads go to `POST /api/file-attachments` through [hooks/use-editor-upload.ts](../hooks/use-editor-upload.ts). The node stores the attachment `id` and its URL, and `GET /api/file-attachments/[id]` serves it with the module's view permission.

**Upload key.** `uploadKey` becomes the attachment's `moduleName`. The route only accepts a key registered in [constants/file-attachment.ts](../constants/file-attachment.ts) under `FILE_ATTACHMENT_MODULES`, `FILE_ATTACHMENT_MODULE_PERMISSIONS`, `FILE_ATTACHMENT_MODULE_UPLOAD_ACTIONS` and `FILE_ATTACHMENT_MODULE_LIMITS`. An unregistered key gets a 403 on the first upload. The prop types make `uploadKey` required while any upload feature is on.

**Limits.** The editor allows images up to 10 MB, video up to 100 MB, audio up to 25 MB and PDF files up to 10 MB. The client checks them before upload and the route checks them again. `experimental.proxyClientMaxBodySize` in [next.config.ts](../next.config.ts) is `100mb` because the proxy cuts bodies at 10 MB by default. Restart the dev server after changing it.

**Drafts.** A new record has no code yet, so its uploads get `referenceId: 'draft:<cuid>'`. The field makes one draft id per form. Each upload deletes drafts older than 24 hours, so there's no cron job.

**Saving.** Call `syncEditorAttachments(tx, { uploadKey, referenceId, content, ability, moves })` from [lib/file-attachment-server.ts](../lib/file-attachment-server.ts) inside the record's upsert transaction, after the record has its code. It moves the content's drafts onto the record and deletes the record's attachments the content no longer uses, row and file. Undo keeps working because nothing is deleted until the save. [actions/example.ts](../actions/example.ts) shows the call.

**Draft files move on save.** Each draft file is copied from `<module>/draft_<cuid>/` to `<module>/<code>/`, and its row gets the new key. A disk copy can't roll back with the transaction, so make `const moves = createAttachmentMoves()` before the try. Call `moves.finish()` after the transaction to delete the draft copies, and `moves.undo()` in the catch to delete the new ones. An empty folder is removed after its last file goes.

## Toolbars and menus

| Part | File |
| --- | --- |
| Fixed toolbar | [components/ui/fixed-toolbar-buttons.tsx](../components/ui/fixed-toolbar-buttons.tsx) |
| Floating toolbar on a text selection | [components/ui/floating-toolbar-buttons.tsx](../components/ui/floating-toolbar-buttons.tsx) |
| Items shared by the insert, turn into, slash and right-click menus | [components/editor/rich-text-insert-items.tsx](../components/editor/rich-text-insert-items.tsx) |
| Right-click block menu | [components/ui/block-context-menu.tsx](../components/ui/block-context-menu.tsx) |
| Text and background colors | [components/editor/rich-text-color-menu.tsx](../components/editor/rich-text-color-menu.tsx), colors in `RICH_TEXT_COLORS` |
| Footer with word count, info and full screen | [components/editor/rich-text-footer.tsx](../components/editor/rich-text-footer.tsx) |
| Shortcuts and limits dialog | [components/editor/rich-text-info-dialog.tsx](../components/editor/rich-text-info-dialog.tsx) |
| AI buttons, coming soon | [components/editor/rich-text-ai-button.tsx](../components/editor/rich-text-ai-button.tsx) |

The fixed toolbar sits inside a `ScrollArea` with the editor body, capped at `70vh`. The toolbar sticks to the top of that scroll area, so only the body scrolls. In full screen the scroll area fills the space between the toolbar and the footer.

The floating toolbar holds turn into, the marks, link, color, align, outdent and indent. Each button follows the same feature switch as its fixed toolbar copy.

Every icon button has a tooltip. A button that is on, like Bold over bold text, uses `bg-primary/15` so it follows the theme.

The AI Commands button in the fixed toolbar and Ask AI in the floating toolbar are placeholders with a "Coming soon" badge. Clicking does nothing until the AI plugin is set up.

## Markdown shortcuts

The `autoformat` switch turns them all on or off.

- `#` to `######`, `-`, `1.`, `[]` and `>` work at the start of a line, then Space.
- ```` ``` ```` and `---` change as soon as you type them on an empty line.
- `**text**`, `*text*`, `` `text` `` and `~~text~~` apply when you type the closing mark.

Highlight has no markdown shortcut because people type `==` as plain text. Use the toolbar or `Mod+Shift+H`. For the same reason [autoformat-kit.tsx](../components/editor/plugins/autoformat-kit.tsx) no longer turns `==` into `≡`.

Two gaps are still open. `***text***` doesn't apply bold and italic. The space typed after `` `code` `` or a `[text](url)` link lands inside the mark.

## Focus after menus

Radix menus give focus back to their trigger when they close, which leaves the caret out of the editor. Two fixes handle it, so don't undo them:

- The insert menu runs its insert in `onCloseAutoFocus`, after the menu is gone. Inserting from `onSelect` lets the closing menu item take focus back when the mouse moves.
- `restoreEditorFocus(editor)` in [components/editor/transforms.ts](../components/editor/transforms.ts) puts the caret back by hand a frame later. Slate can think it still has focus and skip `editor.tf.focus()`. The emoji picker and the right-click menu use it.

After Delete in the right-click menu the caret goes to the end of the block above, or the start of the document when the first block went.

## Full screen

The footer button makes the wrapper `fixed inset-0 z-50`. The wrapper has `isolate`, so the sticky toolbar's `z-50` stays inside its own editor and can't paint over another editor in full screen. [hooks/use-rich-text-modal-safety.ts](../hooks/use-rich-text-modal-safety.ts) lets Esc leave full screen even when focus dropped to the page.
