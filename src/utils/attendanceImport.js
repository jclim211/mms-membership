import { calculateNextSubsidyRate, toLocalYMD } from "./helpers";

/**
 * Read the subsidy cell from an attendance import row.
 * A 0% subsidy is kept; empty cells are skipped.
 * @param {Object} row - Row from sheet_to_json
 * @returns {*} Raw cell value, or undefined if no subsidy column has a value
 */
export function readSubsidyCell(row) {
  return ["Subsidy", "Subsidy %", "SubsidyUsed"]
    .map((key) => row[key])
    .find((value) => value !== undefined && value !== null && value !== "");
}

// The member's ISM record for this event, matched by name and date
const findIsmRecord = (member, event) =>
  (member.ismAttendance || []).find(
    (ism) =>
      ism.eventName === event.name &&
      toLocalYMD(ism.date) === toLocalYMD(event.date),
  );

/**
 * Subsidy cell for "Download existing data": the recorded subsidy for this
 * event, or blank if none is recorded (a 0 would re-import as 0%).
 * @param {Object} member - Member record
 * @param {Object} event - ISM event ({ name, date })
 * @returns {number|string}
 */
export function recordedSubsidyCell(member, event) {
  return findIsmRecord(member, event)?.subsidyUsed ?? "";
}

/**
 * Subsidy for an existing member in an ISM attendance import when the file
 * gives none: keep the subsidy already recorded for this event, otherwise
 * calculate the next rate from the member's history.
 * @param {Object} member - Member record
 * @param {Object} event - ISM event ({ name, date })
 * @returns {number} Subsidy percentage
 */
export function resolveIsmSubsidy(member, event) {
  const existing = findIsmRecord(member, event);
  if (existing) return existing.subsidyUsed;

  const history = member.ismAttendance || [];

  return calculateNextSubsidyRate(
    member.membershipType,
    member.isExco || false,
    history.map((a) => a.subsidyUsed),
  );
}
