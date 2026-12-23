import { httpClient } from "@/api/httpClient";

export type ServiceType = "HOTEL" | "TOUR";
export type PriceStatus = "VERIFIED" | "REFERENCE" | "UNVERIFIED";

export interface ImageAttribution {
  title?: string;
  alt?: string;
  author?: string;
  sourceName?: string;
  sourceUrl?: string | null;
  license?: string;
  licenseUrl?: string | null;
  isIllustrative?: boolean;
  isPlaceholder?: boolean;
  label?: string;
}

export interface OptionalAddonRule {
  name: string;
  minGuests: number;
  requiresSeparateRequest: boolean;
  note: string;
}

export interface OptionBookingRules {
  guestUnit?: "ADULT" | "GUEST" | "ROOM";
  belowMinGuestsAction?: "CONTACT_FOR_QUOTE";
  belowMinGuestsMessage?: string;
  optionalAddon?: OptionalAddonRule;
  childPricingSupported?: boolean;
  childPricingNotice?: string;
}

export interface SourceLink {
  label: string;
  url: string;
}

export interface ItineraryStep {
  time: string;
  activity: string;
}

export interface TourScheduleDate {
  date: string;
  capacity: number;
  remainingQuantity: number;
  isSimulated: boolean;
}

export interface ServiceOption {
  id: string;
  code: string;
  serviceId: string;
  name: string;
  unitPriceVnd: number | null;
  priceUnit: string;
  priceStatus: PriceStatus;
  priceNote: string | null;
  sourceUrl: string | null;
  minGuests: number;
  maxGuests: number | null;
  bookingRules: OptionBookingRules | null;
  isActive: boolean;
  scheduleDates?: TourScheduleDate[];
}

export interface ServiceSummary {
  id: string;
  code: string;
  type: ServiceType;
  name: string;
  area: string;
  address: string | null;
  imageUrl: string | null;
  imageAttribution: ImageAttribution | null;
  fromPriceVnd: number | null;
  fromPriceStatus: PriceStatus;
  priceUnit: string;
  hasUnverifiedPrice: boolean;
  isActive: boolean;
  optionCount: number;
}

export interface ServiceDetail {
  id: string;
  code: string;
  type: ServiceType;
  name: string;
  area: string;
  address: string | null;
  addressNote: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  latitude: number | null;
  longitude: number | null;
  coordinatesVerified: boolean;
  description: string | null;
  amenities: string[] | null;
  destinations: string[] | null;
  durationDays: number | null;
  itinerary: ItineraryStep[] | null;
  conditions: string | null;
  imageUrl: string | null;
  imageAttribution: ImageAttribution | null;
  sourceUrls: SourceLink[] | null;
  isActive: boolean;
  options: ServiceOption[];
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ServiceListResponse {
  data: ServiceSummary[];
  meta: PaginationMeta;
}

export interface ServiceListParams {
  keyword?: string;
  type?: ServiceType;
  area?: string;
  minPriceVnd?: number;
  maxPriceVnd?: number;
  page?: number;
  limit?: number;
}

export async function fetchServices(
  params: ServiceListParams,
  signal?: AbortSignal
): Promise<ServiceListResponse> {
  const query: Record<string, string | number> = {};
  if (params.keyword?.trim()) query.keyword = params.keyword.trim();
  if (params.type) query.type = params.type;
  if (params.area?.trim()) query.area = params.area.trim();
  if (params.minPriceVnd !== undefined) query.minPriceVnd = params.minPriceVnd;
  if (params.maxPriceVnd !== undefined) query.maxPriceVnd = params.maxPriceVnd;
  if (params.page !== undefined) query.page = params.page;
  if (params.limit !== undefined) query.limit = params.limit;

  const response = await httpClient.get<ServiceListResponse>("/services", {
    params: query,
    signal,
  });
  return response.data;
}

export async function fetchServiceById(
  id: string,
  signal?: AbortSignal
): Promise<ServiceDetail> {
  const response = await httpClient.get<{ data: ServiceDetail }>(
    `/services/${encodeURIComponent(id)}`,
    { signal }
  );
  return response.data.data;
}

