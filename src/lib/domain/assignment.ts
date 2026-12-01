export type Candidate = {
  instructorId: string;
  responseId: string;
  serverReceivedAt: string;
};

export type AssignmentOccurrence = {
  id: string;
  startsAt: string;
  endsAt: string;
  candidates: Candidate[];
};

export type Assignment = { occurrenceId: string; instructorId: string; responseId: string; responseAt: string };

export const MAX_ASSIGNMENT_OCCURRENCES = 20;
export const MAX_ASSIGNMENT_SEARCH_NODES = 100_000;

export class AssignmentComplexityLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AssignmentComplexityLimitError";
  }
}

function overlaps(a: AssignmentOccurrence, b: AssignmentOccurrence): boolean {
  return Date.parse(a.startsAt) < Date.parse(b.endsAt) && Date.parse(b.startsAt) < Date.parse(a.endsAt);
}

/** Exact maximum-coverage search with stable ties and explicit bounds for manager review. */
export function assignMaximumCoverage(input: AssignmentOccurrence[]): Assignment[] {
  if (input.length > MAX_ASSIGNMENT_OCCURRENCES) {
    throw new AssignmentComplexityLimitError(
      `This round has ${input.length} occurrences; the automatic assignment limit is ${MAX_ASSIGNMENT_OCCURRENCES}.`,
    );
  }

  const occurrences = [...input].sort((a, b) =>
    Date.parse(a.startsAt) - Date.parse(b.startsAt) || a.id.localeCompare(b.id),
  );
  const choices = occurrences.map((item) =>
    [...item.candidates].sort((a, b) =>
      Date.parse(a.serverReceivedAt) - Date.parse(b.serverReceivedAt) ||
      a.instructorId.localeCompare(b.instructorId),
    ),
  );

  let best: Array<Candidate | null> = Array(occurrences.length).fill(null);
  let bestCovered = -1;
  let visitedNodes = 0;
  const selected: Array<Candidate | null> = Array(occurrences.length).fill(null);
  const byInstructor = new Map<string, number[]>();

  const isFeasible = (idx: number, instructorId: string) =>
    (byInstructor.get(instructorId) ?? []).every((other) => !overlaps(occurrences[idx], occurrences[other]));

  const compare = (candidate: Array<Candidate | null>, incumbent: Array<Candidate | null>) => {
    for (let i = 0; i < candidate.length; i++) {
      const a = candidate[i];
      const b = incumbent[i];
      if (a === null && b !== null) return 1;
      if (a !== null && b === null) return -1;
      if (a && b) {
        const time = Date.parse(a.serverReceivedAt) - Date.parse(b.serverReceivedAt);
        if (time !== 0) return time;
        const id = a.instructorId.localeCompare(b.instructorId);
        if (id !== 0) return id;
      }
    }
    return 0;
  };

  const visit = (idx: number, covered: number) => {
    visitedNodes++;
    if (visitedNodes > MAX_ASSIGNMENT_SEARCH_NODES) {
      throw new AssignmentComplexityLimitError(
        `Automatic assignment exceeded its ${MAX_ASSIGNMENT_SEARCH_NODES} search-node budget.`,
      );
    }
    if (covered + occurrences.length - idx < bestCovered) return;
    if (idx === occurrences.length) {
      if (covered > bestCovered || (covered === bestCovered && compare(selected, best) < 0)) {
        bestCovered = covered;
        best = [...selected];
      }
      return;
    }

    for (const candidate of choices[idx]) {
      if (!isFeasible(idx, candidate.instructorId)) continue;
      selected[idx] = candidate;
      const list = byInstructor.get(candidate.instructorId) ?? [];
      list.push(idx);
      byInstructor.set(candidate.instructorId, list);
      visit(idx + 1, covered + 1);
      list.pop();
      selected[idx] = null;
    }
    visit(idx + 1, covered);
  };

  visit(0, 0);
  return best.flatMap((candidate, idx) =>
    candidate ? [{ occurrenceId: occurrences[idx].id, instructorId: candidate.instructorId, responseId: candidate.responseId, responseAt: candidate.serverReceivedAt }] : [],
  );
}
