import { Server } from "socket.io";
import prisma from "../config/prisma.js";
import { verifyAccessToken } from "../utils/jwt.util.js";
import { resolveSession } from "../utils/session.util.js";

let io;

/**
 * Initialises Socket.IO on the given http.Server.
 * Call once from src/index.js after creating the HTTP server.
 *
 * Clients don't choose what to subscribe to. Each connection is placed in rooms
 * derived from its verified session, and broadcast() works out from the
 * quotation who is allowed to hear about it:
 *   customer:<customerId>  the customer the quotation is for
 *   rep:<userId>           the sales rep who owns it
 *   staff:<companyId>      managers, finance and admins of the company
 *
 * Auth: JWT passed as handshake auth token:
 *   io({ auth: { token: "Bearer ..." } })
 */
export function initSocketIO(httpServer) {
  io = new Server(httpServer, {
    cors: { origin: "*", methods: ["GET", "POST"] },
  });

  io.use(async (socket, next) => {
    try {
      const raw = String(socket.handshake.auth?.token ?? "");
      const token = raw.startsWith("Bearer ") ? raw.slice(7) : raw;
      const session = await resolveSession(verifyAccessToken(token));
      if (!session) return next(new Error("Unauthorized"));
      socket.auth = session;
      next();
    } catch {
      next(new Error("Unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    const { sub, companyId, accountType, role } = socket.auth;
    if (accountType === "CUSTOMER") socket.join(`customer:${sub}`);
    else if (role === "SALES_REP") socket.join(`rep:${sub}`);
    else socket.join([`staff:${companyId}`, `rep:${sub}`]);
  });

  return io;
}

// The customer only learns that something changed; the portal then re-reads the
// quotation through its own filtered endpoint. Risk scores, limits and internal
// rejection reasons never leave the company this way.
const INTERNAL_ONLY_EVENTS = new Set(["QUOTATION_CREATED", "QUOTATION_ESCALATED"]);

/**
 * Tells everyone allowed to see a quotation that it changed.
 * Fire-and-forget: never throws and no-ops if IO is not initialised.
 *
 * @param {string} quotationId
 * @param {object} payload  e.g. { event: "PROPOSAL_CREATED", ... }
 */
export function broadcast(quotationId, payload) {
  if (!io) return;
  prisma.quotation
    .findUnique({
      where: { id: quotationId },
      select: { companyId: true, customerId: true, repId: true },
    })
    .then((q) => {
      if (!q) return;
      io.to([`staff:${q.companyId}`, `rep:${q.repId}`]).emit("quotation:update", { ...payload, quotationId });
      if (!INTERNAL_ONLY_EVENTS.has(payload.event)) {
        io.to(`customer:${q.customerId}`).emit("quotation:update", { event: payload.event, quotationId });
      }
    })
    .catch((e) => console.error(`[socket] broadcast for ${quotationId}:`, e.message));
}
