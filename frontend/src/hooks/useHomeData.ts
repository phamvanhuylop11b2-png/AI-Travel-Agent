import { useCallback, useEffect, useState } from "react";
import { getErrorMessage, isRequestCanceled } from "@/api/httpClient";
import { fetchServices, type ServiceSummary } from "@/api/serviceApi";

export interface FeaturedArea {
  area: string;
  count: number;
  hotelCount: number;
  tourCount: number;
  imageUrl: string | null;
}

interface UseHomeDataResult {
  bannerImageUrl: string | null;
  featuredAreas: FeaturedArea[];
  featuredHotels: ServiceSummary[];
  featuredTours: ServiceSummary[];
  loading: boolean;
  error: string | null;
  retry: () => void;
}

const FEATURED_LIMIT = 4;

function groupServicesByArea(services: ServiceSummary[]): FeaturedArea[] {
  const map = new Map<string, FeaturedArea>();

  for (const svc of services) {
    const existing = map.get(svc.area);
    if (!existing) {
      map.set(svc.area, {
        area: svc.area,
        count: 1,
        hotelCount: svc.type === "HOTEL" ? 1 : 0,
        tourCount: svc.type === "TOUR" ? 1 : 0,
        imageUrl: svc.imageUrl,
      });
    } else {
      existing.count += 1;
      if (svc.type === "HOTEL") existing.hotelCount += 1;
      if (svc.type === "TOUR") existing.tourCount += 1;
      if (!existing.imageUrl && svc.imageUrl) {
        existing.imageUrl = svc.imageUrl;
      }
    }
  }

  return Array.from(map.values()).sort((a, b) => b.count - a.count);
}

export function useHomeData(): UseHomeDataResult {
  const [bannerImageUrl, setBannerImageUrl] = useState<string | null>(null);
  const [featuredAreas, setFeaturedAreas] = useState<FeaturedArea[]>([]);
  const [featuredHotels, setFeaturedHotels] = useState<ServiceSummary[]>([]);
  const [featuredTours, setFeaturedTours] = useState<ServiceSummary[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState<number>(0);

  const retry = useCallback(() => {
    setReloadKey((prev) => prev + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    Promise.all([
      fetchServices({ page: 1, limit: 50 }, controller.signal),
      fetchServices({ type: "HOTEL", page: 1, limit: FEATURED_LIMIT }, controller.signal),
      fetchServices({ type: "TOUR", page: 1, limit: FEATURED_LIMIT }, controller.signal),
    ])
      .then(([allRes, hotelRes, tourRes]) => {
        const grouped = groupServicesByArea(allRes.data);
        const preferredBanner =
          allRes.data.find((s) => s.area.includes("Hồ Núi Cốc") && s.imageUrl)?.imageUrl ??
          allRes.data.find((s) => s.imageUrl)?.imageUrl ??
          null;

        setBannerImageUrl(preferredBanner);
        setFeaturedAreas(grouped);
        setFeaturedHotels(hotelRes.data);
        setFeaturedTours(tourRes.data);
      })
      .catch((err) => {
        if (isRequestCanceled(err)) return;
        setError(getErrorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [reloadKey]);

  return {
    bannerImageUrl,
    featuredAreas,
    featuredHotels,
    featuredTours,
    loading,
    error,
    retry,
  };
}

