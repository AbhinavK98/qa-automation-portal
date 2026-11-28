export interface PendingDispatch {
  dispatchId: string;
  userSub: string;
  projectId: string;
  testCaseIds: string[];
  environmentId: string;
  label: string;
  createdAt: number;
}

const pending: PendingDispatch[] = [];

export function rememberDispatch(row: PendingDispatch): void {
  pending.push(row);
}

export function consumeMatchingDispatch(projectId: string): PendingDispatch | undefined {
  const idx = pending.findIndex((p) => p.projectId === projectId);
  if (idx < 0) return undefined;
  const [row] = pending.splice(idx, 1);
  return row;
}

export function listPending(): PendingDispatch[] {
  const cutoff = Date.now() - 30 * 60_000;
  for (let i = pending.length - 1; i >= 0; i -= 1) {
    if ((pending[i]?.createdAt ?? 0) < cutoff) pending.splice(i, 1);
  }
  return pending;
}
