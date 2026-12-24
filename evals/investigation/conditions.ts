export const conditions = ["transcript", "files", "mcp", "skill"] as const;
export type Condition = (typeof conditions)[number];

export function usesFriction(condition: Condition) {
  return condition === "mcp" || condition === "skill";
}

export function hasEachConditionOnce(group: readonly { condition: Condition }[]) {
  const present = new Set(group.map(({ condition }) => condition));
  return group.length === conditions.length && present.size === conditions.length;
}
