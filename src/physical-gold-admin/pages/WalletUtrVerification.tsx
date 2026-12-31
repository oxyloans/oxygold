import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock3, RefreshCw, Search, X, XCircle } from "lucide-react";
import {
  adminGetAllWalletUtrDetails,
  adminUpdateWalletUtrStatus,
  type AdminWalletUtrDetail,
} from "../services/adminService";
import { resolveS3ImageUrl } from "../../PhysicalGold/physicalGoldData";

type StatusFilter = "PENDING" | "APPROVED" | "REJECTED" | "CREDIT" | "DEBIT" | "ALL";
type ActionStatus = "APPROVED" | "REJECTED";

const getStatus = (record: AdminWalletUtrDetail): string => {
  const status = String(record.walletStatus ?? record.status ?? "PENDING").trim().toUpperCase();
  return status === "UPLOADED" ? "PENDING" : status;
};

const getUtr = (record: AdminWalletUtrDetail): string =>
  String(record.utrNumber ?? record.utr ?? "").trim();

const getTxType = (record: AdminWalletUtrDetail): "credit" | "debit" | "" => {
  const t = String(record.transactionType ?? "").trim().toLowerCase();
  return t === "credit" ? "credit" : t === "debit" ? "debit" : "";
};

const formatAmount = (value: unknown): string => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);
};

