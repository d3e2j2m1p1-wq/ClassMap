// Which parts of Vetro are in ClassMap Library: the collection, search, titles, calendar, stats,
// settings, video, frame search, manga from your own files, the secret folder, AI comments with
// your own key. "/books" is the Class shelf (the class library). For You is not part of ClassMap.
// Sync is Google Drive's (components/providers/AuthProvider.tsx), so there is no sign-in page.
export const PAGES_ON = new Set<string>(["/", "/search", "/books", "/calendar", "/stats", "/settings", "/secret", "/ai"]);
export const pageOn = (href: string) => PAGES_ON.has(href);
