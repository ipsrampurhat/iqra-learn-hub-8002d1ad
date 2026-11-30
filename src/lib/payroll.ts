export function overtimeAmount(units: number, rate: number) {
  if (!Number.isFinite(units) || !Number.isFinite(rate) || units <= 0 || rate < 0)
    throw new Error("Enter positive units and a nonnegative rate");
  return Math.round(units * rate * 100) / 100;
}
export function salaryNet(base: number, overtime: number, deductions: number) {
  if ([base, overtime, deductions].some((v) => !Number.isFinite(v) || v < 0))
    throw new Error("Amounts cannot be negative");
  if (deductions > base + overtime) throw new Error("Deductions exceed salary");
  return Math.round((base + overtime - deductions) * 100) / 100;
}