const formatDate = (value: unknown): string => {
  if (!value) return "—";
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const statusClasses = (status: string) => {
  if (status === "APPROVED") return "border-emerald-200 bg-emerald-50 text-emerald-700";
  if (status === "REJECTED") return "border-rose-200 bg-rose-50 text-rose-700";
  return "border-amber-200 bg-amber-50 text-amber-700";
};

const WalletUtrVerification: React.FC = () => {
  const [records, setRecords] = useState<AdminWalletUtrDetail[]>([]);
  const [filter, setFilter] = useState<StatusFilter>("PENDING");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<AdminWalletUtrDetail | null>(null);
  const [actionStatus, setActionStatus] = useState<ActionStatus | null>(null);
  const [comments, setComments] = useState("");
  const [approverType, setApproverType] = useState<"" | "Admin" | "Other">("");
  const [otherApprover, setOtherApprover] = useState("");
  const [actionError, setActionError] = useState("");
  const [saving, setSaving] = useState(false);
  const [previewSlipUrl, setPreviewSlipUrl] = useState<string | null>(null);
  const [alert, setAlert] = useState<{ message: string; type: "success" | "error" } | null>(null);

  const load = useCallback(async (showAlert = false) => {
    setLoading(true);
    setError("");
    try {
      setRecords(await adminGetAllWalletUtrDetails());
      if (showAlert) setAlert({ message: "Wallet UTR list refreshed.", type: "success" });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to load wallet UTR details.";
      setError(message);
      if (showAlert) setAlert({ message, type: "error" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(
    () => ({
      all: records.length,
      pending: records.filter((record) => getStatus(record) === "PENDING").length,
      approved: records.filter((record) => getStatus(record) === "APPROVED").length,
      rejected: records.filter((record) => getStatus(record) === "REJECTED").length,
      credit: records.filter((record) => getTxType(record) === "credit").length,
      debit: records.filter((record) => getTxType(record) === "debit").length,
    }),
    [records],
  );

  const visibleRecords = useMemo(() => {
    const term = search.trim().toLowerCase();
    return records
      .filter((record) => {
        const status = getStatus(record);
        const txType = getTxType(record);
        const matchesStatus =
          filter === "ALL" ||
          (filter === "CREDIT"
            ? txType === "credit"
            : filter === "DEBIT"
              ? txType === "debit"
              : status === filter);
        const searchable = [
          record.userName,
          record.userEmail,
          record.mobileNumber,
          record.userId,
          getUtr(record),
          record.transactionAmount,
          record.comments,
          txType,
        ].map((value) => String(value ?? "").toLowerCase());
        return matchesStatus && (!term || searchable.some((value) => value.includes(term)));
      })
      .sort((a, b) => {
        const aPending = getStatus(a) === "PENDING" ? 0 : 1;
        const bPending = getStatus(b) === "PENDING" ? 0 : 1;
        return aPending - bPending;
      });
  }, [records, filter, search]);

  const startAction = (record: AdminWalletUtrDetail, status: ActionStatus) => {
    setSelected(record);
    setActionStatus(status);
    setComments("");
    setApproverType("");
    setOtherApprover("");
    setActionError("");
  };

  const closeAction = () => {
    setSelected(null);
    setActionStatus(null);
    setComments("");
    setApproverType("");
    setOtherApprover("");
    setActionError("");
  };

  const submitAction = async () => {
    if (!selected || !actionStatus) return;
    const utrNumber = getUtr(selected);
    if (!utrNumber) {
      setActionError("This submission does not contain a UTR number.");
      return;
    }
    const approvedBy = approverType === "Other" ? otherApprover.trim() : approverType;
    if (!approvedBy) {
      setActionError("Select an approver before continuing.");
      return;
    }

    setSaving(true);
    setActionError("");
    try {
      await adminUpdateWalletUtrStatus({
        walletStatus: actionStatus,
        approvedBy,
        comments: comments.trim(),
        utrNumber,
      });
      closeAction();
      await load();
      setAlert({ message: `UTR ${actionStatus === "APPROVED" ? "approved" : "rejected"} successfully.`, type: "success" });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to update wallet status.";
      setActionError(message);
      setAlert({ message, type: "error" });
    } finally {
      setSaving(false);
    }
  };

  const filterOptions: Array<{ value: StatusFilter; label: string; count: number }> = [
    { value: "PENDING", label: "Pending", count: counts.pending },
    { value: "APPROVED", label: "Approved", count: counts.approved },
    { value: "REJECTED", label: "Rejected", count: counts.rejected },
    { value: "CREDIT", label: "Credits", count: counts.credit },
    { value: "DEBIT", label: "Debits", count: counts.debit },
    { value: "ALL", label: "All", count: counts.all },
  ];

  return (
    <div className="space-y-5 p-2 sm:p-4 lg:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-800 sm:text-2xl">Wallet UTR Verification</h1>
          <p className="mt-0.5 text-[12px] font-medium text-slate-500">Review bank-transfer submissions and update their wallet status.</p>
        </div>
        <button
          type="button"
          onClick={() => void load(true)}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-amber-300 hover:text-amber-700 disabled:opacity-50"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "All submissions", value: counts.all, icon: Search, color: "text-blue-600 bg-blue-50 border-blue-100" },
          { label: "Pending", value: counts.pending, icon: Clock3, color: "text-amber-600 bg-amber-50 border-amber-100" },
          { label: "Approved", value: counts.approved, icon: CheckCircle2, color: "text-emerald-600 bg-emerald-50 border-emerald-100" },
          { label: "Rejected", value: counts.rejected, icon: XCircle, color: "text-rose-600 bg-rose-50 border-rose-100" },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="flex min-w-0 items-center gap-2.5 rounded-xl border border-slate-200/80 bg-white p-3 shadow-sm sm:gap-3.5 sm:p-4">
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${color}`}><Icon size={17} /></span>
            <div className="min-w-0">
              <p className="text-lg font-bold tabular-nums text-slate-800">{value}</p>
              <p className="truncate text-[10px] font-semibold text-slate-500 sm:text-[11px]">{label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-sm sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <label className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search user, UTR, phone, or amount..."
              className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-xs outline-none transition focus:border-amber-500 focus:ring-1 focus:ring-amber-500 sm:text-sm"
            />
          </label>
          <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1">
            {filterOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setFilter(option.value)}
                className={`whitespace-nowrap rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition sm:px-3 sm:text-xs ${filter === option.value ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:bg-slate-200/60"}`}
              >
                {option.label} ({option.count})
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700" role="alert"><span>{error}</span><button type="button" onClick={() => void load()} className="font-bold underline">Retry</button></div>}

      <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm">
        <div className="border-b border-slate-100 bg-[#FBF7EC] px-4 py-3 sm:px-5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#8B6914]">Bank transfer submissions</p>
          <p className="mt-0.5 text-[11px] text-slate-500">Showing {visibleRecords.length} of {records.length} submissions</p>
        </div>
        {loading ? (
          <div className="py-16 text-center text-sm text-slate-500"><RefreshCw size={24} className="mx-auto mb-2 animate-spin text-amber-500" />Loading UTR details...</div>
        ) : visibleRecords.length === 0 ? (
          <div className="px-4 py-16 text-center"><WalletEmpty /><p className="font-semibold text-slate-700">No matching UTR submissions</p><p className="mt-1 text-xs text-slate-400">Try another status or search term.</p></div>
        ) : (
          <div className="divide-y divide-slate-100">
            {visibleRecords.map((record, index) => {
              const status = getStatus(record);
              const txType = getTxType(record);
              const isPending = status === "PENDING";
              const isDebit = txType === "debit";
              const isCredit = txType === "credit";
              const utrText = getUtr(record);
              const documentUrl = resolveS3ImageUrl(String(record.transactionSlipUrl ?? record.documentUrl ?? record.documentPath ?? record.filePath ?? record.userDocumentPath ?? "").trim());
              const isSelected = selected === record;
              return (
                <article key={record.id ?? `${utrText}-${record.userId ?? index}`} className="p-4 transition hover:bg-slate-50/70 sm:p-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-sm font-bold text-slate-900">{record.userName || `User #${record.userId ?? "—"}`}</h2>
                        {record.userId != null && <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">User #{record.userId}</span>}
                        {isCredit && (
                          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                            Credit
                          </span>
                        )}
                        {isDebit && (
                          <span className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-rose-700">
                            Debit
                          </span>
                        )}
                        <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${statusClasses(status)}`}>{status}</span>
                      </div>
                      <div className="mt-3 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                        <div><p className="text-slate-400">{isDebit ? "Reference" : "UTR number"}</p><p className="mt-0.5 break-all font-semibold text-slate-800">{utrText || (isDebit ? "Order Payment" : "—")}</p></div>
                        <div><p className="text-slate-400">Amount</p><p className={`mt-0.5 font-bold ${isDebit ? "text-rose-600" : isCredit ? "text-emerald-700" : "text-slate-800"}`}>{isDebit ? `- ${formatAmount(record.transactionAmount ?? record.amount)}` : isCredit ? `+ ${formatAmount(record.transactionAmount ?? record.amount)}` : formatAmount(record.transactionAmount ?? record.amount)}</p></div>
                        <div><p className="text-slate-400">Transaction date</p><p className="mt-0.5 font-semibold text-slate-800">{formatDate(record.transactionDate ?? record.createdAt)}</p></div>
                        <div><p className="text-slate-400">Contact</p><p className="mt-0.5 break-words font-semibold text-slate-800">{record.mobileNumber || record.userEmail || "—"}</p></div>
                      </div>
                      {(record.comments || record.approvedBy || documentUrl) && (
                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                          {record.comments && <span>Comment: {String(record.comments)}</span>}
                          {record.approvedBy && <span>Updated by: {String(record.approvedBy)}</span>}
                          {documentUrl && <button type="button" onClick={() => setPreviewSlipUrl(documentUrl)} className="inline-flex items-center gap-2 font-semibold text-amber-700 hover:underline"><img src={documentUrl} alt="Transaction slip" className="h-12 w-12 rounded-md border border-slate-200 object-cover" />View payment slip</button>}
                        </div>
                      )}
                    </div>
                    {isPending && (
                      <div className="flex shrink-0 flex-wrap gap-2 border-t border-slate-100 pt-3 lg:border-0 lg:pt-0">
                        <button type="button" onClick={() => startAction(record, "APPROVED")} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700"><CheckCircle2 size={14} />Approve</button>
                        <button type="button" onClick={() => startAction(record, "REJECTED")} className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"><XCircle size={14} />Reject</button>
                      </div>
                    )}
                  </div>
                  {isSelected && actionStatus && (
                    <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:p-4">
                      <p className="text-xs font-semibold text-slate-800">{actionStatus === "APPROVED" ? "Approve" : "Reject"} this UTR submission</p>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        <label className="text-[11px] font-semibold text-slate-600">
                          Approved by
                          <select value={approverType} onChange={(event) => { setApproverType(event.target.value as "" | "Admin" | "Other"); setActionError(""); }} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500">
                            <option value="">Select approver</option>
                            <option value="Admin">Admin</option>
                            <option value="Other">Other</option>
                          </select>
                        </label>
                        {approverType === "Other" && (
                          <label className="text-[11px] font-semibold text-slate-600">
                            Enter approver name
                            <input value={otherApprover} onChange={(event) => { setOtherApprover(event.target.value); setActionError(""); }} placeholder="Enter name" className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500" />
                          </label>
                        )}
                      </div>
                      <textarea value={comments} onChange={(event) => setComments(event.target.value)} rows={2} placeholder="Add an admin comment (optional)" className="mt-2 w-full resize-y rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500" />
                      {actionError && <p className="mt-2 text-xs text-rose-700" role="alert">{actionError}</p>}
                      <div className="mt-3 flex flex-wrap justify-end gap-2">
                        <button type="button" onClick={closeAction} disabled={saving} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 disabled:opacity-50">Cancel</button>
                        <button type="button" onClick={() => void submitAction()} disabled={saving} className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-white disabled:opacity-50 ${actionStatus === "APPROVED" ? "bg-emerald-600 hover:bg-emerald-700" : "bg-rose-600 hover:bg-rose-700"}`}>{saving && <RefreshCw size={13} className="animate-spin" />}{saving ? "Saving..." : `Confirm ${actionStatus === "APPROVED" ? "Approval" : "Rejection"}`}</button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
      {alert && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={() => setAlert(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="wallet-admin-alert-title"
            aria-describedby="wallet-admin-alert-message"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${alert.type === "success" ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600"}`}>
                {alert.type === "success" ? <CheckCircle2 size={19} /> : <XCircle size={19} />}
              </div>
              <div className="min-w-0">
                <h2 id="wallet-admin-alert-title" className="text-base font-bold text-slate-800">
                  {alert.type === "success" ? "Action completed" : "Action failed"}
                </h2>
                <p id="wallet-admin-alert-message" className="mt-1.5 text-xs leading-5 text-slate-500">{alert.message}</p>
              </div>
            </div>
            <button
              type="button"
              autoFocus
              onClick={() => setAlert(null)}
              className="mt-5 w-full rounded-lg bg-[#8B6914] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#76570F]"
            >
              OK
            </button>
          </div>
        </div>
      )}
      {previewSlipUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label="Payment slip preview" onClick={() => setPreviewSlipUrl(null)}>
          <div className="relative flex max-h-[95vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 sm:px-5">
              <h2 className="text-sm font-bold text-slate-800 sm:text-base">Payment slip</h2>
              <button type="button" onClick={() => setPreviewSlipUrl(null)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800" aria-label="Close payment slip preview"><X size={18} /></button>
            </div>
            <div className="flex min-h-0 items-center justify-center overflow-auto bg-slate-100 p-3 sm:p-5">
              <img src={previewSlipUrl} alt="Full payment slip" className="max-h-[calc(95vh-80px)] max-w-full rounded-lg object-contain" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const WalletEmpty = () => <Clock3 className="mx-auto mb-3 text-slate-300" size={36} />;

export default WalletUtrVerification;
