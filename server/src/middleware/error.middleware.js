import { ZodError } from "zod";
import { isForeignKeyError } from "../utils/prismaError.util.js";

export function errorHandler(err, req, res, next) {
  if (err instanceof ZodError) {
    const { fieldErrors, formErrors } = err.flatten();
    const first = formErrors[0] ?? Object.values(fieldErrors).flat()[0];
    return res.status(400).json({ error: first ?? "Validation failed", details: err.flatten() });
  }

  if (err.status && err.status !== 500) {
    return res.status(err.status).json({
      error: err.message,
      ...(err.remainingAttempts !== undefined ? { remainingAttempts: err.remainingAttempts } : {}),
    });
  }

  // Everything below is unexpected: log it in full, but never send database or
  // code details to the client.
  console.error(err);
  if (err.code === "P2002") return res.status(409).json({ error: "That record already exists" });
  if (err.code === "P2025") return res.status(404).json({ error: "Record not found" });
  if (isForeignKeyError(err)) return res.status(409).json({ error: "This record is linked to other records" });
  res.status(500).json({ error: "Something went wrong on our side. Please try again." });
}
