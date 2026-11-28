// Firestore security rules tests. Run with the emulator: npm run test:rules
import { readFileSync } from "node:fs";
import { describe, it, beforeAll, afterAll, beforeEach } from "vitest";
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";

let env;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-mms", // demo- project: never touches a real Firebase project
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});

afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "admins", "admin@gmail.com"), { email: "admin@gmail.com", approved: true });
    await setDoc(doc(db, "admins", "pending@gmail.com"), { email: "pending@gmail.com", approved: false });
    await setDoc(doc(db, "members", "m1"), { fullName: "A" });
    await setDoc(doc(db, "events", "e1"), { name: "NCS 1" });
    await setDoc(doc(db, "_meta", "lastBackup"), { timestamp: "2026-11-28" });
  });
});

const signedInAs = (email, { verified = true } = {}) =>
  env
    .authenticatedContext(`uid-${email}`, { email, email_verified: verified })
    .firestore();

describe("approved admins", () => {
  it("can read and write members and events", async () => {
    const db = signedInAs("admin@gmail.com");
    await assertSucceeds(getDoc(doc(db, "members", "m1")));
    await assertSucceeds(setDoc(doc(db, "members", "m2"), { fullName: "B" }));
    await assertSucceeds(getDoc(doc(db, "events", "e1")));
    await assertSucceeds(setDoc(doc(db, "events", "e2"), { name: "ISM" }));
  });

  it("can approve another admin", async () => {
    const db = signedInAs("admin@gmail.com");
    await assertSucceeds(setDoc(doc(db, "admins", "new@gmail.com"), { email: "new@gmail.com", approved: true }));
  });

  it("are matched even if the sign-in email has capital letters", async () => {
    const db = signedInAs("Admin@Gmail.com");
    await assertSucceeds(getDoc(doc(db, "members", "m1")));
  });

  it("are refused if their email is not verified", async () => {
    const db = signedInAs("admin@gmail.com", { verified: false });
    await assertFails(getDoc(doc(db, "members", "m1")));
    await assertFails(setDoc(doc(db, "members", "m2"), { fullName: "B" }));
  });
});

describe("everyone else", () => {
  it("cannot access data while their approval is pending", async () => {
    const db = signedInAs("pending@gmail.com");
    await assertFails(getDoc(doc(db, "members", "m1")));
  });

  it("cannot read members or events with any other Google account", async () => {
    const db = signedInAs("stranger@gmail.com");
    await assertFails(getDoc(doc(db, "members", "m1")));
    await assertFails(getDoc(doc(db, "events", "e1")));
  });

  it("cannot make themselves an admin", async () => {
    const db = signedInAs("stranger@gmail.com");
    await assertFails(
      setDoc(doc(db, "admins", "stranger@gmail.com"), { email: "stranger@gmail.com", approved: true }),
    );
  });

  it("cannot read anything when signed out", async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, "members", "m1")));
    await assertFails(getDoc(doc(db, "admins", "admin@gmail.com")));
  });
});

describe("backup status (_meta)", () => {
  it("is readable by admins but writable by nobody in the app", async () => {
    const db = signedInAs("admin@gmail.com");
    await assertSucceeds(getDoc(doc(db, "_meta", "lastBackup")));
    await assertFails(setDoc(doc(db, "_meta", "lastBackup"), { timestamp: "fake" }));
  });
});
