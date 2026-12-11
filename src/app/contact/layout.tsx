import type { Metadata } from "next";

// Page en double : Google doit retenir /eu/contact.
export const metadata: Metadata = { alternates: { canonical: "/eu/contact" } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
