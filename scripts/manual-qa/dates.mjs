import { classOccurrences, FIXTURE, localDateTimeToIso, localDayKey, shiftDayKey } from "./common.mjs";

const minuteMs = 60_000;
const durationMs = 60 * minuteMs;
const dayMs = 24 * durationMs;
const urgentGroups = new Set(["mixed_urgent", "no_candidate", "urgent", "cross"]);
const normalGroups = new Set(["normal", "mixed_normal"]);

export function classifyStart(startsAt, reference, thresholdMinutes) {
  return Date.parse(startsAt) <= reference.getTime() + thresholdMinutes * minuteMs ? "urgent" : "normal";
}

export function calculateFixtureDates(reference, timezone, thresholdMinutes) {
  if (!Number.isFinite(reference.getTime()) || !Number.isInteger(thresholdMinutes)
    || thresholdMinutes < 0 || thresholdMinutes > FIXTURE.urgentThresholdMinutes) {
    throw new Error("A valid reference timestamp and institutional urgency threshold are required.");
  }
  const today = localDayKey(reference, timezone);
  const cutoff = reference.getTime() + thresholdMinutes * minuteMs;
  // Prefer the documented third day, but allow a shorter window when the configured threshold permits it.
  const urgentDay = [3, 2, 1].map((offset) => shiftDayKey(today, offset)).find((day) =>
    Date.parse(localDateTimeToIso(day, 9, 0, timezone)) >= reference.getTime() + dayMs
    && Date.parse(localDateTimeToIso(day, 11, 0, timezone)) <= cutoff - 12 * durationMs);
  if (!urgentDay) {
    throw new Error("The urgency threshold cannot fit the urgent fixtures with 24 hours to prepare and 12 hours of urgency margin.");
  }
  let normalDay = shiftDayKey(today, 8);
  if (Date.parse(localDateTimeToIso(normalDay, 9, 0, timezone)) < cutoff + dayMs) {
    normalDay = shiftDayKey(normalDay, 1);
  }
  const assignmentDay = shiftDayKey(normalDay, 2);

  return Object.values(classOccurrences).map((occurrence) => {
    const { dateGroup, dayOffset, hour, minute } = occurrence;
    const urgent = urgentGroups.has(dateGroup);
    const anchor = urgent ? urgentDay : normalGroups.has(dateGroup) ? normalDay : assignmentDay;
    const localDay = shiftDayKey(anchor, dayOffset);
    const startsAt = localDateTimeToIso(localDay, hour, minute, timezone);
    const endsAt = new Date(Date.parse(startsAt) + durationMs).toISOString();
    const urgency = classifyStart(startsAt, reference, thresholdMinutes);
    if (urgency !== (urgent ? "urgent" : "normal")
      || (!urgent && Date.parse(startsAt) < cutoff + dayMs)
      || (occurrence.alias === "range_last" && startsAt.slice(0, 10) !== shiftDayKey(localDay, 1))) {
      throw new Error("The dates do not satisfy the urgency margins or the UTC boundary fixture.");
    }
    return { ...occurrence, localDay, startsAt, endsAt, urgency };
  });
}
