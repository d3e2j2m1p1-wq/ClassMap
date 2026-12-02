// next/link for ClassMap: an ordinary link on the hash router (shims/router.tsx)
import React from "react";
import { toHref } from "./router";

type Props = Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { href: string | { pathname?: string }; prefetch?: boolean; replace?: boolean; scroll?: boolean };
const Link = React.forwardRef<HTMLAnchorElement, Props>(function Link({ href, prefetch, replace, scroll, ...rest }, ref) {
  const h = typeof href === "string" ? href : href.pathname || "/";
  return <a ref={ref} href={toHref(h)} {...rest} />;
});
export default Link;
