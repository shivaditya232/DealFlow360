import { Router } from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import * as billingController from "../controllers/billing.controller.js";

const router = Router();

router.use(authenticate, authorize("FINANCE", "ADMIN"));

router.get("/", billingController.list);
router.post("/invoices/:id/payments", billingController.recordPayment);
router.post("/subscriptions/:id/cancel", billingController.cancelSubscription);

export default router;
