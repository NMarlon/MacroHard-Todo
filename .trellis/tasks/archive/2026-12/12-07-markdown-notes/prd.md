# Issue #8: Markdown Notes Rendering & Editing

## Goal & User Value

Allow users to write and read structured task notes (meeting bullets, checklists, code snippets, reference links) using Markdown across Desktop and Mobile while keeping `Task.notes` as plain text for seamless search, WebDAV sync, export, and AI/MCP interoperability.

## Confirmed Facts (Repository Evidence)

- `Task.notes` (`packages/core/src/domain/model.ts:59`) is an optional plain string (`notes?: string`).
- Desktop currently renders `task.notes` as a raw `<textarea className="notes-area">` in `apps/desktop/src/components/task/TaskDetail.tsx:919-928`.
- Mobile currently shows a plain-text preview in `apps/mobile/app/task/[id].tsx:691-718` and opens `apps/mobile/src/components/NotesSheetModal.tsx`, which already has a read/edit mode split (`editing` state, top-left Edit button, top-right Done button).
- Desktop opens external URLs via `@tauri-apps/plugin-opener` (`openUrl`, already imported in `SettingsPage.tsx:4`); Mobile opens external URLs via React Native `Linking.openURL`.
- Neither Desktop nor Mobile currently depends on third-party Markdown libraries; a shared zero-dependency AST parser in `packages/core` ensures identical syntax support, zero native dependency bloat, and structural XSS immunity across both platforms.

## Requirements

### R1. Shared Safe Markdown Parser (`packages/core/src/domain/markdown.ts`)
- **R1.1**: Implement `parseMarkdown(source: string): MarkdownBlock[]` supporting:
  - Headings (`#`, `##`, `###`)
  - Paragraphs (with soft line breaks preserved)
  - Blockquotes (`> ...`)
  - Fenced code blocks (```` ```lang ... ``` ````)
  - Unordered lists (`- `, `* `, `+ `) and ordered lists (`1. `)
  - Task checklist items (`- [ ] `, `- [x] ` / `- [X] `) carrying `lineIndex` and `checked`
  - Horizontal rules (`---`, `***`, `___`)
  - Inline formatting: bold (`**text**`), italic (`*text*`), strikethrough (`~~text~~`), inline code (`` `code` ``), Markdown links (`[label](url)`), and bare `https://` / `http://` autolinks.
- **R1.2 (XSS & URL Safety)**:
  - Never emit raw HTML or `dangerouslySetInnerHTML`; raw HTML tags (e.g. `<script>`, `<img onerror=...>`) remain inert plain text.
  - `sanitizeMarkdownUrl(raw)` strictly permits only `http:`, `https:`, and `mailto:` schemes; `javascript:`, `data:`, `vbscript:`, etc. are rejected and rendered as plain text.
- **R1.3 (Checklist Toggle Helper)**:
  - `toggleMarkdownCheckbox(source: string, lineIndex: number): string` toggles a checklist line between `[ ]` and `[x]` in place without mutating surrounding text.

### R2. Desktop Markdown Notes (`apps/desktop`)
- **R2.1**: Replace the raw `<textarea>` in `TaskDetail.tsx` with a `MarkdownNotes` component:
  - Non-empty notes default to **rendered Markdown preview**; empty notes show the placeholder prompt and enter edit mode on click.
  - Clicking rendered preview enters edit mode (except clicking a link opens it externally via `openUrl`, and clicking a checklist checkbox toggles the task item directly in preview mode).
  - Compact top-right toggle button switches between **Edit** and **Preview** (and blur / `Escape` returns to preview when non-empty).
- **R2.2**: Style headings, lists, checklists, blockquotes, inline code, code blocks, and links cleanly in `styles.css` for both light and dark themes.

### R3. Mobile Markdown Notes (`apps/mobile`)
- **R3.1**: Create `apps/mobile/src/components/MarkdownView.tsx` rendering `parseMarkdown(source)` natively with React Native components (headings, inline bold/italic/strike/code, fenced code blocks, lists, interactive checkboxes, blockquotes, horizontal rules, clickable `Linking.openURL` links).
- **R3.2**: Use `MarkdownView` in `NotesSheetModal.tsx` read mode (supporting checkbox toggling & link opening; top-left toggles Edit / Preview cleanly) and as a compact preview inside `apps/mobile/app/task/[id].tsx`.

### R4. Internationalization & Tests
- **R4.1**: Add `zh-CN` and `en` i18n keys (`task.notesPreview`, `task.notesEdit`, `task.markdownHint`) in `packages/core/src/i18n/{zh-CN,en}.ts`.
- **R4.2**: Add comprehensive Vitest tests in `packages/core/tests/markdown.test.ts` covering all block/inline constructs, XSS payloads (`<script>`, `javascript:`, `data:`, `vbscript:`), bare autolinks, nested/edge formatting, and `toggleMarkdownCheckbox`.

## Acceptance Criteria

1. `Task.notes` continues storing unmodified plain-text Markdown; search, sync, export, and `agent-bridge` require zero migration.
2. Headings, bold/italic/strikethrough, bullet/numbered lists, task checklists, inline code, fenced code blocks, blockquotes, and clickable `http(s)`/`mailto` links render cleanly on both Desktop and Mobile in light and dark themes.
3. XSS payloads (`<script>alert(1)</script>`, `[click](javascript:alert(1))`, `[x](data:text/html,...)`) are rendered inertly as text and never execute or open unsafe URLs.
4. Clicking a Markdown checklist checkbox in preview mode toggles `- [ ]` ↔ `- [x]` and persists immediately on both Desktop and Mobile.
5. `npm run verify -- --coverage` passes cleanly across all workspaces.

## Out of Scope

- Rich-text WYSIWYG toolbar or HTML tables / LaTeX / Mermaid rendering in task notes.
- Inline image rendering from external URLs inside notes (prevents tracking pixels & mixed-content issues; local file attachments already handle images).
