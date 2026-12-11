import type { Metadata } from "next";

// Page en double : Google doit retenir /eu/stock.
export const metadata: Metadata = { alternates: { canonical: "/eu/stock" } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
