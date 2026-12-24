# DealFlow360

An Intelligent, Self-Governing Sales Operations Platform — Odoo Hackathon 2026 Finals project.

Handles multi-tier discount governance with automated approval routing, rule-based upsell/cross-sell recommendations, multi-warehouse fulfillment splitting with backorder handling, hybrid billing (one-time + recurring subscriptions on the same order), deal health monitoring, and customer-facing portal negotiation on live quotations.

**Live link :**[Watch on Youtube](https://youtu.be/unIG7MLNmmE)

## Tech Stack (finalized)

- Frontend: React (Vite) — `client/`
- Backend: Node.js + Express — `server/`
- Validation: Zod
- Database: PostgreSQL through Prisma
- Cache: Redis — stock levels, login throttling and email codes
- Live updates: Socket.IO

## Running it locally

You need Node 20+, and Docker for PostgreSQL and Redis (or your own copies of both).

1. Start the databases:

   ```bash
   docker compose up -d
   ```

2. Copy `server/.env.example` to `server/.env` and set `JWT_SECRET`. `SMTP_USER` and `SMTP_PASS` are only needed to really send emails: in development, codes are printed to the server console when an email can't be sent.

3. Set up and start the server (port 5001):

   ```bash
   cd server
   npm install
   npx prisma migrate deploy
   npx prisma generate
   npm run dev
   ```

4. In a second terminal, start the client (port 5173):

   ```bash
   cd client
   npm install
   npm run dev
   ```

For demo data, run `npx prisma db seed` in `server/`. **It wipes every table first.** The accounts and their password are printed when it finishes.

After pulling changes, run `npm install` in both folders and `npx prisma migrate deploy` in `server/`.

## Structure

- `client/src/`
  - `pages/`, `components/` — rep workspace screens; the customer portal is in `components/customer-portal/`
  - `services/` — API calls, all through `lib/api.js`
  - `hooks/useQuotationSocket.js` — live updates
  - `config/roleAccess.js` — which roles see which section
- `server/src/`
  - `routes/` → `controllers/` → `services/` — endpoints, request handling, business logic
  - `validators/` — Zod schemas
  - `middleware/` — authentication, role checks, errors
  - `sockets/` — decides who receives which live event
  - `jobs/` — runs every minute: expires proposals, retries unfinished orders, renews subscriptions
- `server/prisma/` — schema, migrations and demo data

## Business rules

- **Discount approval:** each line is checked against the stricter of the customer's tier ceiling and the product category's ceiling. A side with no limit configured doesn't restrict anything. The risk score is the number of percentage points over the limit, added up across lines. The approval ranges (Products → discount rules) decide whether that score needs a Manager, Finance after the Manager, or both. Ranges include both ends; a score in a gap between ranges is treated like the next range up; a score above every range needs everyone; with no ranges configured, any score above zero needs a Manager.
- **Quotation lifecycle:** Draft → (Pending Approval) → Approved → (Negotiating) → Confirmed → Fulfilled. A returned quotation goes back to Draft. Rejected and expired ones can be reopened as Draft, and anything not yet confirmed can be cancelled.
- **Negotiation:** accepting new terms rechecks them against the limits, so a bigger discount can send the quotation back for approval. Unanswered proposals expire.
- **Fulfillment:** prefer one warehouse that can cover the whole line, then warehouses already used in the order, then the cheapest by shipping weight. What can't be shipped is backordered and sent, oldest order first, when stock arrives. This is a heuristic that keeps shipments few, not an optimal solver. Products not marked as physical skip stock entirely.
- **Billing:** one-time lines are invoiced once. Recurring prices are per month: weekly bills are 12/52 of it, quarterly 3×, yearly 12×. A specific tenure is billed monthly for that many months and then ends. Finance or an Admin records payments and cancels subscriptions; unused paid time is credited.
- **Accounts:** signing up with a new company ID creates the company and makes you its Admin. Signing up into an existing company needs that company's Admin to approve you on the Team page.
