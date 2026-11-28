import { describe, it, expect } from "vitest";
import { validateAndTransformData } from "./bulkImport";

const row = (campusId, name = "JOHN") => ({
  "Campus ID": campusId,
  "Full Name": name,
});

describe("validateAndTransformData - duplicate Campus IDs", () => {
  it("flags IDs that only differ by the leading zero Excel strips", () => {
    const result = validateAndTransformData(
      [row(1234567, "FIRST"), row("01234567", "SECOND")],
      { isPartial: true },
    );

    expect(result.valid.map((m) => m.fullName)).toEqual(["FIRST"]);
    expect(result.invalid).toHaveLength(1);
    expect(result.invalid[0].row).toBe(3);
    expect(result.invalid[0].errors).toContain("Duplicate Campus ID in this file");
  });

  it("still accepts distinct IDs", () => {
    const result = validateAndTransformData([row("01234567"), row("01234568")], {
      isPartial: true,
    });

    expect(result.valid).toHaveLength(2);
    expect(result.invalid).toHaveLength(0);
  });
});
