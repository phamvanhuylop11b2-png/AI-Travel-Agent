import { Router } from "express";
import adminRoutes from "./admin.routes";
import authRoutes from "./auth.routes";
import bookingRoutes from "./booking.routes";
import healthRoutes from "./health.routes";
import serviceRoutes from "./service.routes";

const router = Router();

router.use("/health", healthRoutes);
router.use("/auth", authRoutes);
router.use("/services", serviceRoutes);
router.use("/", bookingRoutes);
router.use("/admin", adminRoutes);

export default router;
