import type { Metadata } from "next";

// Page en double : Google doit retenir /jp/encheres.
export const metadata: Metadata = { alternates: { canonical: "/jp/encheres" } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
