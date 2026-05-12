export function trimMetadata(metadata: Record<string, unknown>, maxBytes = 3900): Record<string, unknown> {
  let serialized = JSON.stringify(metadata);
  if (Buffer.byteLength(serialized, "utf8") <= maxBytes) {
    return metadata;
  }

  const copy = { ...metadata };
  for (const key of ["body", "notes", "title", "commit_messages"]) {
    if (typeof copy[key] === "string") {
      copy[key] = truncateUtf8(copy[key], 500);
    }
  }

  serialized = JSON.stringify(copy);
  if (Buffer.byteLength(serialized, "utf8") <= maxBytes) {
    return copy;
  }

  return {
    integration: copy.integration,
    mode: copy.mode,
    repo: copy.repo,
    event: copy.event,
    dedupe_key: copy.dedupe_key,
    truncated: true
  };
}

function truncateUtf8(value: unknown, maxChars: number): string {
  const text = String(value);
  return text.length > maxChars ? `${text.slice(0, maxChars)}...` : text;
}
