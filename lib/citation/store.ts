// The reference list's browser storage. Nothing leaves the device: the list
// lives in localStorage and is only read by this tool on this site.

import type { ListEntry } from "./types";

const STORAGE_KEY = "cg-reference-list-v1";

function makeId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
  } catch {
    // older engines
  }
  return `ref-${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
}

export function newListEntry(
  entry: Omit<ListEntry, "id" | "addedAt">,
): ListEntry {
  return { ...entry, id: makeId(), addedAt: Date.now() };
}

export function loadList(): ListEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ListEntry =>
        !!item && typeof item === "object" && typeof (item as ListEntry).id === "string" &&
        typeof (item as ListEntry).style === "string",
    );
  } catch {
    return [];
  }
}

export function saveList(entries: ListEntry[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Storage full or blocked: the list still works for this session.
  }
}

/** Same source, same style, same fields → already in the list. */
export function sameSource(a: ListEntry, b: ListEntry): boolean {
  return (
    a.style === b.style &&
    a.sourceType === b.sourceType &&
    a.fields.title.trim().toLowerCase() === b.fields.title.trim().toLowerCase() &&
    JSON.stringify(a.fields.authors) === JSON.stringify(b.fields.authors) &&
    a.fields.year.trim() === b.fields.year.trim() &&
    a.fields.urlDoi.trim() === b.fields.urlDoi.trim()
  );
}
