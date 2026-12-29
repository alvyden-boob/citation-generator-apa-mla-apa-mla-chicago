import type { ReactNode } from "react";

// The one copy renderer for frozen prose. Page copy in content/*.json carries
// three inline marks — [label](href) links, **bold** and *italics* — and every page
// renders body text through this helper, so raw markdown never reaches the
// screen and links stay real anchors. Bold and italics nest (**…*…*…**, and
// ***both at once***), so each mark's inner text goes through renderCopy again.
export function renderCopy(text: string): ReactNode {
  if (!text) return null;
  const parts: ReactNode[] = [];
  const pattern =
    /\[([^\]]+)\]\(([^)\s]+)\)|\*\*\*([\s\S]+?)\*\*\*|\*\*([\s\S]+?)\*\*|\*([^*]+?)\*/g;
  let last = 0;
  let key = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    if (match[1] !== undefined) {
      parts.push(
        <a key={key++} href={match[2]} className="copy-link">
          {match[1]}
        </a>,
      );
    } else if (match[3] !== undefined) {
      parts.push(
        <strong key={key++}>
          <em>{renderCopy(match[3])}</em>
        </strong>,
      );
    } else if (match[4] !== undefined) {
      parts.push(<strong key={key++}>{renderCopy(match[4])}</strong>);
    } else {
      parts.push(<em key={key++}>{renderCopy(match[5])}</em>);
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

// The same frozen copy as reading blocks: paragraphs split on blank lines,
// a run of "- " lines as one list. A section body that carries several
// paragraphs and a bullet list renders as those blocks, not as one run-on
// paragraph; a single-paragraph body renders exactly the one <p> it always did.
export function renderCopyBlocks(text: string): ReactNode {
  const out: ReactNode[] = [];
  const blocks = text.split(/\n\n+/).filter((block) => block.trim().length > 0);
  blocks.forEach((block, bi) => {
    const lines = block.split("\n").filter((line) => line.trim().length > 0);
    if (lines.every((line) => line.trim().startsWith("|"))) {
      const rows = lines
        .map((line) =>
          line
            .trim()
            .replace(/^\|/, "")
            .replace(/\|$/, "")
            .split("|")
            .map((cell) => cell.trim()),
        )
        .filter((cells) => !cells.every((cell) => /^:?-{2,}:?$/.test(cell)));
      const [header, ...body] = rows;
      out.push(
        <div key={`table-${bi}`} className="ss-scroll">
          <table className="copy-table">
            <thead>
              <tr>
                {header.map((cell, ci) => (
                  <th key={ci}>{renderCopy(cell)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {body.map((cells, ri) => (
                <tr key={ri}>
                  {cells.map((cell, ci) => (
                    <td key={ci}>{renderCopy(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
    } else if (lines.every((line) => /^\[\d+\]\s/.test(line.trim()))) {
      // A full numbered References list (the IEEE worked example). The [1]
      // markers stay literal text, so what the visitor copies carries them;
      // ol.copy-ref-list in site.css gives the entries a hanging indent.
      out.push(
        <ol key={`reflist-${bi}`} className="copy-ref-list">
          {lines.map((line, li) => (
            <li key={li}>{renderCopy(line.trim())}</li>
          ))}
        </ol>
      );
    } else if (lines.every((line) => line.startsWith("> "))) {
      // A run of "> " lines is a quoted example sentence: blockquote.copy-quote
      // in site.css styles it as the site's example pull-quote.
      out.push(
        <blockquote key={`quote-${bi}`} className="copy-quote">
          {lines.map((line, li) => (
            <p key={li}>{renderCopy(line.slice(2))}</p>
          ))}
        </blockquote>,
      );
    } else if (lines.every((line) => line.startsWith("- "))) {
      out.push(
        <ul key={`ul-${bi}`}>
          {lines.map((line, li) => (
            <li key={li}>{renderCopy(line.slice(2))}</li>
          ))}
        </ul>,
      );
    } else {
      out.push(<p key={bi}>{renderCopy(block)}</p>);
    }
  });
  return out;
}
