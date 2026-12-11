// Titre, description et adresse de référence de la page marque.
export { brandMetadata as generateMetadata } from "@/lib/seo";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
