"use client";

import { useEffect, useState } from "react";
import { formatINRFromPaise } from "@/lib/utils";

export default function PaymentsPage() {
  const [payments, setPayments] = useState<any[]>([]);
  useEffect(() => {
    fetch("/api/admin/payments")
      .then((r) => r.json())
      .then((d) => setPayments(d.payments || []));
  }, []);

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-4xl">Payments</h1>
        <a className="rounded-full bg-white/10 px-4 py-2" href="/api/admin/payments?export=csv">
          Download CSV
        </a>
      </div>
      <div className="mt-6 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-white/50">
            <tr>
              <th className="p-2">Customer</th>
              <th className="p-2">Phone</th>
              <th className="p-2">Plan</th>
              <th className="p-2">Amount</th>
              <th className="p-2">Method</th>
              <th className="p-2">Txn / receipt</th>
              <th className="p-2">Date</th>
              <th className="p-2">Status</th>
            </tr>
          </thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id} className="border-t border-white/10">
                <td className="p-2">{p.customer.fullName}</td>
                <td className="p-2">{p.customer.phone}</td>
                <td className="p-2">{p.subscription?.plan.name}</td>
                <td className="p-2">{formatINRFromPaise(p.amountPaise)}</td>
                <td className="p-2">{p.method}</td>
                <td className="p-2">{p.razorpayPaymentId || p.receiptNumber}</td>
                <td className="p-2">{new Date(p.paidAt || p.createdAt).toLocaleString("en-IN")}</td>
                <td className="p-2">{p.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
