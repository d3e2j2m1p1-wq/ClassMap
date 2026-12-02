// next/navigation for ClassMap: the same hooks, on the hash router (shims/router.tsx)
import { useMemo } from "react";
import { go, useLocation, useRouteParams } from "./router";

export function useRouter() {
  return useMemo(() => ({
    push: (href: string) => go(href),
    replace: (href: string) => go(href, true),
    back: () => (history.length > 1 ? history.back() : go("/")),
    forward: () => history.forward(),
    refresh: () => {},
    prefetch: () => {},
  }), []);
}
export const usePathname = () => useLocation().path;
export function useSearchParams() {
  const { query } = useLocation();
  return useMemo(() => new URLSearchParams(query), [query]);
}
export const useParams = <T extends Record<string, string> = Record<string, string>>() => useRouteParams() as T;
export function redirect(href: string): never { go(href, true); throw new Error("redirect"); }
export function notFound(): never { go("/", true); throw new Error("not found"); }
