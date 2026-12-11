import type { Metadata } from "next";

export const metadata: Metadata = {
  alternates: { canonical: "/eu/cgv" },
  title: "Conditions Générales de Vente",
  description:
    "Consultez les conditions générales de vente et d'importation de MYG Import pour les véhicules japonais au Luxembourg.",
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
