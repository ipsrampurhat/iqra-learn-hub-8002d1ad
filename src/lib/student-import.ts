/** Columns of the bulk-admission Excel template, in order. `key` is the student field. */
export const IMPORT_COLUMNS = [
  { key: "full_name", label: "Full name *" },
  { key: "class", label: "Class *" },
  { key: "section", label: "Section" },
  { key: "roll_no", label: "Roll no" },
  { key: "dob", label: "Date of birth (YYYY-MM-DD)" },
  { key: "gender", label: "Gender" },
  { key: "admission_date", label: "Admission date (YYYY-MM-DD)" },
  { key: "father_name", label: "Father name" },
  { key: "mother_name", label: "Mother name" },
  { key: "guardian_name", label: "Guardian name" },
  { key: "guardian_relation", label: "Guardian relation" },
  { key: "guardian_mobile", label: "Guardian mobile" },
  { key: "whatsapp_number", label: "WhatsApp number" },
  { key: "govt_school_name", label: "Official school name" },
  { key: "village", label: "Village" },
  { key: "post_office", label: "Post office" },
  { key: "police_station", label: "Police station" },
  { key: "district", label: "District" },
  { key: "pin_code", label: "PIN code" },
  { key: "full_address", label: "Full address" },
  { key: "monthly_guide_fee", label: "Monthly guide fee" },
  { key: "extra_guide_fee", label: "Extra guide fee" },
  { key: "drawing_fee", label: "Drawing guide fee" },
  { key: "abacus_fee", label: "Abacus guide fee" },
  { key: "karate_fee", label: "Karate guide fee" },
  { key: "special_coaching_fee", label: "Special coaching fee" },
  { key: "hostel_fee", label: "Hostel fee" },
  { key: "discount", label: "Discount" },
] as const;

const TEXT_KEYS = [
  "roll_no",
  "gender",
  "father_name",
  "mother_name",
  "guardian_name",
  "guardian_relation",
  "guardian_mobile",
  "whatsapp_number",
  "govt_school_name",
  "village",
  "post_office",
  "police_station",
  "district",
  "pin_code",
  "full_address",
] as const;
const MONEY_KEYS = [
  "monthly_guide_fee",
  "extra_guide_fee",
  "drawing_fee",
  "abacus_fee",
  "karate_fee",
  "special_coaching_fee",
  "hostel_fee",
  "discount",
] as const;

export type ImportClass = { id: string; name: string; monthly_guide_fee: number };
export type ImportSection = { id: string; class_id: string; name: string };

export type ParsedRow = {
  line: number;
  errors: string[];
  payload: Record<string, string | number | null> | null;
  name: string;
  className: string;
};

const norm = (v: unknown) => String(v ?? "").trim();
const key = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Accepts a JS Date, an Excel serial number, YYYY-MM-DD or DD/MM/YYYY. Returns YYYY-MM-DD or null. */
export function toIsoDate(v: unknown): string | null | "invalid" {
  if (v === null || v === undefined || norm(v) === "") return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  const validate = (year: number, month: number, day: number) => {
    const d = new Date(Date.UTC(year, month - 1, day));
    return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day
      ? `${year}-${pad(month)}-${pad(day)}`
      : "invalid";
  };
  const fmt = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? "invalid" : fmt(v);
  if (typeof v === "number") {
    const d = new Date(Math.round((v - 25569) * 86400 * 1000));
    return Number.isNaN(d.getTime()) ? "invalid" : d.toISOString().slice(0, 10);
  }
  const s = norm(v);
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return validate(Number(m[1]), Number(m[2]), Number(m[3]));
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return validate(Number(m[3]), Number(m[2]), Number(m[1]));
  return "invalid";
}

/** Maps header labels (template or close variants) to column keys. */
function headerMap(headers: string[]) {
  const map = new Map<number, string>();
  headers.forEach((h, i) => {
    const k = key(h.replace(/\(.*\)/, "").replace("*", ""));
    const col = IMPORT_COLUMNS.find(
      (c) => key(c.label.replace(/\(.*\)/, "").replace("*", "")) === k || key(c.key) === k,
    );
    if (col) map.set(i, col.key);
  });
  return map;
}

/** Checks every row of the sheet and builds the student record for the rows that pass. */
export function parseImportRows(
  rows: unknown[][],
  classes: ImportClass[],
  sections: ImportSection[],
  sessionId: string | null,
): ParsedRow[] {
  if (rows.length === 0) return [];
  const cols = headerMap((rows[0] ?? []).map((h) => norm(h)));
  const out: ParsedRow[] = [];
  rows.slice(1).forEach((cells, idx) => {
    const rec: Record<string, unknown> = {};
    cols.forEach((k, i) => (rec[k] = cells[i]));
    if (Object.values(rec).every((v) => norm(v) === "")) return;

    const errors: string[] = [];
    const name = norm(rec["full_name"]);
    const className = norm(rec["class"]);
    if (!name) errors.push("Name is missing");
    const cls = classes.find(
      (c) => key(c.name) === key(className) || key(c.name) === key(`class${className}`),
    );
    if (!className) errors.push("Class is missing");
    else if (!cls) errors.push(`Class "${className}" not found`);

    let sectionId: string | null = null;
    const sectionName = norm(rec["section"]);
    if (sectionName && cls) {
      const sec = sections.find((s) => s.class_id === cls.id && key(s.name) === key(sectionName));
      if (!sec) errors.push(`Section "${sectionName}" not found in ${cls.name}`);
      else sectionId = sec.id;
    }

    const dob = toIsoDate(rec["dob"]);
    if (dob === "invalid") errors.push("Date of birth is not a date");
    const adm = toIsoDate(rec["admission_date"]);
    if (adm === "invalid") errors.push("Admission date is not a date");

    const payload: Record<string, string | number | null> = {
      full_name: name,
      class_id: cls?.id ?? null,
      section_id: sectionId,
      session_id: sessionId,
      dob: dob === "invalid" ? null : dob,
      admission_date: adm && adm !== "invalid" ? adm : new Date().toISOString().slice(0, 10),
    };
    for (const k of TEXT_KEYS) payload[k] = norm(rec[k]) || null;
    for (const k of MONEY_KEYS) {
      const raw = norm(rec[k]);
      const n = raw === "" ? 0 : Number(raw.replace(/[,₹\s]/g, ""));
      if (!Number.isFinite(n) || n < 0) errors.push(`${k.replace(/_/g, " ")} must be a number`);
      payload[k] = !Number.isFinite(n) ? 0 : n;
    }
    if (norm(rec["monthly_guide_fee"]) === "" && cls)
      payload["monthly_guide_fee"] = Number(cls.monthly_guide_fee) || 0;

    out.push({ line: idx + 2, errors, payload: errors.length ? null : payload, name, className });
  });
  return out;
}
