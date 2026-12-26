/** The conditions in which the investigator inspects the Records itself. */
export const inspections = ["transcript", "files", "mcp", "skill"] as const;
export type Inspection = (typeof inspections)[number];

/** In the analyze condition, Friction's analyst answers instead. */
export const conditions = [...inspections, "analyze"] as const;
export type Condition = (typeof conditions)[number];

export function usesMcp(condition: Condition) {
  return condition === "mcp" || condition === "skill";
}

export function hasEachConditionOnce(group: readonly { condition: Condition }[]) {
  const present = new Set(group.map(({ condition }) => condition));
  return group.length === conditions.length && present.size === conditions.length;
}
