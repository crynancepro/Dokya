import { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_PRICING_CONFIG,
  DynamicPricingConfig,
  ServiceCatalogItem,
  HomeServiceType,
  buildDynamicServiceCatalog
} from '../types/homeServices';
import { subscribeToPricingConfig } from '../lib/homeServicesDb';

export function useDynamicPricing(): {
  pricing: DynamicPricingConfig;
  catalog: Record<HomeServiceType, ServiceCatalogItem>;
  loading: boolean;
} {
  const [pricing, setPricing] = useState<DynamicPricingConfig>(DEFAULT_PRICING_CONFIG);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = subscribeToPricingConfig((nextConfig) => {
      setPricing(nextConfig);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const catalog = useMemo(() => buildDynamicServiceCatalog(pricing), [pricing]);

  return { pricing, catalog, loading };
}
