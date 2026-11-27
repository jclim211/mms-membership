import { describe, it, expect, vi, beforeEach } from "vitest";
import { setActivePinia, createPinia } from "pinia";

const eventService = {
  getAllEvents: vi.fn(),
  removeAttendee: vi.fn(),
  subscribeToEvents: vi.fn(),
};

vi.mock("../services/eventService", () => ({ eventService }));
vi.mock("./memberStore", () => ({ useMemberStore: () => ({}) }));
vi.mock("../utils/visibilityManager", () => ({ registerListener: () => () => {} }));

const { useEventStore } = await import("./eventStore");

const eventWith = (id, attendeeIds) => ({
  id,
  attendance: Object.fromEntries(attendeeIds.map((m) => [m, { attended: true }])),
});

describe("eventStore.removeMemberFromAllEvents", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    eventService.getAllEvents.mockReset();
    eventService.removeAttendee.mockReset().mockResolvedValue({ error: null });
  });

  it("reports an error and removes nothing when the events cannot be loaded", async () => {
    eventService.getAllEvents.mockResolvedValue({ events: [], error: "offline" });
    const store = useEventStore();

    const result = await store.removeMemberFromAllEvents("m1");

    expect(result.error).toBe("offline");
    expect(eventService.removeAttendee).not.toHaveBeenCalled();
  });

  it("loads a fresh event list instead of trusting a stale cached one", async () => {
    eventService.getAllEvents.mockResolvedValue({
      events: [eventWith("e1", ["m1"]), eventWith("e2", ["m1", "m2"])],
      error: null,
    });
    const store = useEventStore();
    store.events = [eventWith("e1", ["m1"])]; // stale: missing e2

    const result = await store.removeMemberFromAllEvents("m1");

    expect(result.error).toBeNull();
    expect(eventService.removeAttendee.mock.calls.map((c) => c[0]).sort()).toEqual(["e1", "e2"]);
  });

  it("reports which removals failed", async () => {
    eventService.getAllEvents.mockResolvedValue({
      events: [eventWith("e1", ["m1"])],
      error: null,
    });
    eventService.removeAttendee.mockResolvedValue({ error: "permission-denied" });
    const store = useEventStore();

    const result = await store.removeMemberFromAllEvents("m1");

    expect(result.error).toMatch(/permission-denied/);
  });
});
