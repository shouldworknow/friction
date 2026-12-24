type SessionIdentity = { type: string; externalId: string };
type Absence = { generation: symbol };

// A preview of a first import has no Source ID to recheck. It holds the current absence instead,
// which ends when a Source for the session is removed, so an old preview can't restore it.
// Weak references let an absence go once no preview holds it.
const absences = new Map<string, WeakRef<Absence>>();

export function currentAbsence(workspaceId: string, session: SessionIdentity) {
  const key = keyOf(workspaceId, session);
  const current = absences.get(key)?.deref();
  if (current) return current;

  forgetUnused();
  const absence = { generation: Symbol() };
  absences.set(key, new WeakRef(absence));
  return absence;
}

export function endAbsence(workspaceId: string, session: SessionIdentity) {
  absences.delete(keyOf(workspaceId, session));
}

function keyOf(workspaceId: string, { type, externalId }: SessionIdentity) {
  return [workspaceId, type, externalId.toLowerCase()].join("/");
}

function forgetUnused() {
  for (const [key, absence] of absences) {
    if (!absence.deref()) absences.delete(key);
  }
}
