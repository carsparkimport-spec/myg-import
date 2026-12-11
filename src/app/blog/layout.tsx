import type { Metadata } from "next";

// Page en double : Google doit retenir /jp/blog.
export const metadata: Metadata = { alternates: { canonical: "/jp/blog" } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
