import { describe, it, expect } from "vitest";
import { findNcsSessionChanges } from "./helpers";

const ncs = (eventName, date, session1, session2) => ({
  eventName,
  date,
  session1,
  session2,
});

describe("findNcsSessionChanges", () => {
  it("returns events whose sessions were edited", () => {
    const original = [
      ncs("NCS A", "2025-01-10T00:00:00.000Z", true, false),
      ncs("NCS B", "2025-02-10T00:00:00.000Z", true, true),
    ];
    const updated = [
      ncs("NCS A", "2025-01-10T00:00:00.000Z", true, true),
      ncs("NCS B", "2025-02-10T00:00:00.000Z", true, true),
    ];

    expect(findNcsSessionChanges(original, updated)).toEqual([updated[0]]);
  });

  it("ignores events that were added or removed", () => {
    const original = [ncs("NCS A", "2025-01-10T00:00:00.000Z", true, false)];
    const updated = [ncs("NCS C", "2025-03-10T00:00:00.000Z", true, true)];

    expect(findNcsSessionChanges(original, updated)).toEqual([]);
  });

  it("handles members with no NCS history", () => {
    expect(findNcsSessionChanges(undefined, undefined)).toEqual([]);
  });
});
