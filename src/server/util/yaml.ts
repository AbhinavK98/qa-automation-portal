/**
 * Minimal YAML subset parser for catalog.seed.yaml (maps, lists, scalars).
 * Avoids a third-party YAML dependency.
 */
type YamlValue = string | number | boolean | null | YamlValue[] | { [k: string]: YamlValue };

export function parseYaml(input: string): YamlValue {
  const lines = input.replace(/\t/g, "  ").split(/\r?\n/);
  let i = 0;

  function indentOf(line: string): number {
    const m = line.match(/^ */);
    return m ? m[0].length : 0;
  }

  function parseScalar(raw: string): YamlValue {
    const v = raw.trim();
    if (v === "" || v === "null" || v === "~") return null;
    if (v === "true") return true;
    if (v === "false") return false;
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      return v.slice(1, -1);
    }
    if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
    return v;
  }

  function parseBlock(minIndent: number): YamlValue {
    while (i < lines.length && (lines[i].trim() === "" || lines[i].trim().startsWith("#"))) i += 1;
    if (i >= lines.length) return {};
    const first = lines[i];
    const ind = indentOf(first);
    if (ind < minIndent) return {};
    if (first.trimStart().startsWith("- ")) {
      const arr: YamlValue[] = [];
      while (i < lines.length) {
        const line = lines[i];
        if (line.trim() === "" || line.trim().startsWith("#")) {
          i += 1;
          continue;
        }
        const cur = indentOf(line);
        if (cur < ind) break;
        if (!line.trimStart().startsWith("- ")) break;
        const rest = line.trimStart().slice(2);
        i += 1;
        if (rest.includes(":") && !rest.startsWith("{")) {
          const obj: { [k: string]: YamlValue } = {};
          const idx = rest.indexOf(":");
          const key = rest.slice(0, idx).trim();
          const val = rest.slice(idx + 1).trim();
          if (val) obj[key] = parseScalar(val);
          const nested = parseBlock(cur + 1);
          if (nested && typeof nested === "object" && !Array.isArray(nested)) {
            Object.assign(obj, nested);
          }
          arr.push(obj);
        } else if (rest) {
          arr.push(parseScalar(rest));
        } else {
          arr.push(parseBlock(cur + 1));
        }
      }
      return arr;
    }
    const obj: { [k: string]: YamlValue } = {};
    while (i < lines.length) {
      const line = lines[i];
      if (line.trim() === "" || line.trim().startsWith("#")) {
        i += 1;
        continue;
      }
      const cur = indentOf(line);
      if (cur < ind) break;
      if (line.trimStart().startsWith("- ")) break;
      const trimmed = line.trim();
      const idx = trimmed.indexOf(":");
      if (idx < 0) {
        i += 1;
        continue;
      }
      const key = trimmed.slice(0, idx).trim();
      const val = trimmed.slice(idx + 1).trim();
      i += 1;
      if (val) {
        obj[key] = parseScalar(val);
      } else {
        obj[key] = parseBlock(cur + 1);
      }
    }
    return obj;
  }

  return parseBlock(0);
}
