import React, { useEffect, useState } from "react";
import {
  collection,
  query,
  where,
  onSnapshot,
  doc,
  getDoc,
  addDoc,
  updateDoc,
  Timestamp,
} from "firebase/firestore";
import {
  IndianRupee,
  ChevronRight,
  ShieldCheck,
  Receipt,
  Download,
  Clock,
} from "lucide-react";
import { db } from "../../firebase";
import { useNotifications } from "../../contexts/NotificationContext";
import { formatINR } from "../../lib/format";
import {
  PageHeader,
  StatusBadge,
  EmptyState,
  SkeletonBlock,
  SkeletonCard,
  ModalShell,
} from "../ui";

const DEFAULT_TERM_ID = "2026-27-term1";
const DEFAULT_TERM_LABEL = "Term 1, Academic Year 2026-27";
const DEFAULT_AMOUNT = 30000;

const safeDate = (ts) => {
  if (!ts) return "Date not set";
  try {
    const dateObj = ts.toDate ? ts.toDate() : new Date(ts);
    return dateObj.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch (err) {
    return "Invalid Date";
  }
};

export default function StudentFees({ profile }) {
  const [feeStructure, setFeeStructure] = useState(null);
  const [feeLoading, setFeeLoading] = useState(true);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [receiptFor, setReceiptFor] = useState(null);
  const { pushToast } = useNotifications();

  useEffect(() => {
    const loadFeeStructure = async () => {
      try {
        const snap = await getDoc(doc(db, "fee_structure", profile.classAssigned));
        setFeeStructure(snap.exists() ? snap.data() : null);
      } catch (err) {
        console.error("Error loading fee structure:", err);
      } finally {
        setFeeLoading(false);
      }
    };
    loadFeeStructure();

    const q = query(
      collection(db, "fee_transactions"),
      where("studentUid", "==", profile.uid || profile.id)
    );
    const unsub = onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => (b.paidAt?.toMillis?.() || 0) - (a.paidAt?.toMillis?.() || 0));
      setHistory(list);
      setHistoryLoading(false);
    });
    return unsub;
  }, [profile.uid, profile.id, profile.classAssigned]);

  const termId = feeStructure?.termId || DEFAULT_TERM_ID;
  const termLabel = feeStructure?.term || DEFAULT_TERM_LABEL;
  const amount = feeStructure?.amount ?? DEFAULT_AMOUNT;
  const dueDate = feeStructure?.dueDate;

  const currentTx = history.find((h) => h.termId === termId);
  const hasPaid = currentTx?.status === "Paid";

  const loadRazorpayScript = () => {
    return new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const handlePay = async () => {
    setPaying(true);

    const isLoaded = await loadRazorpayScript();
    if (!isLoaded) {
      pushToast(
        "Connection Error",
        "Could not load Razorpay. Check your internet connection.",
        "error"
      );
      setPaying(false);
      return;
    }

    const generatedReceiptId = `GES-${Math.floor(Math.random() * 1000000)}`;
    const userId = profile.uid || profile.id;

    const options = {
      key: "rzp_test_TS6vbm5BxlI2r2",
      amount: amount * 100,
      currency: "INR",
      name: "G.E.S. Education Society",
      description: termLabel,
      image: "/image_fb2539.png",
      handler: async (response) => {
        try {
          await addDoc(collection(db, "fee_transactions"), {
            studentUid: userId,
            termId: termId,
            termLabel: termLabel,
            amount: amount,
            status: "Paid",
            paidAt: Timestamp.fromDate(new Date()),
            receiptId: generatedReceiptId,
            razorpayPaymentId: response.razorpay_payment_id,
          });

          await updateDoc(doc(db, "users", userId), {
            feeStatus: "Paid",
          });

          pushToast(
            "Payment successful",
            `Receipt ${generatedReceiptId} has been generated.`,
            "success"
          );
        } catch (err) {
          console.error("FIREBASE ERROR:", err);
          pushToast(
            "Database Error",
            err.message || "Failed to update records. Contact admin.",
            "error"
          );
        }
      },
      prefill: {
        name: profile.name,
        email: profile.email || "",
        contact: profile.phone || "",
      },
      theme: { color: "#4f46e5" },
    };

    const paymentObject = new window.Razorpay(options);
    paymentObject.on("payment.failed", function (response) {
      pushToast("Payment Failed", response.error.description, "error");
    });
    paymentObject.open();
    setPaying(false);
  };

  return (
    <div className="space-y-6 animate-in fade-in pb-12">
      <PageHeader
        title="Fee Portal & Receipts"
        subtitle="Review term tuition dues, complete secure online fee payments, and print official receipts."
        badge={
          !feeLoading && (
            <StatusBadge tone={hasPaid ? "emerald" : "rose"} dot>
              {hasPaid ? "Paid in Full" : "Payment Due"}
            </StatusBadge>
          )
        }
      />

      {/* Active Term Overview Card */}
      <div className="surface-card p-6 md:p-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div>
          <span className="card-label text-indigo-600 dark:text-indigo-400">
            Current Academic Session
          </span>
          <h2 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white mt-1">
            {termLabel}
          </h2>
          <p className="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
            {dueDate
              ? `Due Deadline: ${safeDate(dueDate)}`
              : "Due date to be officially announced"}
          </p>
        </div>

        {feeLoading ? (
          <SkeletonBlock className="w-full md:w-64 h-24" />
        ) : (
          <div
            className={`p-5 rounded-xl border text-center w-full md:w-64 ${
              hasPaid
                ? "bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60"
                : "bg-rose-50/80 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60"
            }`}
          >
            <p
              className={`card-label ${
                hasPaid
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-rose-700 dark:text-rose-400"
              }`}
            >
              {hasPaid ? "Paid in Full" : "Pending Amount"}
            </p>
            <p
              className={`text-2xl sm:text-3xl font-semibold mt-1.5 flex items-center justify-center gap-1 tabular-nums ${
                hasPaid
                  ? "text-emerald-700 dark:text-emerald-300"
                  : "text-rose-700 dark:text-rose-300"
              }`}
            >
              <IndianRupee size={22} /> {hasPaid ? "0" : amount.toLocaleString("en-IN")}
            </p>
          </div>
        )}
      </div>

      {!hasPaid && !feeLoading && (
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handlePay}
            disabled={paying}
            className="btn-primary w-full h-12 text-sm sm:text-base justify-center"
          >
            {paying
              ? "Opening secure checkout..."
              : `Pay ${formatINR(amount)} via UPI / Card / Netbanking`}
            {!paying && <ChevronRight size={18} />}
          </button>
          <p className="text-center text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1.5">
            <ShieldCheck size={14} className="text-emerald-500" /> Secured by Razorpay.
            Encrypted institutional payment gateway.
          </p>
        </div>
      )}

      {hasPaid && (
        <div className="bg-emerald-600 dark:bg-emerald-700 text-white rounded-xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border border-emerald-500/40">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 bg-white/15 rounded-lg flex items-center justify-center shrink-0">
              <Receipt size={22} />
            </div>
            <div>
              <h3 className="font-semibold text-base tabular-nums">
                Official Receipt: {currentTx.receiptId}
              </h3>
              <p className="text-xs text-emerald-100 mt-0.5 tabular-nums">
                Paid on {safeDate(currentTx.paidAt)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setReceiptFor(currentTx)}
            className="px-4 h-10 bg-white text-emerald-800 hover:bg-emerald-50 rounded-lg font-semibold text-xs flex items-center gap-2 transition-colors shrink-0"
          >
            <Download size={15} /> View &amp; Print Receipt
          </button>
        </div>
      )}

      {/* Payment History Section */}
      <div className="surface-card p-5 md:p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Clock size={18} className="text-indigo-600 dark:text-indigo-400" />
            Payment Archive &amp; Records
          </h3>
        </div>

        {historyLoading ? (
          <div className="space-y-3">
            <SkeletonCard lines={1} hasIcon={false} />
            <SkeletonCard lines={1} hasIcon={false} />
          </div>
        ) : history.filter((h) => h.status === "Paid").length === 0 ? (
          <EmptyState
            compact
            icon={Receipt}
            title="No payments recorded yet"
            description="Completed fee payments will appear here with a downloadable official receipt."
          />
        ) : (
          <div className="space-y-3">
            {history
              .filter((h) => h.status === "Paid")
              .map((h) => (
                <div
                  key={h.id}
                  className="surface-subtle rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white text-sm">
                      {h.termLabel || h.termId}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {safeDate(h.paidAt)} • Receipt: {h.receiptId}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 self-end sm:self-auto">
                    <StatusBadge tone="emerald">Paid</StatusBadge>
                    <span className="font-semibold text-sm text-slate-900 dark:text-white tabular-nums">
                      {formatINR(h.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setReceiptFor(h)}
                      className="w-9 h-9 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-indigo-600 dark:text-indigo-400 hover:border-indigo-300 flex items-center justify-center transition-colors"
                      aria-label="View receipt"
                      title="Download / Print Receipt"
                    >
                      <Download size={16} />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>

      {/* Receipt Modal */}
      <ModalShell
        open={Boolean(receiptFor)}
        onClose={() => setReceiptFor(null)}
        maxWidth="sm"
        title="G.E.S. Fee Receipt"
        description="Official Institutional Payment Record"
        footer={
          <div className="no-print flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setReceiptFor(null)}
              className="btn-secondary h-10 text-xs"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="btn-primary h-10 text-xs"
            >
              Print / Save PDF
            </button>
          </div>
        }
      >
        {receiptFor && (
          <div className="print-section space-y-5">
            <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="w-11 h-11 bg-white rounded-xl p-1.5 flex items-center justify-center border border-slate-200 shrink-0">
                <img
                  src="/image_fb2539.png"
                  className="w-full h-full object-contain"
                  alt="GES Logo"
                />
              </div>
              <div>
                <h4 className="font-semibold text-base text-slate-900 dark:text-white">
                  G.E.S. Education Society
                </h4>
                <p className="card-label">Official Payment Record</p>
              </div>
            </div>

            <dl className="space-y-3 text-xs sm:text-sm">
              <Row label="Receipt No." value={receiptFor.receiptId} mono />
              <Row label="Student Name" value={profile.name} />
              <Row
                label="Class / Roll No."
                value={`${profile.classAssigned} / ${profile.rollNo}`}
                mono
              />
              <Row label="Term" value={receiptFor.termLabel || receiptFor.termId} />
              <Row label="Date Paid" value={safeDate(receiptFor.paidAt)} mono />
              <Row
                label="Transaction ID"
                value={receiptFor.razorpayPaymentId || "—"}
                mono
              />
              <div className="border-t border-dashed border-slate-200 dark:border-slate-700 pt-3 flex justify-between items-baseline">
                <dt className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
                  Amount Paid
                </dt>
                <dd className="font-semibold text-xl text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {formatINR(receiptFor.amount)}
                </dd>
              </div>
            </dl>
          </div>
        )}
      </ModalShell>
    </div>
  );
}

function Row({ label, value, mono = false }) {
  return (
    <div className="flex justify-between items-baseline gap-2">
      <dt className="font-medium text-slate-500 dark:text-slate-400 shrink-0">{label}</dt>
      <dd
        className={`font-semibold text-slate-900 dark:text-slate-100 text-right truncate ${
          mono ? "tabular-nums" : ""
        }`}
      >
        {value}
      </dd>
    </div>
  );
}
