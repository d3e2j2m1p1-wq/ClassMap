// Which parts of Vetro are in ClassMap (V1: the collection, search and titles; V2: calendar, stats,
// settings, video, frame search, manga from your own files; V3: the secret folder, sign-in and sync,
// AI comments with your own key). "/books" is ClassMap Library. For You is not part of ClassMap.
// Sign-in shows only when this site has a Supabase project set up (see lib/supabase/client.ts).
import { isSupabaseConfigured } from "@/lib/supabase/client";

export const PAGES_ON = new Set<string>(["/", "/search", "/books", "/calendar", "/stats", "/settings", "/secret", "/ai"]);
export const pageOn = (href: string) => (href === "/login" ? isSupabaseConfigured : PAGES_ON.has(href));
