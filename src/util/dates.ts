export function dateFromIsoLike(value: unknown, fallback = new Date()): string {
  if (typeof value === "string" && value.trim()) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
  }

  return fallback.toISOString().slice(0, 10);
}

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function hoursBetween(start: unknown, end: unknown): number | undefined {
  if (typeof start !== "string" || typeof end !== "string") {
    return undefined;
  }

  const startDate = new Date(start);
  const endDate = new Date(end);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return undefined;
  }

  const hours = (endDate.getTime() - startDate.getTime()) / 3_600_000;
  return hours > 0 ? Number(hours.toFixed(4)) : undefined;
}
