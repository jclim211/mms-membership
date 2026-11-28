import { describe, it, expect, vi, beforeEach } from "vitest";

const updateDoc = vi.fn();
const getDocs = vi.fn();
vi.mock("./firebase", () => ({ db: {} }));
vi.mock("firebase/firestore", () => ({
  collection: vi.fn(),
  addDoc: vi.fn(),
  updateDoc: (...args) => updateDoc(...args),
  deleteDoc: vi.fn(),
  doc: (_db, name, id) => ({ path: `${name}/${id}` }),
  getDocs: (...args) => getDocs(...args),
  query: vi.fn(),
  orderBy: vi.fn(),
  where: vi.fn(),
  onSnapshot: vi.fn(),
}));

const { memberService } = await import("./memberService");

const snapshotOf = (ids) => ({
  empty: ids.length === 0,
  docs: ids.map((id) => ({ id })),
});

describe("memberService.updateMember - Campus ID uniqueness", () => {
  beforeEach(() => {
    updateDoc.mockReset();
    getDocs.mockReset();
  });

  it("refuses to give a member a Campus ID another member already has", async () => {
    getDocs.mockResolvedValueOnce(snapshotOf(["other-member"]));

    const result = await memberService.updateMember("me", { campusId: "01234567" });

    expect(result.error).toBe("A member with this Campus ID already exists");
    expect(updateDoc).not.toHaveBeenCalled();
  });

  it("allows saving when the only match is the member itself", async () => {
    getDocs.mockResolvedValueOnce(snapshotOf(["me"]));

    const result = await memberService.updateMember("me", { campusId: "01234567" });

    expect(result.error).toBeNull();
    expect(updateDoc).toHaveBeenCalledTimes(1);
  });

  it("still lets you edit a member who already shares their Campus ID with an old duplicate", async () => {
    getDocs.mockResolvedValueOnce(snapshotOf(["me", "old-duplicate"]));

    const result = await memberService.updateMember("me", { campusId: "01234567", fullName: "A" });

    expect(result.error).toBeNull();
    expect(updateDoc).toHaveBeenCalledTimes(1);
  });

  it("skips the lookup for updates that do not touch the Campus ID", async () => {
    const result = await memberService.updateMember("me", { issAttended: 2 });

    expect(result.error).toBeNull();
    expect(getDocs).not.toHaveBeenCalled();
    expect(updateDoc).toHaveBeenCalledTimes(1);
  });
});
