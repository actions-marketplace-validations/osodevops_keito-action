import type { KeitoClient, KeitoTimeEntry, TimeEntryCandidate } from "../types";

export function makeDedupeKey(parts: Array<string | number | undefined | null>): string {
  return parts
    .filter((part) => part !== undefined && part !== null && `${part}`.trim() !== "")
    .map((part) => encodeURIComponent(`${part}`))
    .join("/");
}

export async function findExistingEntry(
  client: KeitoClient,
  candidate: TimeEntryCandidate
): Promise<KeitoTimeEntry | undefined> {
  const params = new URLSearchParams({
    from: candidate.spentDate,
    to: candidate.spentDate,
    source: candidate.source,
    per_page: "200"
  });

  const entries = await client.listTimeEntries(params);
  return entries.find((entry) => metadataDedupeKey(entry.metadata) === candidate.dedupeKey);
}

export function metadataDedupeKey(metadata: unknown): string | undefined {
  if (!metadata || typeof metadata !== "object") {
    return undefined;
  }

  const value = (metadata as Record<string, unknown>).dedupe_key;
  return typeof value === "string" ? value : undefined;
}
