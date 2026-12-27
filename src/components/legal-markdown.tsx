import type { ReactNode } from "react";

/**
 * Renders the markdown held in `legal-defaults.ts` (and the admin-editable
 * `platform_settings.*_markdown` columns) as legal pages.
 *
 * Deliberately a small hand-rolled renderer rather than a markdown dependency:
 * these documents need four constructs and nothing else, and pulling a parser
 * into a page that is also a compliance artefact means auditing its HTML
 * output too. Supported:
 *
 *   # / ## / ###   headings — `#` is skipped because the page renders its own
 *                  <h1>, and a second one would break the one-h1-per-page rule
 *   - / 1.         unordered and ordered lists, one level of nesting
 *   | a | b |      pipe tables with a `| --- |` separator row
 *   **bold**       strong
 *   [label](href)  links, restricted to http(s), mailto and same-site paths
 *   `code`         inline code — used for cookie and storage key names
 *
 * Anything unrecognised falls through to a paragraph, so a malformed document
 * degrades to readable text instead of throwing.
 */

const INLINE_TOKENS = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\)|`[^`]+`)/g;

function renderInline(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const tokenRegex = new RegExp(INLINE_TOKENS.source, "g");
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={key++} className="font-semibold text-ink-900">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code key={key++} className="rounded bg-ink-100 px-1 py-0.5 font-mono text-[0.85em] text-ink-800">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("[")) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        const [, label, href] = linkMatch;
        const safeHref = href.startsWith("https://") || href.startsWith("http://") || href.startsWith("mailto:") || href.startsWith("/")
          ? href
          : "#";
        parts.push(
          <a
            key={key++}
            href={safeHref}
            target={safeHref.startsWith("http") ? "_blank" : undefined}
            rel={safeHref.startsWith("http") ? "noopener noreferrer" : undefined}
            className="font-medium text-brand-800 underline hover:text-brand-900"
          >
            {label}
          </a>,
        );
      } else {
        parts.push(token);
      }
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
}

/** Split a `| a | b |` row into trimmed cells. */
function tableCells(line: string): string[] {
  return line
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

/** True for the `| --- | :--: |` divider between a header row and its body. */
function isTableDivider(line: string): boolean {
  return /^\|?[\s:|-]+\|?$/.test(line) && line.includes("-") && line.includes("|");
}

interface ListItem {
  text: string;
  nested: boolean;
}

export function LegalMarkdown({ markdown }: { markdown: string }) {
  const lines = markdown.split("\n");
  const blocks: ReactNode[] = [];
  let bullets: ListItem[] = [];
  let ordered: ListItem[] = [];
  let key = 0;

  const flushBullets = () => {
    if (!bullets.length) return;
    // Group a run of nested items under the top-level item they follow, so
    // indentation in the source survives as a real <ul> inside an <li>.
    const groups: Array<{ text: string; children: string[] }> = [];
    for (const item of bullets) {
      if (item.nested && groups.length) groups[groups.length - 1].children.push(item.text);
      else groups.push({ text: item.text, children: [] });
    }
    blocks.push(
      <ul key={key++} className="my-3 list-disc space-y-2 pl-5 text-sm leading-7 text-ink-700">
        {groups.map((group, idx) => (
          <li key={idx}>
            {renderInline(group.text)}
            {group.children.length ? (
              <ul className="mt-1.5 list-disc space-y-1.5 pl-5">
                {group.children.map((child, childIdx) => (
                  <li key={childIdx}>{renderInline(child)}</li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>,
    );
    bullets = [];
  };

  const flushOrdered = () => {
    if (!ordered.length) return;
    blocks.push(
      <ol key={key++} className="my-3 list-decimal space-y-2 pl-5 text-sm leading-7 text-ink-700">
        {ordered.map((item, idx) => (
          <li key={idx}>{renderInline(item.text)}</li>
        ))}
      </ol>,
    );
    ordered = [];
  };

  const flushLists = () => {
    flushBullets();
    flushOrdered();
  };

  for (let index = 0; index < lines.length; index += 1) {
    const rawLine = lines[index];
    const line = rawLine.trim();

    if (!line) {
      flushLists();
      continue;
    }

    // --- tables -----------------------------------------------------------
    if (line.startsWith("|") && isTableDivider(lines[index + 1]?.trim() ?? "")) {
      flushLists();
      const header = tableCells(line);
      const body: string[][] = [];
      let cursor = index + 2;
      while (cursor < lines.length && lines[cursor].trim().startsWith("|")) {
        body.push(tableCells(lines[cursor].trim()));
        cursor += 1;
      }
      blocks.push(
        <div key={key++} className="my-4 w-full overflow-x-auto rounded-xl border border-ink-100">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="bg-ink-50">
                {header.map((cell, cellIdx) => (
                  <th
                    key={cellIdx}
                    scope="col"
                    className="border-b border-ink-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-ink-600"
                  >
                    {renderInline(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {body.map((row, rowIdx) => (
                <tr key={rowIdx} className="align-top">
                  {row.map((cell, cellIdx) => (
                    <td key={cellIdx} className="border-b border-ink-100 px-3 py-2 leading-6 text-ink-700 last:border-b-0">
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      index = cursor - 1;
      continue;
    }

    // --- lists ------------------------------------------------------------
    const indent = rawLine.length - rawLine.trimStart().length;
    if (line.startsWith("- ")) {
      flushOrdered();
      bullets.push({ text: line.slice(2), nested: indent >= 2 });
      continue;
    }
    const orderedMatch = line.match(/^\d+\.\s+(.*)$/);
    if (orderedMatch) {
      flushBullets();
      ordered.push({ text: orderedMatch[1], nested: indent >= 2 });
      continue;
    }
    flushLists();

    // --- headings and paragraphs -------------------------------------------
    if (line.startsWith("### ")) {
      blocks.push(
        <h3 key={key++} className="mt-6 text-base font-semibold text-ink-900">
          {renderInline(line.slice(4))}
        </h3>,
      );
    } else if (line.startsWith("## ")) {
      blocks.push(
        <h2 key={key++} className="mt-8 font-display text-xl text-ink-900">
          {renderInline(line.slice(3))}
        </h2>,
      );
    } else if (line.startsWith("# ")) {
      // The page already renders the document title as its single <h1>.
      continue;
    } else {
      blocks.push(
        <p key={key++} className="mt-3 text-sm leading-7 text-ink-700">
          {renderInline(line)}
        </p>,
      );
    }
  }
  flushLists();

  return <div>{blocks}</div>;
}
