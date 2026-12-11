import type { Metadata } from "next";

// Page en double : Google doit retenir /eu/a-propos.
export const metadata: Metadata = { alternates: { canonical: "/eu/a-propos" } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
