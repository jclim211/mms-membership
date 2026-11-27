import { collection, doc, getDocs, writeBatch } from "firebase/firestore";

const BATCH_SIZE = 500; // Firestore limit per batch

const commitInBatches = async (db, items, addToBatch) => {
  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    const batch = writeBatch(db);
    items.slice(i, i + BATCH_SIZE).forEach((item) => addToBatch(batch, item));
    await batch.commit();
  }
};

/**
 * Restore one collection from a JSON backup.
 *
 * Every backup record is written first. Only after all writes succeed does
 * "replace" mode delete documents that are not in the backup, so a failure
 * part-way never leaves the collection emptier than before.
 *
 * @param {Object} db - Firestore instance
 * @param {string} collectionName - e.g. "members"
 * @param {Array} records - Records from the backup file
 * @param {Object} options
 * @param {"replace"|"merge"} options.mode - "replace" also deletes documents missing from the backup
 * @param {Function} [options.getId] - Document id for a record (default: record.id)
 * @param {Array} [options.keepIds] - Ids never overwritten or deleted (e.g. the signed-in admin)
 * @returns {Promise<{written: number, deleted: number}>}
 */
export async function restoreCollection(
  db,
  collectionName,
  records,
  { mode, getId = (record) => record.id, keepIds = [] },
) {
  const collectionRef = collection(db, collectionName);
  const restoredIds = new Set();

  const writes = records
    .filter((record) => !keepIds.includes(getId(record)))
    .map((record) => {
      const id = getId(record);
      const ref = id ? doc(db, collectionName, id) : doc(collectionRef);
      restoredIds.add(ref.id);
      const { id: _id, ...data } = record;
      return { ref, data: { ...data, updatedAt: new Date().toISOString() } };
    });

  await commitInBatches(db, writes, (batch, { ref, data }) =>
    batch.set(ref, data),
  );

  let deleted = 0;
  if (mode === "replace") {
    const existing = await getDocs(collectionRef);
    const toDelete = existing.docs.filter(
      (d) => !restoredIds.has(d.id) && !keepIds.includes(d.id),
    );
    await commitInBatches(db, toDelete, (batch, d) => batch.delete(d.ref));
    deleted = toDelete.length;
  }

  return { written: writes.length, deleted };
}

/**
 * Prepare admin records from a backup: emails lowercased and trimmed (they
 * are the document ids and must match the sign-in token), and entries with
 * no email dropped.
 * @param {Array} admins - Admin records from the backup file
 * @returns {Array}
 */
export function normalizeAdminRecords(admins) {
  return admins
    .filter((admin) => typeof admin.email === "string" && admin.email.trim())
    .map((admin) => ({ ...admin, email: admin.email.trim().toLowerCase() }));
}

/**
 * Check a parsed backup file has the shape the restore expects.
 * @param {Object} data - Parsed JSON
 * @returns {string|null} Error message, or null if the file is usable
 */
export function validateBackupFile(data) {
  const collections = ["members", "events", "admins"].filter(
    (name) => data?.[name] !== undefined,
  );
  if (collections.length === 0) {
    return "This file has no members, events or admins to restore.";
  }
  const notList = collections.find((name) => !Array.isArray(data[name]));
  if (notList) {
    return `"${notList}" in this file is not a list. Use an Admin page export or a nightly backup's restore.json.`;
  }
  return null;
}
