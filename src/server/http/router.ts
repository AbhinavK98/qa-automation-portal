import type { Ctx } from "./context.js";

export type Handler = (ctx: Ctx) => Promise<void> | void;

export interface RouteOpts {
  auth?: boolean;
}

interface Route {
  method: string;
  pattern: RegExp;
  keys: string[];
  handler: Handler;
  auth: boolean;
}

function compile(path: string): { pattern: RegExp; keys: string[] } {
  const keys: string[] = [];
  const source = path
    .split("/")
    .map((seg) => {
      if (seg === "*") {
        keys.push("wildcard");
        return "(.*)";
      }
      if (seg.startsWith(":")) {
        keys.push(seg.slice(1));
        return "([^/]+)";
      }
      return seg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    })
    .join("/");
  return { pattern: new RegExp(`^${source}$`), keys };
}

export class Router {
  private readonly routes: Route[] = [];

  add(method: string, path: string, handler: Handler, opts: RouteOpts = {}): void {
    const { pattern, keys } = compile(path);
    this.routes.push({
      method: method.toUpperCase(),
      pattern,
      keys,
      handler,
      auth: opts.auth !== false,
    });
  }

  get(path: string, handler: Handler, opts?: RouteOpts): void {
    this.add("GET", path, handler, opts);
  }

  post(path: string, handler: Handler, opts?: RouteOpts): void {
    this.add("POST", path, handler, opts);
  }

  patch(path: string, handler: Handler, opts?: RouteOpts): void {
    this.add("PATCH", path, handler, opts);
  }

  delete(path: string, handler: Handler, opts?: RouteOpts): void {
    this.add("DELETE", path, handler, opts);
  }

  match(ctx: Ctx): Route | undefined {
    for (const route of this.routes) {
      if (route.method !== ctx.method) continue;
      const m = ctx.url.pathname.match(route.pattern);
      if (!m) continue;
      const params: Record<string, string> = {};
      route.keys.forEach((k, i) => {
        params[k] = decodeURIComponent(m[i + 1] ?? "");
      });
      ctx.params = params;
      return route;
    }
    return undefined;
  }
}
