import type { Metadata } from "next";

// Page en double : Google doit retenir /jp/simulateur.
export const metadata: Metadata = { alternates: { canonical: "/jp/simulateur" } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
