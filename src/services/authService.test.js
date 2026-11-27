import { describe, it, expect, vi, beforeEach } from "vitest";

const setDoc = vi.fn();
const getDoc = vi.fn();
vi.mock("./firebase", () => ({ auth: {}, db: {} }));
vi.mock("firebase/auth", () => ({
  signOut: vi.fn(),
  onAuthStateChanged: vi.fn(),
  GoogleAuthProvider: vi.fn(),
  signInWithPopup: vi.fn(),
}));
vi.mock("firebase/firestore", () => ({
  doc: (_db, name, id) => ({ path: `${name}/${id}` }),
  getDoc: (...args) => getDoc(...args),
  setDoc: (...args) => setDoc(...args),
  collection: vi.fn(),
  getDocs: vi.fn(),
  deleteDoc: vi.fn(),
}));

const { authService } = await import("./authService");

describe("authService admin emails", () => {
  beforeEach(() => {
    setDoc.mockReset();
    getDoc.mockReset();
  });

  it("stores approved admin emails in lowercase so they match the sign-in token", async () => {
    await authService.approveAdmin("  John.Doe@Gmail.com ", "me@x.com");

    const [ref, data] = setDoc.mock.calls[0];
    expect(ref.path).toBe("admins/john.doe@gmail.com");
    expect(data.email).toBe("john.doe@gmail.com");
  });

  it("looks up approval using the lowercased email", async () => {
    getDoc.mockResolvedValueOnce({ exists: () => true, data: () => ({ approved: true }) });

    expect(await authService.checkAdminApproval("John.Doe@Gmail.com")).toBe(true);
    expect(getDoc.mock.calls[0][0].path).toBe("admins/john.doe@gmail.com");
  });

  it("no longer offers email/password sign-in", () => {
    expect(authService.signIn).toBeUndefined();
  });
});
