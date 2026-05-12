export function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : undefined;
}

export function stringField(record: Record<string, unknown> | undefined, field: string): string | undefined {
  const value = record?.[field];
  return typeof value === "string" ? value : undefined;
}

export function numberField(record: Record<string, unknown> | undefined, field: string): number | undefined {
  const value = record?.[field];
  return typeof value === "number" ? value : undefined;
}

export function booleanField(record: Record<string, unknown> | undefined, field: string): boolean | undefined {
  const value = record?.[field];
  return typeof value === "boolean" ? value : undefined;
}

export function arrayField(record: Record<string, unknown> | undefined, field: string): unknown[] {
  const value = record?.[field];
  return Array.isArray(value) ? value : [];
}

export function labelNames(labels: unknown[]): string[] {
  return labels
    .map((label) => {
      if (typeof label === "string") {
        return label;
      }
      const record = asRecord(label);
      return stringField(record, "name");
    })
    .filter((label): label is string => Boolean(label));
}

export function loginFromUser(user: unknown): string | undefined {
  return stringField(asRecord(user), "login");
}
