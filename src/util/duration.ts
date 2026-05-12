const UNIT_TO_HOURS: Record<string, (value: number, dayHours: number) => number> = {
  m: (value) => value / 60,
  min: (value) => value / 60,
  mins: (value) => value / 60,
  minute: (value) => value / 60,
  minutes: (value) => value / 60,
  h: (value) => value,
  hr: (value) => value,
  hrs: (value) => value,
  hour: (value) => value,
  hours: (value) => value,
  d: (value, dayHours) => value * dayHours,
  day: (value, dayHours) => value * dayHours,
  days: (value, dayHours) => value * dayHours
};

export function parseDurationToHours(input: string, dayHours: number): number {
  const value = input.trim().toLowerCase();
  if (!value) {
    throw new Error("Duration is required.");
  }

  const colonMatch = value.match(/^(\d+):([0-5]\d)$/);
  if (colonMatch) {
    return normalizeHours(Number(colonMatch[1]) + Number(colonMatch[2]) / 60);
  }

  const tokenPattern =
    /(\d+(?:\.\d+)?)\s*(days?|d|hours?|hrs?|hr|h|minutes?|mins?|min|m)/gy;
  let cursor = 0;
  let total = 0;
  let matched = false;

  while (cursor < value.length) {
    while (value[cursor] === " ") {
      cursor += 1;
    }

    tokenPattern.lastIndex = cursor;
    const match = tokenPattern.exec(value);
    if (!match) {
      throw new Error(`Invalid duration '${input}'. Use values like 45m, 1h, 1h30m, or 1d.`);
    }

    matched = true;
    const amount = Number(match[1]);
    const unit = match[2];
    total += UNIT_TO_HOURS[unit](amount, dayHours);
    cursor = tokenPattern.lastIndex;
  }

  if (!matched || total <= 0) {
    throw new Error(`Invalid duration '${input}'. Duration must be greater than zero.`);
  }

  return normalizeHours(total);
}

function normalizeHours(hours: number): number {
  if (!Number.isFinite(hours) || hours <= 0) {
    throw new Error("Duration must be greater than zero.");
  }
  return Number(hours.toFixed(4));
}

export function formatHours(hours: number): string {
  if (hours >= 1 && Number.isInteger(hours)) {
    return `${hours}h`;
  }
  if (hours >= 1) {
    return `${Number(hours.toFixed(2))}h`;
  }
  return `${Math.round(hours * 60)}m`;
}
