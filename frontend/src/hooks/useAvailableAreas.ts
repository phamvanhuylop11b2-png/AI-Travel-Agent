import { useEffect, useState } from "react";
import { isRequestCanceled } from "@/api/httpClient";
import { fetchServices, type ServiceType } from "@/api/serviceApi";

/**
 * Lấy danh sách khu vực thực tế từ Backend API để nạp vào bộ lọc khu vực.
 */
export function useAvailableAreas(type?: ServiceType): string[] {
  const [areas, setAreas] = useState<string[]>([]);

  useEffect(() => {
    const controller = new AbortController();

    fetchServices({ type, page: 1, limit: 50 }, controller.signal)
      .then((res) => {
        const unique = Array.from(
          new Set(res.data.map((item) => item.area).filter(Boolean))
        ).sort((a, b) => a.localeCompare(b, "vi"));
        setAreas(unique);
      })
      .catch((err) => {
        if (isRequestCanceled(err)) return;
        setAreas([]);
      });

    return () => {
      controller.abort();
    };
  }, [type]);

  return areas;
}

