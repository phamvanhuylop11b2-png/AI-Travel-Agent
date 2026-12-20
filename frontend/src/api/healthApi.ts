import { httpClient } from "@/api/httpClient";

export interface HealthData {
  status: "ok" | "degraded";
  service: string;
  database: "connected" | "disconnected";
  timestamp: string;
}

interface HealthResponse {
  data: HealthData;
}

export async function fetchBackendHealth(): Promise<HealthData> {
  const response = await httpClient.get<HealthResponse>("/health");
  return response.data.data;
}

