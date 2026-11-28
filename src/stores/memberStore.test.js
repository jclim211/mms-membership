import { describe, it, expect, vi, beforeEach } from "vitest";
import { setActivePinia, createPinia } from "pinia";

const memberService = { deleteMember: vi.fn() };
const eventStore = { removeMemberFromAllEvents: vi.fn() };

vi.mock("../services/memberService", () => ({ memberService }));
vi.mock("./eventStore", () => ({ useEventStore: () => eventStore }));
vi.mock("../services/firebase", () => ({ db: {} }));
vi.mock("../utils/visibilityManager", () => ({ registerListener: () => () => {} }));
vi.mock("firebase/firestore", () => ({ writeBatch: vi.fn(), doc: vi.fn() }));

const { useMemberStore } = await import("./memberStore");

describe("memberStore deletion", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    memberService.deleteMember.mockReset().mockResolvedValue({ error: null });
    eventStore.removeMemberFromAllEvents.mockReset().mockResolvedValue({ error: null });
  });

  it("does not delete the member when removing them from events fails", async () => {
    eventStore.removeMemberFromAllEvents.mockResolvedValueOnce({ error: "offline" });
    const store = useMemberStore();
    store.members = [{ id: "m1" }];

    const result = await store.deleteMember("m1");

    expect(result.error).toBe("offline");
    expect(memberService.deleteMember).not.toHaveBeenCalled();
    expect(store.members).toEqual([{ id: "m1" }]);
  });

  it("reports which members failed in a bulk delete", async () => {
    memberService.deleteMember.mockImplementation(async (id) =>
      id === "m2" ? { error: "permission-denied" } : { error: null },
    );
    const store = useMemberStore();
    store.members = [{ id: "m1" }, { id: "m2" }, { id: "m3" }];

    const result = await store.deleteMembers(["m1", "m2", "m3"]);

    expect(result.failed).toEqual([{ id: "m2", error: "permission-denied" }]);
    expect(store.members).toEqual([{ id: "m2" }]);
  });
});
