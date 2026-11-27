import { describe, it, expect, vi, beforeEach } from "vitest";

const writeFile = vi.fn();
vi.mock("xlsx", async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, writeFile: (...args) => writeFile(...args) };
});

const { exportTelegramNotAdded } = await import("./exportExcel");

const sheetOf = () => {
  const [workbook] = writeFile.mock.calls[0];
  return workbook.Sheets[workbook.SheetNames[0]];
};

describe("exportTelegramNotAdded", () => {
  beforeEach(() => writeFile.mockClear());

  it("only exports members with a handle who are not yet added", () => {
    const count = exportTelegramNotAdded([
      { fullName: "A", telegramHandle: "@a", addedToTelegram: false },
      { fullName: "B", telegramHandle: "@b", addedToTelegram: true },
      { fullName: "C", telegramHandle: "", addedToTelegram: false },
    ]);

    expect(count).toBe(1);
    expect(writeFile).toHaveBeenCalledTimes(1);
    expect(writeFile.mock.calls[0][1]).toMatch(
      /^telegram_not_added_\d{4}-\d{2}-\d{2}\.xlsx$/,
    );
  });

  it("does not write a file when nobody is pending", () => {
    expect(exportTelegramNotAdded([{ telegramHandle: "@a", addedToTelegram: true }])).toBe(0);
    expect(writeFile).not.toHaveBeenCalled();
  });

  it("stores formula-like values as plain text, never as formulas", () => {
    exportTelegramNotAdded([
      {
        campusId: "01234567",
        fullName: '=HYPERLINK("http://evil","x")',
        telegramHandle: "@SUM(1+1)*cmd|' /C calc'!A0",
        addedToTelegram: false,
      },
    ]);

    const cells = Object.entries(sheetOf()).filter(([k]) => !k.startsWith("!"));
    for (const [, cell] of cells) {
      expect(cell.f).toBeUndefined();
      expect(cell.t).toBe("s");
    }
    const values = cells.map(([, c]) => c.v);
    expect(values).toContain('=HYPERLINK("http://evil","x")');
    expect(values).toContain("@SUM(1+1)*cmd|' /C calc'!A0");
  });

  it("keeps a name containing commas in a single cell", () => {
    exportTelegramNotAdded([
      { fullName: "TAN, AH KOW", telegramHandle: "@tan", addedToTelegram: false },
    ]);

    const values = Object.entries(sheetOf())
      .filter(([k]) => !k.startsWith("!"))
      .map(([, c]) => c.v);
    expect(values).toContain("TAN, AH KOW");
  });
});
