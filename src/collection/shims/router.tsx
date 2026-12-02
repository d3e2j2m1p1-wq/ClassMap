// ═══════════════════════════════════════════════
//  ClassMap Library · My collection: a small router in place of Next.js's.
//  Pages live after the # (classmap.dev/library/collection/#/title/42), so the site needs no
//  server-side routes and every page works offline and on refresh.
//  "/books" in Vetro's links goes to ClassMap Library's own shelves (classmap.dev/library/).
// ═══════════════════════════════════════════════
import React, { createContext, useContext, useSyncExternalStore } from "react";

export const CLASSROOM = "/library/";

function read() {
  const h = location.hash.replace(/^#/, "") || "/";
  const [path, query = ""] = h.split("?");
  return { path: path.startsWith("/") ? path : "/" + path, query };
}
let snap = read();
const subs = new Set<() => void>();
const changed = () => { snap = read(); subs.forEach((f) => f()); };
if (typeof window !== "undefined") window.addEventListener("hashchange", changed);
export const useLocation = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => snap);

// a Vetro link → where it goes in ClassMap
export function toHref(href: string): string {
  if (/^(https?:|mailto:|tel:|#|blob:|data:)/.test(href)) return href;
  if (href === "/books" || href.startsWith("/books/")) return CLASSROOM;
  return "#" + (href.startsWith("/") ? href : "/" + href);
}
export function go(href: string, replace = false) {
  const to = toHref(href);
  if (!to.startsWith("#")) { location.assign(to); return; }
  if (replace) { history.replaceState(null, "", to); changed(); }
  else if (location.hash === to) changed();
  else location.hash = to.slice(1);
  window.scrollTo(0, 0);
}

// ── Matching pages ──
export interface Route { path: string; component: React.ComponentType }
const ParamsContext = createContext<Record<string, string>>({});
export const useRouteParams = () => useContext(ParamsContext);
function match(pattern: string, path: string): Record<string, string> | null {
  const a = pattern.split("/").filter(Boolean), b = path.split("/").filter(Boolean);
  if (a.length !== b.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(":")) params[a[i].slice(1)] = decodeURIComponent(b[i]);
    else if (a[i] !== b[i]) return null;
  }
  return params;
}
export function Routes({ routes, fallback }: { routes: Route[]; fallback: React.ComponentType }) {
  const { path } = useLocation();
  for (const r of routes) {
    const params = match(r.path, path);
    if (params) {
      const C = r.component;
      return <ParamsContext.Provider value={params}><C key={path} /></ParamsContext.Provider>;
    }
  }
  const F = fallback;
  return <F />;
}
