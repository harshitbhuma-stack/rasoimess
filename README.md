# RASOI MESS

Premium tiffin subscription platform for **D:\rasoi mess**.

Stack: Next.js 14, TypeScript, Prisma ORM, **TiDB Cloud (MySQL)**, Razorpay, OTP login.

Unused tiffins **carry forward until consumed**. A calendar month never expires or resets a balance. A new package is sold only after remaining tiffins reach **zero** and payment is **verified on the server**.

## 1. TiDB Cloud (required)

This app does **not** use SQLite, PostgreSQL, Neon, Supabase Database, or Firebase as the primary database.

1. Create a TiDB Cloud Serverless (or Dedicated) cluster.
2. Create database `rasoi_mess`.
3. Cluster → **Connect** → Prisma / MySQL. Copy the URI.
4. Put it in `.env` as `DATABASE_URL`. Example:

```
mysql://USER:PASSWORD@gateway01.ap-south-1.prod.aws.tidbcloud.com:4000/rasoi_mess?sslaccept=strict
```

If this folder already had data in another engine, run `npm run db:backup` (or export from the old console) **before** pointing `DATABASE_URL` at a new cluster. Do not drop customer or payment tables.

## 2. Run on this PC

```powershell
cd "D:\rasoi mess"
copy .env.example .env
# paste your TiDB DATABASE_URL into .env
npm install
npx prisma generate
npx prisma db push
npm run db:seed
npm run dev
```

- Customer site: http://localhost:3000  
- Admin: http://localhost:3000/admin  

TiDB Cloud Serverless works best with `prisma db push` (no Prisma shadow database). Dedicated clusters can use `npx prisma migrate deploy`.

## 3. First admin login

Read from `.env` only (never shipped to the browser):

- `ADMIN_INITIAL_USERNAME`
- `ADMIN_INITIAL_PASSWORD`

You must change the password after the first login.

## 4. Production keys

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | TiDB Cloud MySQL URI (server-side only) |
| `AUTH_SECRET` | JWT signing secret |
| `FAST2SMS_API_KEY` | SMS OTP. If empty, OTP is printed in the **server terminal** in development only |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Checkout. Packages stay locked until signature verification succeeds |
| `RAZORPAY_WEBHOOK_SECRET` | `POST /api/payments/webhook` |
| `CRON_SECRET` | Optional header `x-cron-secret` for `/api/cron/carry-forward` |

Without Razorpay keys, checkout returns a configuration error instead of a fake success.

## 5. Business rules

- Two-time package = 60 tiffins; one-time = 30 (plan-driven in admin).
- Only **YES** bookings deduct a tiffin. **NO** never deducts.
- Morning and evening are independent. Deadlines use **Asia/Kolkata** (default 9:10 AM / 5:10 PM).
- Remaining tiffins carry across months. No automatic renewal while remaining &gt; 0.
- At remaining = 0, YES bookings lock until a verified Razorpay (or admin-recorded) package purchase.
- Customer login is phone + OTP, not phone-only.
