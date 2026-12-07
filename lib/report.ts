//* the report a page opens first, the default or else the first one the user can see
export function pickDefaultReport<T extends { isDefault: boolean }>(reports: T[]): T | null {
  return reports.find((report) => report.isDefault) ?? reports[0] ?? null
}
