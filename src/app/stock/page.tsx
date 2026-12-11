import StockClient from './StockClient';
import { getStockCards } from '@/lib/seo';

export default function StockPage() {
  return <StockClient initialVehicles={getStockCards()} />;
}
