import { Route, Routes } from "react-router-dom";
import { MainLayout } from "@/components/layout/MainLayout";
import { ROUTES } from "@/constants/appConfig";
import { AdminDashboardPage } from "@/pages/admin/AdminDashboardPage";
import { LoginPage } from "@/pages/auth/LoginPage";
import { RegisterPage } from "@/pages/auth/RegisterPage";
import { BookingSuccessPage } from "@/pages/customer/BookingSuccessPage";
import { HomePage } from "@/pages/customer/HomePage";
import { HotelListPage } from "@/pages/customer/HotelListPage";
import { MyBookingsPage } from "@/pages/customer/MyBookingsPage";
import { ProfilePage } from "@/pages/customer/ProfilePage";
import { ServiceDetailPage } from "@/pages/customer/ServiceDetailPage";
import { ServiceListPage } from "@/pages/customer/ServiceListPage";
import { TourListPage } from "@/pages/customer/TourListPage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { AdminRoute } from "@/routes/AdminRoute";
import { ProtectedRoute } from "@/routes/ProtectedRoute";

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
        <Route path={ROUTES.LOGIN} element={<LoginPage />} />
        <Route path={ROUTES.REGISTER} element={<RegisterPage />} />
        <Route
          path={ROUTES.PROFILE}
          element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path={ROUTES.MY_BOOKINGS}
          element={
            <ProtectedRoute>
              <MyBookingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path={ROUTES.ADMIN}
          element={
            <AdminRoute>
              <AdminDashboardPage />
            </AdminRoute>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
