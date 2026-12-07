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

const SAFE_URL_RE = /^(?:https?:\/\/|mailto:)/i;
const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/;

/**
 * 严格校验 Markdown 链接 URL：仅允许 http(s):// 与 mailto:，
 * 拦截 javascript: / data: / vbscript: 等不安全协议。
 */
export function sanitizeMarkdownUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || CONTROL_CHAR_RE.test(trimmed)) return null;
  if (!SAFE_URL_RE.test(trimmed)) return null;
  return trimmed;
}

function pushText(out: MarkdownInline[], text: string) {
  if (!text) return;
  const last = out[out.length - 1];
  if (last && last.type === "text") {
    last.text += text;
  } else {
    out.push({ type: "text", text });
  }
}

function trimBareUrlTrailing(raw: string): { url: string; trailing: string } {
  let url = raw;
  let trailing = "";
  while (url.length > 0) {
    const ch = url[url.length - 1];
    if (ch === "." || ch === "," || ch === ";" || ch === ":" || ch === "!" || ch === "?") {
      trailing = ch + trailing;
      url = url.slice(0, -1);
    } else if (ch === ")") {
      const opens = (url.match(/\(/g) ?? []).length;
      const closes = (url.match(/\)/g) ?? []).length;
      if (closes > opens) {
        trailing = ch + trailing;
        url = url.slice(0, -1);
      } else {
        break;
      }
    } else {
      break;
    }
  }
  return { url, trailing };
}

/**
 * 单遍从左到右扫描解析行内 Markdown（无回溯风险，原始 HTML 保持纯文本节点）。
 */
