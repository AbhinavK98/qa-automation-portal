export function cronMatches(expr: string, date: Date): boolean {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) return false;
  const [min, hour, dom, month, dow] = parts;
  const values = [date.getUTCMinutes(), date.getUTCHours(), date.getUTCDate(), date.getUTCMonth() + 1, date.getUTCDay()];
  const specs = [min, hour, dom, month, dow];
  return specs.every((spec, i) => fieldMatches(spec ?? "*", values[i] ?? 0));
}

function fieldMatches(spec: string, value: number): boolean {
  if (spec === "*") return true;
  return spec.split(",").some((token) => {
    if (token.includes("/")) {
      const [range, stepStr] = token.split("/");
      const step = Number(stepStr);
      if (!step) return false;
      const start = range === "*" ? 0 : Number(range);
      return (value - start) % step === 0 && value >= start;
    }
    if (token.includes("-")) {
      const [a, b] = token.split("-").map(Number);
      return value >= a && value <= b;
    }
    return Number(token) === value;
  });
}

export function nextFire(expr: string, from = new Date()): Date {
  const cursor = new Date(from.getTime());
  cursor.setUTCSeconds(0, 0);
  cursor.setUTCMinutes(cursor.getUTCMinutes() + 1);
  for (let i = 0; i < 366 * 24 * 60; i += 1) {
    if (cronMatches(expr, cursor)) return new Date(cursor);
    cursor.setUTCMinutes(cursor.getUTCMinutes() + 1);
  }
  return cursor;
}
