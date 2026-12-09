# Implementation Plan: Issue #8 — Markdown Notes Rendering & Editing

## Ordered Checklist

### Step 1: Core Markdown Parser & i18n (`packages/core`)
- [ ] Create `packages/core/src/domain/markdown.ts` (`parseMarkdown`, `parseInline`, `sanitizeMarkdownUrl`, `toggleMarkdownCheckbox`, exported AST types).
- [ ] Export `./domain/markdown` from `packages/core/src/index.ts`.
- [ ] Add `zh-CN` and `en` i18n keys (`task.notesPreview`, `task.notesEdit`) in `packages/core/src/i18n/{zh-CN,en}.ts`.

### Step 2: Core Unit Tests (`packages/core/tests`)
- [ ] Create `packages/core/tests/markdown.test.ts` testing headings, paragraphs, blockquotes, fenced code blocks, ordered/unordered/task lists, inline bold/italic/strike/code/links/autolinks, strict XSS & URL scheme filtering (`javascript:`, `data:`, `vbscript:`, `<script>`), and `toggleMarkdownCheckbox` (both LF and CRLF).

### Step 3: Desktop Markdown Notes (`apps/desktop`)
- [ ] Create `apps/desktop/src/components/task/MarkdownNotes.tsx`.
- [ ] Wire `MarkdownNotes` into `apps/desktop/src/components/task/TaskDetail.tsx` replacing raw `<textarea className="notes-area">`.
- [ ] Add Markdown typography, code block, checklist, blockquote, and toolbar styles to `apps/desktop/src/styles.css` (light & dark themes).

### Step 4: Mobile Markdown Notes (`apps/mobile`)
- [ ] Create `apps/mobile/src/components/MarkdownView.tsx`.
- [ ] Update `apps/mobile/src/components/NotesSheetModal.tsx` to render `MarkdownView` in read mode, support interactive checklist toggling, and allow toggling Edit / Preview.
- [ ] Update `apps/mobile/app/task/[id].tsx` inline notes preview box to render compact `MarkdownView`.

### Step 5: Verification
- [ ] Run `npm run verify -- --coverage` across all workspaces.
