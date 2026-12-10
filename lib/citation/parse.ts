// "Smith, Jane" / "Jane Smith" / one per line — the author field's reader.
// Pure string work, shared by the formatters and the exporters.

import type { AuthorName } from "./types";

export function parseAuthors(raw: string): AuthorName[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 30)
    .map((line) => {
      const comma = line.indexOf(",");
      if (comma > 0) {
        const family = line.slice(0, comma).trim().replace(/[.,]$/, "");
        const given = line.slice(comma + 1).trim();
        if (family) return { family, given };
      }
      const tokens = line.replace(/[.,]$/, "").split(/\s+/).filter(Boolean);
      if (!tokens.length) return { family: line, given: "" };
      const family = tokens[tokens.length - 1];
      const given = tokens.slice(0, -1).join(" ");
      return { family, given };
    });
}

export function authorsToRaw(authors: AuthorName[]): string {
  return authors.map((a) => (a.given ? `${a.family}, ${a.given}` : a.family)).join("\n");
}
