import { describe, it, expect, vi, beforeEach } from "vitest";

const updateDoc = vi.fn();
vi.mock("./firebase", () => ({ db: {} }));
vi.mock("firebase/firestore", () => ({
  collection: vi.fn(),
  addDoc: vi.fn(),
  updateDoc: (...args) => updateDoc(...args),
  deleteDoc: vi.fn(),
  doc: (_db, name, id) => ({ path: `${name}/${id}` }),
  getDocs: vi.fn(),
  query: vi.fn(),
  orderBy: vi.fn(),
  onSnapshot: vi.fn(),
  deleteField: vi.fn(),
}));

const { eventService } = await import("./eventService");

describe("eventService.mergeAttendance", () => {
  beforeEach(() => updateDoc.mockReset());

  it("updates only the imported attendees, leaving others on the event untouched", async () => {
    const result = await eventService.mergeAttendance("ev1", {
      m1: { attended: true },
      m2: { attended: true, session1: true, session2: false },
    });

    expect(result.error).toBeNull();
    expect(updateDoc).toHaveBeenCalledTimes(1);
    const [ref, updates] = updateDoc.mock.calls[0];
    expect(ref.path).toBe("events/ev1");
    expect(updates).not.toHaveProperty("attendance");
    expect(updates["attendance.m1"]).toEqual({ attended: true });
    expect(updates["attendance.m2"]).toEqual({
      attended: true,
      session1: true,
      session2: false,
    });
    expect(typeof updates.updatedAt).toBe("string");
  });

  it("returns the error message when the write fails", async () => {
    updateDoc.mockRejectedValueOnce(new Error("permission-denied"));

    const result = await eventService.mergeAttendance("ev1", { m1: { attended: true } });

    expect(result.error).toBe("permission-denied");
  });
});
