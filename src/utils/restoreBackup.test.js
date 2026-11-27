import { describe, it, expect, vi, beforeEach } from "vitest";

// Minimal in-memory stand-in for the Firestore calls restoreCollection uses.
const log = []; // every committed operation, in order
let existing = {}; // collection name -> doc ids already in Firestore
let failCommitNumber = null;
let commits = 0;
let autoId = 0;

vi.mock("firebase/firestore", () => ({
  collection: (_db, name) => ({ name }),
  doc: (parent, name, id) =>
    name === undefined
      ? { collection: parent.name, id: `auto-${++autoId}` }
      : { collection: name, id },
  getDocs: async ({ name }) => ({
    docs: (existing[name] || []).map((id) => ({ id, ref: { collection: name, id } })),
  }),
  writeBatch: () => {
    const ops = [];
    return {
      set: (ref, data) => ops.push({ type: "set", id: ref.id, data }),
      delete: (ref) => ops.push({ type: "delete", id: ref.id }),
      commit: async () => {
        commits++;
        if (commits === failCommitNumber) throw new Error("network");
        expect(ops.length).toBeLessThanOrEqual(500);
        log.push(...ops);
      },
    };
  },
}));

const { restoreCollection, normalizeAdminRecords, validateBackupFile } = await import(
  "./restoreBackup"
);

const records = (n, prefix = "m") =>
  Array.from({ length: n }, (_, i) => ({ id: `${prefix}${i}`, fullName: `N${i}` }));

describe("restoreCollection", () => {
  beforeEach(() => {
    log.length = 0;
    existing = {};
    failCommitNumber = null;
    commits = 0;
    autoId = 0;
  });

  it("restores more than 500 documents in batches of at most 500", async () => {
    existing.members = records(700, "old").map((r) => r.id);

    const result = await restoreCollection({}, "members", records(1200), { mode: "replace" });

    expect(result).toEqual({ written: 1200, deleted: 700 });
    expect(log.filter((op) => op.type === "set")).toHaveLength(1200);
    expect(log.filter((op) => op.type === "delete")).toHaveLength(700);
  });

  it("writes the backup before deleting anything", async () => {
    existing.members = ["old1"];

    await restoreCollection({}, "members", records(3), { mode: "replace" });

    const firstDelete = log.findIndex((op) => op.type === "delete");
    const lastSet = log.map((op) => op.type).lastIndexOf("set");
    expect(lastSet).toBeLessThan(firstDelete);
  });

  it("deletes nothing if writing the backup fails part-way", async () => {
    existing.members = records(10, "old").map((r) => r.id);
    failCommitNumber = 2;

    await expect(
      restoreCollection({}, "members", records(600), { mode: "replace" }),
    ).rejects.toThrow("network");
    expect(log.some((op) => op.type === "delete")).toBe(false);
  });

  it("only deletes documents that are not in the backup", async () => {
    existing.members = ["m0", "m1", "gone"];

    await restoreCollection({}, "members", records(2), { mode: "replace" });

    expect(log.filter((op) => op.type === "delete").map((op) => op.id)).toEqual(["gone"]);
  });

  it("never deletes protected ids, such as the signed-in admin", async () => {
    existing.admins = ["me@x.com", "old@x.com"];

    await restoreCollection({}, "admins", [{ email: "new@x.com", approved: true }], {
      mode: "replace",
      getId: (a) => a.email,
      keepIds: ["me@x.com"],
    });

    expect(log.filter((op) => op.type === "delete").map((op) => op.id)).toEqual(["old@x.com"]);
    expect(log.find((op) => op.type === "set").id).toBe("new@x.com");
  });

  it("does not store the id inside the document", async () => {
    await restoreCollection({}, "members", [{ id: "m1", fullName: "A" }], { mode: "merge" });

    const set = log.find((op) => op.type === "set");
    expect(set.id).toBe("m1");
    expect(set.data).not.toHaveProperty("id");
    expect(set.data.fullName).toBe("A");
  });

  it("gives records without an id a new document", async () => {
    await restoreCollection({}, "events", [{ name: "E" }], { mode: "merge" });

    expect(log[0].id).toBe("auto-1");
  });

  it("deletes nothing in merge mode", async () => {
    existing.members = ["other"];

    const result = await restoreCollection({}, "members", records(2), { mode: "merge" });

    expect(result.deleted).toBe(0);
    expect(log.some((op) => op.type === "delete")).toBe(false);
  });
});

describe("restoreCollection - protected ids", () => {
  beforeEach(() => {
    log.length = 0;
    existing = {};
    failCommitNumber = null;
    commits = 0;
  });

  it("never overwrites a protected record, so a backup cannot revoke your own access", async () => {
    existing.admins = ["me@x.com"];

    await restoreCollection(
      {},
      "admins",
      [
        { email: "me@x.com", approved: false },
        { email: "new@x.com", approved: true },
      ],
      { mode: "replace", getId: (a) => a.email, keepIds: ["me@x.com"] },
    );

    expect(log.filter((op) => op.type === "set").map((op) => op.id)).toEqual(["new@x.com"]);
    expect(log.some((op) => op.type === "delete")).toBe(false);
  });
});

describe("normalizeAdminRecords", () => {
  it("lowercases and trims emails so they match sign-in tokens", () => {
    expect(normalizeAdminRecords([{ email: " John@Gmail.com ", approved: true }])).toEqual([
      { email: "john@gmail.com", approved: true },
    ]);
  });

  it("drops entries without an email instead of creating junk documents", () => {
    expect(normalizeAdminRecords([{ approved: true }, { email: "" }, { email: "a@b.com" }])).toEqual([
      { email: "a@b.com" },
    ]);
  });
});

describe("validateBackupFile", () => {
  it("accepts an Admin page export", () => {
    expect(validateBackupFile({ members: [], events: [{ id: "e1" }] })).toBeNull();
  });

  it("rejects collections that are not lists, e.g. a nightly per-collection file", () => {
    expect(validateBackupFile({ members: { abc: { fullName: "A" } } })).toMatch(/members/);
  });

  it("rejects a file with no collections", () => {
    expect(validateBackupFile({ exportedAt: "2026-01-01" })).toMatch(/no members, events or admins/i);
  });
});
