export type ActionRisk = "read" | "change" | "high";
export type FieldType = "choice" | "boolean" | "integer" | "text" | "textList" | "service" | "adapter" | "package";
export type ParameterKind = "choice" | "number" | "service" | "adapter" | "package";
export interface ActionField { name: string; type: FieldType; required: boolean; choices?: (string | number | boolean)[]; minimum?: number; maximum?: number }
export interface ActionOperation { operation: string; kind: "read" | "write"; risk: ActionRisk; fields: ActionField[] }
type Literal = string | number | boolean | string[];
export type StepValue = Literal | { fromParameter: string };
export type ActionParameter =
  | { name: string; label: string; kind: "choice"; choices: { value: string | number | boolean; label: string }[] }
  | { name: string; label: string; kind: "number"; minimum: number; maximum: number }
  | { name: string; label: string; kind: "service" | "adapter" | "package" };
export interface ActionStep { label?: string; operation: string; params: Record<string, StepValue> }
export interface Action {
  id: string; seriesId: string; version: number; name: string; description: string | null; parameters: ActionParameter[]; steps: ActionStep[];
  risk: ActionRisk; fleetAllowed: boolean; state: "proposed" | "signed" | "rejected" | "superseded" | "retired";
  proposedBy: { id: string; name: string }; proposedAt: string; decidedBy: { id: string; name: string } | null; decidedAt: string | null; decisionReason: string | null;
}

export const RISK_TEXT: Record<ActionRisk, string> = { read: "Read only", change: "Change", high: "High risk" };
export const STATE_TEXT: Record<Action["state"], string> = {
  proposed: "Waiting to be signed", signed: "Signed", rejected: "Rejected", superseded: "Replaced by a newer version", retired: "Retired",
};
export const KIND_TEXT: Record<ParameterKind, string> = {
  choice: "Choice from a list", number: "Whole number in a range", service: "Service on the cabinet", adapter: "Network adapter on the cabinet", package: "Library package",
};

export interface DraftParameter { name: string; label: string; kind: ParameterKind; choices: string; minimum: string; maximum: string }
export interface DraftValue { from: "fixed" | "parameter"; text: string; parameter: string }
export interface DraftStep { operation: string; values: Record<string, DraftValue> }
export interface Draft { replaces: string | null; name: string; description: string; parameters: DraftParameter[]; steps: DraftStep[] }

export const emptyDraft = (): Draft => ({ replaces: null, name: "", description: "", parameters: [], steps: [] });
export const emptyValue = (): DraftValue => ({ from: "fixed", text: "", parameter: "" });

export function nextParameterName(params: readonly DraftParameter[]): string {
  for (let i = 1; ; i++) if (!params.some(p => p.name === `p${i}`)) return `p${i}`;
}

const SPECIAL: readonly FieldType[] = ["service", "adapter", "package"];
export const compatible = (field: ActionField, p: DraftParameter): boolean =>
  SPECIAL.includes(field.type) ? p.kind === field.type : p.kind === "choice" || p.kind === "number";

function literal(text: string, field: ActionField): Literal | undefined {
  const t = text.trim();
  if (t === "") return undefined;
  if (field.type === "boolean") return t === "true";
  if (field.type === "integer" || field.type === "adapter") return Number(t);
  if (field.type === "textList") return t.split(",").map(x => x.trim()).filter(Boolean);
  if (field.type === "choice") return field.choices?.find(c => String(c) === t) ?? t;
  return t;
}

function choiceValue(text: string, fields: readonly ActionField[]): string | number | boolean {
  if (fields.length > 0 && fields.every(f => f.type === "boolean" || f.choices?.every(c => typeof c === "boolean"))) return text === "true";
  if (fields.length > 0 && fields.every(f => f.type === "integer")) return Number(text);
  return text;
}

export function draftBody(d: Draft, catalog: readonly ActionOperation[]) {
  const fieldsOf = (op: string) => catalog.find(o => o.operation === op)?.fields ?? [];
  const boundTo = (name: string) => d.steps.flatMap(s => fieldsOf(s.operation).filter(f => s.values[f.name]?.from === "parameter" && s.values[f.name]?.parameter === name));
  const parameters: ActionParameter[] = d.parameters.map(p => {
    if (p.kind === "choice") {
      const values = p.choices.split(",").map(x => x.trim()).filter(Boolean);
      return { name: p.name, label: p.label.trim(), kind: "choice", choices: values.map(v => ({ value: choiceValue(v, boundTo(p.name)), label: v })) };
    }
    if (p.kind === "number") return { name: p.name, label: p.label.trim(), kind: "number", minimum: Number(p.minimum), maximum: Number(p.maximum) };
    return { name: p.name, label: p.label.trim(), kind: p.kind };
  });
  const steps: ActionStep[] = d.steps.map(s => {
    const params: Record<string, StepValue> = {};
    for (const f of fieldsOf(s.operation)) {
      const v = s.values[f.name];
      if (!v) continue;
      if (v.from === "parameter") { if (v.parameter) params[f.name] = { fromParameter: v.parameter }; continue; }
      const x = literal(v.text, f);
      if (x !== undefined) params[f.name] = x;
    }
    return { operation: s.operation, params };
  });
  return { ...(d.replaces ? { replaces: d.replaces } : {}), name: d.name.trim(), ...(d.description.trim() ? { description: d.description.trim() } : {}), parameters, steps };
}

export function draftFrom(a: Action): Draft {
  return {
    replaces: a.id, name: a.name, description: a.description ?? "",
    parameters: a.parameters.map(p => ({
      name: p.name, label: p.label, kind: p.kind,
      choices: p.kind === "choice" ? p.choices.map(c => String(c.value)).join(", ") : "",
      minimum: p.kind === "number" ? String(p.minimum) : "", maximum: p.kind === "number" ? String(p.maximum) : "",
    })),
    steps: a.steps.map(s => ({
      operation: s.operation,
      values: Object.fromEntries(Object.entries(s.params).map(([k, v]) => [k, typeof v === "object" && v !== null && !Array.isArray(v)
        ? { from: "parameter" as const, text: "", parameter: v.fromParameter }
        : { from: "fixed" as const, text: Array.isArray(v) ? v.join(", ") : String(v), parameter: "" }])),
    })),
  };
}

const RANK: Record<ActionRisk, number> = { read: 0, change: 1, high: 2 };
export function previewRisk(d: Draft, catalog: readonly ActionOperation[]): ActionRisk | null {
  const risks = d.steps.flatMap(s => catalog.filter(o => o.operation === s.operation).map(o => o.risk));
  return risks.length ? risks.reduce((a, b) => (RANK[b] > RANK[a] ? b : a)) : null;
}

export function stepText(step: ActionStep, params: readonly ActionParameter[]): string {
  const parts = Object.entries(step.params).map(([k, v]) => typeof v === "object" && v !== null && !Array.isArray(v)
    ? `${k} from "${params.find(p => p.name === v.fromParameter)?.label ?? v.fromParameter}"`
    : `${k} = ${Array.isArray(v) ? v.join(", ") : String(v)}`);
  return parts.length ? `${step.operation} (${parts.join("; ")})` : step.operation;
}

export const canDecide = (a: Pick<Action, "state" | "proposedBy">, me: { id: string; role: string }): boolean =>
  a.state === "proposed" && me.role === "admin" && a.proposedBy.id.toLowerCase() !== me.id.toLowerCase();
