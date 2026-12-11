import type { MetadataRoute } from "next";
import { getVisibleVehicles } from "@/lib/vehicles";
import { BRANDS } from "@/data/brands";
import { SITE_URL, vehiclePath } from "@/lib/seo";

const BASE_URL = SITE_URL;

export default function sitemap(): MetadataRoute.Sitemap {
  const staticPages: MetadataRoute.Sitemap = [
    { url: BASE_URL, lastModified: new Date(), changeFrequency: "weekly", priority: 1 },
    { url: `${BASE_URL}/jp`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.9 },
    { url: `${BASE_URL}/eu`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.9 },
    { url: `${BASE_URL}/jp/stock`, lastModified: new Date(), changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE_URL}/eu/stock`, lastModified: new Date(), changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE_URL}/jp/importation`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.7 },
    { url: `${BASE_URL}/eu/importation`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.7 },
    { url: `${BASE_URL}/jp/encheres`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.7 },
    { url: `${BASE_URL}/jp/simulateur`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE_URL}/eu/simulateur`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE_URL}/jp/blog`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE_URL}/eu/blog`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE_URL}/eu/a-propos`, lastModified: new Date(), changeFrequency: "yearly", priority: 0.5 },
    { url: `${BASE_URL}/eu/contact`, lastModified: new Date(), changeFrequency: "yearly", priority: 0.5 },
    { url: `${BASE_URL}/eu/cgv`, lastModified: new Date(), changeFrequency: "yearly", priority: 0.3 },
  ];

  const vehicles = getVisibleVehicles();
  // Adresse de référence de chaque fiche (pas les copies /voiture/…)
  const vehiclePages: MetadataRoute.Sitemap = vehicles.map((v) => ({
    url: `${BASE_URL}${vehiclePath(v)}`,
    lastModified: new Date(),
    changeFrequency: "weekly" as const,
    priority: 0.85,
  }));

  // Pages marque qui ont au moins un véhicule en stock Europe
  const makes = new Set(vehicles.filter((v) => v.origin !== "Japon").map((v) => v.make.toLowerCase()));
  const brandPages: MetadataRoute.Sitemap = BRANDS.filter((b) => makes.has(b.name.toLowerCase())).map((b) => ({
    url: `${BASE_URL}/eu/stock/${b.slug}`,
    lastModified: new Date(),
    changeFrequency: "weekly" as const,
    priority: 0.8,
  }));

  return [...staticPages, ...brandPages, ...vehiclePages];
}
