import { describe, expect, it } from "vitest";
import { parseDurationToHours } from "../src/util/duration";

describe("parseDurationToHours", () => {
  it("parses minutes, hours, days, compounds, and clock format", () => {
    expect(parseDurationToHours("45m", 8)).toBe(0.75);
    expect(parseDurationToHours("1h", 8)).toBe(1);
    expect(parseDurationToHours("1h30m", 8)).toBe(1.5);
    expect(parseDurationToHours("1d", 8)).toBe(8);
    expect(parseDurationToHours("1:15", 8)).toBe(1.25);
  });

  it("rejects ambiguous durations", () => {
    expect(() => parseDurationToHours("soon", 8)).toThrow("Invalid duration");
    expect(() => parseDurationToHours("1", 8)).toThrow("Invalid duration");
  });
});
