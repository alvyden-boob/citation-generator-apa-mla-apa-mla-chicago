// The reference list's browser storage. Nothing leaves the device: the list
// lives in localStorage and is only read by this tool on this site.
//
// The list is keyed by source identity (the normalized DOI, else the address,
// else title + first author): regenerating a source in another style folds
// into the row that source already has, so the list holds each source once
// and no export carries a duplicate or a repeated BibTeX key.

import type { ListEntry, SourceFields } from "./types";
import { normalizeDoi } from "./recognize";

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

/** The identity of a source, independent of the style it was cited in: a
 * normalized DOI wins, then the address (host + path, no scheme or trailing
 * slash), then the bare identifier, then title + first author for manual
 * entries with neither. */
export function sourceIdentity(fields: SourceFields): string {
  const raw = fields.urlDoi.trim();
  if (raw) {
    const doi = normalizeDoi(raw);
    if (doi) return `doi:${doi.toLowerCase()}`;
    if (/^https?:\/\//i.test(raw)) {
      try {
        const parsed = new URL(raw);
        return `url:${parsed.host.toLowerCase()}${parsed.pathname.replace(/\/+$/, "")}`;
      } catch {
        // unparseable address: fall through to the raw form
      }
    }
    return `id:${raw.toLowerCase().replace(/[\s-]/g, "")}`;
  }
  const title = fields.title.trim().toLowerCase().replace(/\s+/g, " ");
  const family = fields.authors[0]?.family.trim().toLowerCase() ?? "";
  return `title:${title}|author:${family}`;
}

/** Same source — whatever style each was cited in. */
export function sameSource(a: ListEntry, b: ListEntry): boolean {
  return sourceIdentity(a.fields) === sourceIdentity(b.fields);
}

/** The list with `entry` folded in: a source already in the list updates its
 * row in place (style fields overwritten; id, position and addedAt kept), a
 * new source appends. The list holds each source once. */
export function upsertEntry(list: ListEntry[], entry: ListEntry): ListEntry[] {
  const key = sourceIdentity(entry.fields);
  const index = list.findIndex((e) => sourceIdentity(e.fields) === key);
  if (index === -1) return [...list, entry];
  const existing = list[index];
  const next = list.slice();
  next[index] = {
    id: existing.id,
    addedAt: existing.addedAt,
    style: entry.style,
    sourceType: entry.sourceType,
    fields: entry.fields,
    provenance: entry.provenance,
  };
  return next;
}

/** A list saved by an earlier build can already hold one source twice (each
 * regeneration used to append); the latest entry per source wins and keeps
 * its slot, so the first export after this fix is clean too. */
export function dedupeByIdentity(entries: ListEntry[]): ListEntry[] {
  const winner = new Map<string, ListEntry>();
  for (const entry of entries) {
    const key = sourceIdentity(entry.fields);
    const prev = winner.get(key);
    if (!prev || entry.addedAt >= prev.addedAt) winner.set(key, entry);
  }
  const kept = new Set([...winner.values()].map((e) => e.id));
  return entries.filter((e) => kept.has(e.id));
}

export function loadList(): ListEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = parsed.filter(
      (item): item is ListEntry =>
        !!item && typeof item === "object" && typeof (item as ListEntry).id === "string" &&
        typeof (item as ListEntry).style === "string",
    );
    return dedupeByIdentity(valid);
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
