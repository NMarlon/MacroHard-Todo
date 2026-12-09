# Design: Issue #8 — Markdown Notes Rendering & Editing

## 1. Why a Shared Zero-Dependency AST Parser in `packages/core`

- **Structural XSS immunity**: Rendering typed AST nodes directly as React / React Native elements guarantees zero `dangerouslySetInnerHTML`, zero HTML injection, and zero script execution.
- **Cross-platform parity**: Desktop (`apps/desktop`) and Mobile (`apps/mobile`) parse the exact same Markdown grammar and URL sanitization rules.
- **Zero dependency risk**: Avoids Expo/React Native native-module incompatibilities and bundle bloat.

## 2. AST & Parser Contract (`packages/core/src/domain/markdown.ts`)

```ts
export type MarkdownInline =
  | { type: "text"; text: string }
  | { type: "bold"; children: MarkdownInline[] }
  | { type: "italic"; children: MarkdownInline[] }
  | { type: "strike"; children: MarkdownInline[] }
  | { type: "code"; text: string }
  | { type: "link"; label: string; href: string };

export interface MarkdownListItem {
  inlines: MarkdownInline[];
  checked?: boolean;
  lineIndex: number;
}

export type MarkdownBlock =
  | { type: "heading"; level: 1 | 2 | 3; inlines: MarkdownInline[] }
  | { type: "paragraph"; inlines: MarkdownInline[] }
  | { type: "blockquote"; inlines: MarkdownInline[] }
  | { type: "code_block"; lang?: string; code: string }
  | { type: "list"; ordered: boolean; items: MarkdownListItem[] }
  | { type: "hr" };
```

- `sanitizeMarkdownUrl(raw: string): string | null`:
  - Trims whitespace, rejects control chars (`[\u0000-\u001f\u007f]`), parses scheme via regex `/^(https?:\/\/|mailto:)/i`. Returns trimmed URL or `null`.
- `parseInline(text: string): MarkdownInline[]`:
  - Single left-to-right scanner (no catastrophic backtracking regexes): handles `` `code` ``, `[label](url)`, `**bold**`, `~~strike~~`, `*italic*`, and bare `https?://[^\s<>()]+` (trimming trailing punctuation like `.,;:!?` when unbalanced).
- `parseMarkdown(source: string): MarkdownBlock[]`:
  - Line-by-line state machine handling fenced code blocks (```` ``` ````), headings (`#{1,3}\s+`), horizontal rules, blockquotes (`>\s?`), unordered/task lists (`^\s*[-*+]\s+(?:\[([ xX])\]\s+)?`), ordered lists (`^\s*\d+\.\s+`), and paragraphs.
- `toggleMarkdownCheckbox(source: string, lineIndex: number): string`:
  - Preserves original line endings (`\r\n` vs `\n`), flips `[ ]` ↔ `[x]` on the matched checklist line only.

## 3. UI Integration

- **Desktop (`apps/desktop/src/components/task/MarkdownNotes.tsx`)**:
  - Local state `editing` (resets to `false` when `task.id` changes).
  - Compact top bar inside the notes `.detail-block` showing subtle label + `编辑` / `预览` toggle when notes exist (or while editing).
  - Preview clicks: links call `openUrl(href)` with `e.stopPropagation()`; checkboxes call `onChange(toggleMarkdownCheckbox(value, lineIndex))` with `e.stopPropagation()`; clicking elsewhere enters edit mode and focuses `<textarea>`.
  - Edit mode: `<textarea>` auto-sized with `min-height: 92px`, blur exits edit mode (unless clicking the toolbar button) when non-empty, `Escape` exits edit mode.
- **Mobile (`apps/mobile/src/components/MarkdownView.tsx` + `NotesSheetModal.tsx` + `app/task/[id].tsx`)**:
  - `MarkdownView` accepts `{ content: string; compact?: boolean; onToggleCheckbox?: (lineIndex: number) => void }`.
  - `NotesSheetModal`: in read mode (`!editing`), renders `<MarkdownView content={draft} onToggleCheckbox={...} />` (toggling a checkbox updates `draft` and immediately persists via `onSave(next)` so closing never loses the check!). Top-left button toggles between `编辑` and `预览`.
  - `app/task/[id].tsx`: inline notes preview box renders `<MarkdownView content={task.notes} compact />` clipped to max height `132` with the existing `打开` CTA so the detail page shows formatted Markdown cleanly.

## 4. Compatibility & Rollback

- Pure UI + pure `packages/core/src/domain/markdown.ts` helper; zero changes to `DB`, `Task`, `mergeDB`, or `normalizeDb`.
