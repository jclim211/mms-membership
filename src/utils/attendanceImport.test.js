import { describe, it, expect } from "vitest";
import {
  readSubsidyCell,
  resolveIsmSubsidy,
  recordedSubsidyCell,
} from "./attendanceImport";

describe("readSubsidyCell", () => {
  it("reads a 0% subsidy instead of treating it as missing", () => {
    expect(readSubsidyCell({ "Subsidy %": 0 })).toBe(0);
  });

  it("supports each accepted column name", () => {
    expect(readSubsidyCell({ Subsidy: 50 })).toBe(50);
    expect(readSubsidyCell({ "Subsidy %": "70%" })).toBe("70%");
    expect(readSubsidyCell({ SubsidyUsed: 90 })).toBe(90);
  });

  it("skips an empty cell and uses the next subsidy column", () => {
    expect(readSubsidyCell({ Subsidy: "", "Subsidy %": 50 })).toBe(50);
  });

  it("returns undefined when no subsidy column is present", () => {
    expect(readSubsidyCell({ Email: "a@b.com" })).toBeUndefined();
  });
});

describe("resolveIsmSubsidy", () => {
  const event = { id: "ev1", name: "ISM Beijing", date: "2025-03-01T00:00:00.000Z" };

  it("keeps the subsidy already recorded for this event on re-import", () => {
    const member = {
      membershipType: "Ordinary A",
      ismAttendance: [
        { eventName: "ISM Beijing", date: "2025-03-01T00:00:00.000Z", subsidyUsed: 90 },
      ],
    };

    expect(resolveIsmSubsidy(member, event)).toBe(90);
  });

  it("keeps a manually chosen subsidy for this event on re-import", () => {
    const member = {
      membershipType: "Ordinary A",
      ismAttendance: [
        { eventName: "ISM Beijing", date: "2025-03-01T00:00:00.000Z", subsidyUsed: 50 },
      ],
    };

    expect(resolveIsmSubsidy(member, event)).toBe(50);
  });

  it("calculates the next rate from other events for a new attendee", () => {
    const member = {
      membershipType: "Ordinary A",
      ismAttendance: [
        { eventName: "ISM Tokyo", date: "2024-03-01T00:00:00.000Z", subsidyUsed: 90 },
      ],
    };

    expect(resolveIsmSubsidy(member, event)).toBe(70);
  });

  it("gives Exco members 95% when new", () => {
    expect(resolveIsmSubsidy({ membershipType: "Associate", isExco: true }, event)).toBe(95);
  });
});

describe("recordedSubsidyCell (Download existing data)", () => {
  const event = { name: "ISM Beijing", date: "2025-03-01T00:00:00.000Z" };
  const memberWith = (subsidyUsed) => ({
    ismAttendance: [{ eventName: "ISM Beijing", date: "2025-03-01T00:00:00.000Z", subsidyUsed }],
  });

  it("exports the recorded subsidy, including 0%", () => {
    expect(recordedSubsidyCell(memberWith(90), event)).toBe(90);
    expect(recordedSubsidyCell(memberWith(0), event)).toBe(0);
  });

  it("leaves the cell blank when no subsidy is recorded, so re-import does not set 0%", () => {
    expect(recordedSubsidyCell({ ismAttendance: [] }, event)).toBe("");
    expect(recordedSubsidyCell({}, event)).toBe("");
  });
});
