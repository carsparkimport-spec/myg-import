import type { Metadata } from "next";

// Page en double : Google doit retenir /eu/cgv.
export const metadata: Metadata = { alternates: { canonical: "/eu/cgv" } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
