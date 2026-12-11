import BrandStockClient from './BrandStockClient';
import { getStockCards } from '@/lib/seo';

export default function BrandStockPage() {
  return <BrandStockClient initialVehicles={getStockCards()} />;
}
