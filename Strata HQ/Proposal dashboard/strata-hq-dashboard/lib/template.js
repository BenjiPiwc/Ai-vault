// Proposal fields. PLACEHOLDER: replace with the fields from Daniel's real template.
// manual: true = only Daniel fills it. The AI's value is always thrown away.
export const FIELDS = [
  { key: "address", label: "Building address" },
  { key: "strata_plan", label: "Strata plan number" },
  { key: "lots", label: "Number of lots" },
  { key: "year_built", label: "Year built" },
  { key: "insurer", label: "Building insurer" },
  { key: "insurance_renewal", label: "Insurance renewal date" },
  { key: "sum_insured", label: "Building sum insured" },
  { key: "admin_budget", label: "Annual admin fund budget" },
  { key: "capital_works_balance", label: "Capital works fund balance" },
  { key: "lifts", label: "Number of lifts" },
  { key: "open_defects", label: "Open defects" },
  { key: "owner_concerns", label: "Owners' main concerns" },
  { key: "committee_members", label: "Strata committee" },
  { key: "committee_chair", label: "Committee chair" },
  { key: "special_bylaws", label: "By-laws of note" },
  { key: "last_agm", label: "Last AGM date" },
  { key: "current_agency_end", label: "Current agency agreement ends" },
  { key: "package", label: "Package offered", manual: true },
  { key: "management_fee", label: "Management fee", manual: true },
];
export const FIELD_KEYS = new Set(FIELDS.map(f => f.key));
export const MANUAL_KEYS = new Set(FIELDS.filter(f => f.manual).map(f => f.key));
export const STATUSES = ["ok", "check", "missing", "manual"];
