import type { Metadata } from "next";

// Page en double : Google doit retenir /jp/importation.
export const metadata: Metadata = { alternates: { canonical: "/jp/importation" } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
