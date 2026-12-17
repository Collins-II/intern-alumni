export const opportunityTypes = ["internship", "graduate-program", "attachment", "part-time"] as const;
export const workModes = ["onsite", "hybrid", "remote"] as const;
export const compensationTypes = ["paid", "unpaid"] as const;
export const experienceLevels = ["student", "entry", "mid", "senior"] as const;

export function escapeSearch(query: string) {
  return query.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function directoryPage(page: number, total: number, pageSize: number) {
  return Math.min(page, Math.max(1, Math.ceil(total / pageSize)));
}

export function opportunityFilters(query: string, type: string, workMode: string, location = "", compensation = "", experience = "") {
  return new URLSearchParams({
    q: query.trim().slice(0, 100),
    type: opportunityTypes.some((item) => item === type) ? type : "",
    workMode: workModes.some((item) => item === workMode) ? workMode : "",
    location: location.trim().slice(0, 100),
    compensation: compensationTypes.some((item) => item === compensation) ? compensation : "",
    experience: experienceLevels.some((item) => item === experience) ? experience : "",
  });
}
