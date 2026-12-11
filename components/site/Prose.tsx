import type { ReactNode } from "react";

// The one copy renderer for frozen prose. Page copy in content/*.json carries
// three inline marks — [label](href) links, **bold** and *italics* — and every page
// renders body text through this helper, so raw markdown never reaches the
// screen and links stay real anchors.
export function renderCopy(text: string): ReactNode {
  if (!text) return null;
  const parts: ReactNode[] = [];
  const pattern = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|\*([^*]+)\*/g;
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
    } else if (match[4] !== undefined) {
      parts.push(<em key={key++}>{match[4]}</em>);
    } else {
      parts.push(<strong key={key++}>{match[3]}</strong>);
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}