export function parseInline(input: string, depth = 0): MarkdownInline[] {
  const out: MarkdownInline[] = [];
  const len = input.length;
  let i = 0;

  while (i < len) {
    // 1. Inline code: `...`
    if (input[i] === "`") {
      const end = input.indexOf("`", i + 1);
      if (end > i + 1) {
        out.push({ type: "code", text: input.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    // 2. Markdown link: [label](url) with balanced parentheses support
    if (input[i] === "[") {
      const closeBracket = input.indexOf("]", i + 1);
      if (closeBracket > i + 1 && input[closeBracket + 1] === "(") {
        let depthParen = 1;
        let p = closeBracket + 2;
        while (p < len && depthParen > 0) {
          if (input[p] === "(") depthParen += 1;
          else if (input[p] === ")") depthParen -= 1;
          p += 1;
        }
        const closeParen = depthParen === 0 ? p - 1 : -1;
        if (closeParen > closeBracket + 2) {
          const label = input.slice(i + 1, closeBracket);
          const rawHref = input.slice(closeBracket + 2, closeParen);
          const safeHref = sanitizeMarkdownUrl(rawHref);
          if (safeHref) {
            out.push({ type: "link", label, href: safeHref });
          } else {
            // 不安全链接降级为纯文本（绝不生成可点击链接）
            pushText(out, label);
          }
          i = closeParen + 1;
          continue;
        }
      }
    }

    // 3. Bold: **...**
    if (depth < 4 && input[i] === "*" && input[i + 1] === "*") {
      const end = input.indexOf("**", i + 2);
      if (end > i + 2) {
        out.push({
          type: "bold",
          children: parseInline(input.slice(i + 2, end), depth + 1),
        });
        i = end + 2;
        continue;
      }
    }

    // 4. Strikethrough: ~~...~~
    if (depth < 4 && input[i] === "~" && input[i + 1] === "~") {
      const end = input.indexOf("~~", i + 2);
      if (end > i + 2) {
        out.push({
          type: "strike",
          children: parseInline(input.slice(i + 2, end), depth + 1),
        });
        i = end + 2;
        continue;
      }
    }

    // 5. Italic: *...* (single asterisk, not followed by whitespace)
    if (
      depth < 4 &&
      input[i] === "*" &&
      input[i + 1] !== "*" &&
      input[i + 1] !== " " &&
      input[i + 1] !== undefined
    ) {
      let end = input.indexOf("*", i + 1);
      while (end !== -1 && input[end - 1] === " ") {
        end = input.indexOf("*", end + 1);
      }
      if (end > i + 1) {
        out.push({
          type: "italic",
          children: parseInline(input.slice(i + 1, end), depth + 1),
        });
        i = end + 1;
        continue;
      }
    }

    // 6. Bare http(s):// autolink
    if (
      (input[i] === "h" || input[i] === "H") &&
      (input.slice(i, i + 8).toLowerCase() === "https://" ||
        input.slice(i, i + 7).toLowerCase() === "http://")
    ) {
      let end = i;
      while (end < len && !/[\s<>"'`]/.test(input[end])) {
        end += 1;
      }
      const raw = input.slice(i, end);
      const { url, trailing } = trimBareUrlTrailing(raw);
      const safeHref = sanitizeMarkdownUrl(url);
      if (safeHref) {
        out.push({ type: "link", label: safeHref, href: safeHref });
        if (trailing) pushText(out, trailing);
        i = end;
        continue;
      }
    }

    pushText(out, input[i]);
    i += 1;
  }

  return out;
}

const FENCE_RE = /^```([a-zA-Z0-9_+-]*)\s*$/;
const HEADING_RE = /^(#{1,3})\s+(.+)$/;
const HR_RE = /^(?:[-*_]\s*){3,}$/;
const BLOCKQUOTE_RE = /^>\s?(.*)$/;
const UNORDERED_ITEM_RE = /^\s*[-*+]\s+(.*)$/;
const CHECKBOX_PREFIX_RE = /^\[([ xX])\]\s+(.*)$/;
const ORDERED_ITEM_RE = /^\s*\d+\.\s+(.*)$/;

/** 将纯文本 Markdown 解析为安全的块级 AST，供桌面端与移动端共享渲染 */
export function parseMarkdown(source: string): MarkdownBlock[] {
  const normalized = source.replace(/\r\n?/g, "\n");
  const lines = normalized.split("\n");
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Skip blank lines
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Fenced code block
    const fenceMatch = FENCE_RE.exec(line.trim());
    if (fenceMatch) {
      const lang = fenceMatch[1] || undefined;
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1; // consume closing ```
      blocks.push({ type: "code_block", lang, code: codeLines.join("\n") });
      continue;
    }

    // Heading (#, ##, ###)
    const headingMatch = HEADING_RE.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3;
      blocks.push({
        type: "heading",
        level,
        inlines: parseInline(headingMatch[2].trim()),
      });
      i += 1;
      continue;
    }

    // Horizontal rule
    if (HR_RE.test(line.trim())) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    // Blockquote (merge consecutive > lines)
    if (BLOCKQUOTE_RE.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length) {
        const m = BLOCKQUOTE_RE.exec(lines[i]);
        if (!m) break;
        quoteLines.push(m[1]);
        i += 1;
      }
      blocks.push({
        type: "blockquote",
        inlines: parseInline(quoteLines.join("\n")),
      });
      continue;
    }

    // Unordered list / task checklist
    if (UNORDERED_ITEM_RE.test(line)) {
      const items: MarkdownListItem[] = [];
      while (i < lines.length) {
        const m = UNORDERED_ITEM_RE.exec(lines[i]);
        if (!m) break;
        const body = m[1];
        const cb = CHECKBOX_PREFIX_RE.exec(body);
        if (cb) {
          items.push({
            checked: cb[1].toLowerCase() === "x",
            inlines: parseInline(cb[2]),
            lineIndex: i,
          });
        } else {
          items.push({
            inlines: parseInline(body),
            lineIndex: i,
          });
        }
        i += 1;
      }
      blocks.push({ type: "list", ordered: false, items });
      continue;
    }

    // Ordered list
    if (ORDERED_ITEM_RE.test(line)) {
      const items: MarkdownListItem[] = [];
      while (i < lines.length) {
        const m = ORDERED_ITEM_RE.exec(lines[i]);
        if (!m) break;
        items.push({
          inlines: parseInline(m[1]),
          lineIndex: i,
        });
        i += 1;
      }
      blocks.push({ type: "list", ordered: true, items });
      continue;
    }

    // Paragraph (merge consecutive plain lines until blank or another block starter)
    const paraLines: string[] = [line];
    i += 1;
    while (i < lines.length) {
      const nextLine = lines[i];
      if (
        !nextLine.trim() ||
        FENCE_RE.test(nextLine.trim()) ||
        HEADING_RE.test(nextLine) ||
        HR_RE.test(nextLine.trim()) ||
        BLOCKQUOTE_RE.test(nextLine) ||
        UNORDERED_ITEM_RE.test(nextLine) ||
        ORDERED_ITEM_RE.test(nextLine)
      ) {
        break;
      }
      paraLines.push(nextLine);
      i += 1;
    }
    blocks.push({
      type: "paragraph",
      inlines: parseInline(paraLines.join("\n")),
    });
  }

  return blocks;
}

const CHECKBOX_LINE_RE = /^(\s*[-*+]\s+\[)([ xX])(\]\s+.*)$/;

/** 在纯文本 Markdown 中原地切换指定行的任务清单勾选状态（保留原换行风格） */
export function toggleMarkdownCheckbox(source: string, lineIndex: number): string {
  const useCRLF = source.includes("\r\n");
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  if (lineIndex < 0 || lineIndex >= lines.length) return source;
  const line = lines[lineIndex];
  const match = CHECKBOX_LINE_RE.exec(line);
  if (!match) return source;
  const nextMark = match[2].toLowerCase() === "x" ? " " : "x";
  lines[lineIndex] = `${match[1]}${nextMark}${match[3]}`;
  return lines.join(useCRLF ? "\r\n" : "\n");
}
