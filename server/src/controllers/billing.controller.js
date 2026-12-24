import { recordPaymentSchema } from "../validators/billing.validator.js";
import * as billingService from "../services/billing.service.js";

export async function list(req, res, next) {
  try {
    res.json(await billingService.listBilling(req.auth.companyId));
  } catch (err) {
    next(err);
  }
}

export async function recordPayment(req, res, next) {
  try {
    const data = recordPaymentSchema.parse(req.body);
    const { companyId, sub } = req.auth;
    res.status(201).json(await billingService.recordPayment(companyId, sub, req.params.id, data));
  } catch (err) {
    next(err);
  }
}

export async function cancelSubscription(req, res, next) {
  try {
    const { companyId, sub } = req.auth;
    res.json(await billingService.cancelSubscription(companyId, sub, req.params.id));
  } catch (err) {
    next(err);
  }
}
