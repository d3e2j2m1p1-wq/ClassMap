// ═══════════════════════════════════════════════
//  ClassMap Library · Class shelf: the class library (src/library) inside Library's frame.
//  Its code loads the first time the Class shelf opens; the books stay in their own database.
// ═══════════════════════════════════════════════
import React, { useEffect, useRef } from "react";
import { useLocation, go } from "../shims/router";

export default function ClassShelfPage() {
  const box = useRef<HTMLDivElement | null>(null);
  const { query } = useLocation();
  useEffect(() => {
    const el = box.current!;
    let gone = false;
    import("../../library/main.js").then((m) => { if (!gone) void m.mountClassroom(el); });
    return () => { gone = true; import("../../library/main.js").then((m) => m.unmountClassroom(el)); };
  }, []);
  // a Send & receive link (…/library/#receive=CODE arrives here as #/books?receive=CODE)
  useEffect(() => {
    const code = new URLSearchParams(query).get("receive") || "";
    if (!code) return;
    go("/books", true);                                 // the code is used once
    import("../../library/main.js").then((m) => m.receiveCode(code));
  }, [query]);
  // a book from Recent in the app bar (…/library/#book=ID arrives here as #/books?book=ID)
  useEffect(() => {
    const id = new URLSearchParams(query).get("book") || "";
    if (!id) return;
    go("/books", true);
    import("../../library/main.js").then((m) => m.showBook(id));
  }, [query]);
  return <div ref={box} className="lb-embed" aria-label="Books" />;
}
