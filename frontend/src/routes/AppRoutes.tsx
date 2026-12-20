import { Route, Routes } from "react-router-dom";
import { MainLayout } from "@/components/layout/MainLayout";
import { ROUTES } from "@/constants/appConfig";
import { BookingSuccessPage } from "@/pages/customer/BookingSuccessPage";
import { HomePage } from "@/pages/customer/HomePage";
import { HotelListPage } from "@/pages/customer/HotelListPage";
import { ServiceDetailPage } from "@/pages/customer/ServiceDetailPage";
import { ServiceListPage } from "@/pages/customer/ServiceListPage";
import { TourListPage } from "@/pages/customer/TourListPage";
import { NotFoundPage } from "@/pages/NotFoundPage";

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route path={ROUTES.HOME} element={<HomePage />} />
        <Route path={ROUTES.HOTELS} element={<HotelListPage />} />
        <Route path={ROUTES.TOURS} element={<TourListPage />} />
        <Route path={ROUTES.SERVICES} element={<ServiceListPage />} />
        <Route path={ROUTES.SERVICE_DETAIL} element={<ServiceDetailPage />} />
        <Route path={ROUTES.BOOKING_DETAIL} element={<BookingSuccessPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
