import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  Eye,
  ExternalLink,
  Mail,
  Phone,
  RefreshCw,
  Search,
  X,
  XCircle,
} from "lucide-react";
import {
  adminGetAllWalletUtrDetails,
  adminUpdateWalletUtrStatus,
  type AdminWalletUtrDetail,
} from "../services/adminService";
import { resolveS3ImageUrl } from "../../PhysicalGold/physicalGoldData";

type StatusFilter = "PENDING" | "APPROVED" | "REJECTED" | "CREDIT" | "DEBIT" | "ALL";
type ActionStatus = "APPROVED" | "REJECTED";

const QUICK_COMMENTS: Record<ActionStatus, string[]> = {
  APPROVED: [
    "UTR verified in bank statement",
    "Amount matched & wallet credited",
  ],
  REJECTED: [
    "UTR not found in bank statement",
    "Amount mismatch",
    "Duplicate UTR submission",
    "Unclear or invalid payment slip",
  ],
};

const getInitials = (name?: string | null, userId?: unknown): string => {
  const clean = String(name ?? "").trim();
  if (!clean) return userId != null ? `#${String(userId).slice(-2)}` : "U";
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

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
  const [copiedUtrKey, setCopiedUtrKey] = useState<string | null>(null);
  const [alert, setAlert] = useState<{ message: string; type: "success" | "error" } | null>(null);

  const handleCopyUtr = (utr: string, key: string) => {
    if (!utr) return;
    void navigator.clipboard?.writeText(utr);
    setCopiedUtrKey(key);
    window.setTimeout(() => {
      setCopiedUtrKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  useEffect(() => {
    if (!alert || alert.type !== "success") return;
    const timer = window.setTimeout(() => setAlert(null), 3500);
    return () => window.clearTimeout(timer);
  }, [alert]);

  useEffect(() => {
    if (!previewSlipUrl) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreviewSlipUrl(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewSlipUrl]);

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
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-800 sm:text-2xl">
            Wallet UTR Verification
          </h1>
          <p className="mt-0.5 text-[12px] font-medium text-slate-500">
            Review bank-transfer submissions and update their wallet status.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load(true)}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-amber-300 hover:bg-amber-50/40 hover:text-amber-700 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      {/* Inline Toast Alert */}
      {alert && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-semibold shadow-sm transition-all ${
            alert.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <div className="flex items-center gap-2">
            {alert.type === "success" ? (
              <CheckCircle2 size={16} className="shrink-0 text-emerald-600" />
            ) : (
              <XCircle size={16} className="shrink-0 text-rose-600" />
            )}
            <span>{alert.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setAlert(null)}
            className="rounded-md p-1 opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Clickable KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { filterKey: "ALL" as StatusFilter, label: "All submissions", value: counts.all, icon: Search, color: "text-blue-600 bg-blue-50 border-blue-100" },
          { filterKey: "PENDING" as StatusFilter, label: "Pending", value: counts.pending, icon: Clock3, color: "text-amber-600 bg-amber-50 border-amber-100" },
          { filterKey: "APPROVED" as StatusFilter, label: "Approved", value: counts.approved, icon: CheckCircle2, color: "text-emerald-600 bg-emerald-50 border-emerald-100" },
          { filterKey: "REJECTED" as StatusFilter, label: "Rejected", value: counts.rejected, icon: XCircle, color: "text-rose-600 bg-rose-50 border-rose-100" },
        ].map(({ filterKey, label, value, icon: Icon, color }) => (
          <button
            key={label}
            type="button"
            onClick={() => setFilter(filterKey)}
            className="flex min-w-0 items-center gap-2.5 rounded-xl border border-slate-200/80 bg-white p-3 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md sm:gap-3.5 sm:p-4 cursor-pointer"
          >
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${color}`}>
              <Icon size={17} />
            </span>
            <div className="min-w-0">
              <p className="text-lg font-bold tabular-nums text-slate-800">{value}</p>
              <p className="truncate text-[10px] font-semibold text-slate-500 sm:text-[11px]">{label}</p>
            </div>
          </button>
        ))}
      </div>

      {/* Search & Filter Tabs */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-sm sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search user, UTR, phone, email, or amount..."
              className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-9 text-xs outline-none transition focus:border-amber-500 focus:ring-1 focus:ring-amber-500 sm:text-sm"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>
          <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1">
            {filterOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setFilter(option.value)}
                className={`whitespace-nowrap rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition sm:px-3 sm:text-xs cursor-pointer ${
                  filter === option.value
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:bg-slate-200/60"
                }`}
              >
                {option.label} ({option.count})
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => void load()} className="font-bold underline cursor-pointer">
            Retry
          </button>
        </div>
      )}

      {/* Submissions List */}
      <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-[#FBF7EC] px-4 py-3 sm:px-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#8B6914]">Bank transfer submissions</p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Showing <b>{visibleRecords.length}</b> of <b>{records.length}</b> submissions
            </p>
          </div>
          {(filter !== "ALL" || search.trim()) && (
            <button
              type="button"
              onClick={() => {
                setFilter("ALL");
                setSearch("");
              }}
              className="text-[11px] font-semibold text-[#8B6914] hover:underline cursor-pointer"
            >
              Reset filters
            </button>
          )}
        </div>
        {loading ? (
          <div className="py-16 text-center text-sm text-slate-500">
            <RefreshCw size={24} className="mx-auto mb-2 animate-spin text-amber-500" />
            Loading UTR details...
          </div>
        ) : visibleRecords.length === 0 ? (
          <div className="px-4 py-16 text-center">
            <WalletEmpty />
            <p className="font-semibold text-slate-700">No matching UTR submissions</p>
            <p className="mt-1 text-xs text-slate-400">Try selecting another status tab or clearing your search.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {visibleRecords.map((record, index) => {
              const status = getStatus(record);
              const txType = getTxType(record);
              const isPending = status === "PENDING";
              const isDebit = txType === "debit";
              const isCredit = txType === "credit";
              const utrText = getUtr(record);
              const rowKey = String(record.id ?? `${utrText}-${record.userId ?? index}`);
              const isCopied = copiedUtrKey === rowKey;
              const documentUrl = resolveS3ImageUrl(
                String(
                  record.transactionSlipUrl ??
                    record.documentUrl ??
                    record.documentPath ??
                    record.filePath ??
                    record.userDocumentPath ??
                    ""
                ).trim()
              );
              const isSelected = selected === record;

              return (
                <article
                  key={rowKey}
                  className={`p-4 transition sm:p-5 ${
                    isPending ? "hover:bg-amber-50/20" : "hover:bg-slate-50/70"
                  }`}
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      {/* Card Header: Avatar + Name + Badges + Amount */}
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                              isDebit
                                ? "bg-rose-100 text-rose-700"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {getInitials(record.userName, record.userId)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h2 className="text-sm font-bold text-slate-900 truncate">
                                {record.userName || `User #${record.userId ?? "—"}`}
                              </h2>
                              {record.userId != null && (
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                                  ID #{record.userId}
                                </span>
                              )}
                              {isCredit && (
                                <span className="inline-flex items-center gap-0.5 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                                  <ArrowDownLeft size={11} /> Credit
                                </span>
                              )}
                              {isDebit && (
                                <span className="inline-flex items-center gap-0.5 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-rose-700">
                                  <ArrowUpRight size={11} /> Debit
                                </span>
                              )}
                              <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${statusClasses(status)}`}>
                                {status}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="text-left sm:text-right">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            Amount
                          </p>
                          <p
                            className={`text-base font-extrabold tabular-nums ${
                              isDebit
                                ? "text-rose-600"
                                : isCredit
                                  ? "text-emerald-700"
                                  : "text-slate-800"
                            }`}
                          >
                            {isDebit
                              ? `- ${formatAmount(record.transactionAmount ?? record.amount)}`
                              : isCredit
                                ? `+ ${formatAmount(record.transactionAmount ?? record.amount)}`
                                : formatAmount(record.transactionAmount ?? record.amount)}
                          </p>
                        </div>
                      </div>

                      {/* Details Grid */}
                      <div className="mt-3.5 grid gap-3 rounded-lg bg-slate-50/80 p-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
                        <div>
                          <p className="text-[11px] font-medium text-slate-400">
                            {isDebit ? "Reference" : "UTR Number"}
                          </p>
                          <div className="mt-0.5 flex items-center gap-1.5">
                            <span className="break-all font-mono font-semibold text-slate-800">
                              {utrText || (isDebit ? "Order Payment" : "—")}
                            </span>
                            {utrText && (
                              <button
                                type="button"
                                onClick={() => handleCopyUtr(utrText, rowKey)}
                                title="Copy UTR number"
                                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold transition cursor-pointer ${
                                  isCopied
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-white text-slate-500 border border-slate-200 hover:text-slate-800"
                                }`}
                              >
                                {isCopied ? <Check size={11} /> : <Copy size={11} />}
                                {isCopied ? "Copied" : "Copy"}
                              </button>
                            )}
                          </div>
                        </div>

                        <div>
                          <p className="text-[11px] font-medium text-slate-400">Transaction Date</p>
                          <p className="mt-0.5 font-semibold text-slate-800">
                            {formatDate(record.transactionDate ?? record.createdAt)}
                          </p>
                        </div>

                        <div>
                          <p className="text-[11px] font-medium text-slate-400">Contact</p>
                          <div className="mt-0.5 space-y-0.5">
                            {record.mobileNumber && (
                              <p className="flex items-center gap-1.5 font-semibold text-slate-800">
                                <Phone size={11} className="text-slate-400 shrink-0" />
                                {record.mobileNumber}
                              </p>
                            )}
                            {record.userEmail && (
                              <p className="flex items-center gap-1.5 break-all text-slate-600">
                                <Mail size={11} className="text-slate-400 shrink-0" />
                                {record.userEmail}
                              </p>
                            )}
                            {!record.mobileNumber && !record.userEmail && (
                              <span className="font-semibold text-slate-500">—</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Footer Meta & Slip Preview */}
                      {(record.comments || record.approvedBy || documentUrl) && (
                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                          {record.comments && (
                            <span>
                              <b className="text-slate-600">Comment:</b> {String(record.comments)}
                            </span>
                          )}
                          {record.approvedBy && (
                            <span>
                              <b className="text-slate-600">Updated by:</b> {String(record.approvedBy)}
                            </span>
                          )}
                          {documentUrl && (
                            <button
                              type="button"
                              onClick={() => setPreviewSlipUrl(documentUrl)}
                              className="group inline-flex items-center gap-2 rounded-lg border border-amber-200/80 bg-amber-50/60 px-2.5 py-1 font-semibold text-amber-800 transition hover:bg-amber-100/80 cursor-pointer"
                            >
                              <img
                                src={documentUrl}
                                alt="Transaction slip"
                                className="h-8 w-8 rounded border border-amber-200 object-cover"
                              />
                              <Eye size={13} className="text-amber-700" />
                              <span>View payment slip</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {isPending && (
                      <div className="flex shrink-0 flex-wrap gap-2 border-t border-slate-100 pt-3 lg:border-0 lg:pt-0">
                        <button
                          type="button"
                          onClick={() => startAction(record, "APPROVED")}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 cursor-pointer"
                        >
                          <CheckCircle2 size={14} /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => startAction(record, "REJECTED")}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 cursor-pointer"
                        >
                          <XCircle size={14} /> Reject
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Inline Action Panel */}
                  {isSelected && actionStatus && (
                    <div
                      className={`mt-4 rounded-xl border p-3.5 sm:p-4 ${
                        actionStatus === "APPROVED"
                          ? "border-emerald-200 bg-emerald-50/40"
                          : "border-rose-200 bg-rose-50/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-slate-800">
                          {actionStatus === "APPROVED" ? "Approve" : "Reject"} this UTR submission
                          {utrText ? ` (${utrText})` : ""}
                        </p>
                        <button
                          type="button"
                          onClick={closeAction}
                          className="rounded p-1 text-slate-400 hover:bg-white hover:text-slate-600 cursor-pointer"
                          aria-label="Close action panel"
                        >
                          <X size={14} />
                        </button>
                      </div>

                      <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                        <label className="text-[11px] font-semibold text-slate-600">
                          Approved by
                          <select
                            value={approverType}
                            onChange={(event) => {
                              setApproverType(event.target.value as "" | "Admin" | "Other");
                              setActionError("");
                            }}
                            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500"
                          >
                            <option value="">Select approver</option>
                            <option value="Admin">Admin</option>
                            <option value="Other">Other</option>
                          </select>
                        </label>
                        {approverType === "Other" && (
                          <label className="text-[11px] font-semibold text-slate-600">
                            Enter approver name
                            <input
                              value={otherApprover}
                              onChange={(event) => {
                                setOtherApprover(event.target.value);
                                setActionError("");
                              }}
                              placeholder="Enter name"
                              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500"
                            />
                          </label>
                        )}
                      </div>

                      {/* Quick Comment Chips */}
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Quick reasons:
                        </span>
                        {QUICK_COMMENTS[actionStatus].map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            onClick={() => setComments(chip)}
                            className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 cursor-pointer"
                          >
                            {chip}
                          </button>
                        ))}
                      </div>

                      <textarea
                        value={comments}
                        onChange={(event) => setComments(event.target.value)}
                        rows={2}
                        placeholder="Add an admin comment (optional)"
                        className="mt-2 w-full resize-y rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500"
                      />
                      {actionError && (
                        <p className="mt-2 text-xs font-medium text-rose-700" role="alert">
                          {actionError}
                        </p>
                      )}
                      <div className="mt-3 flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          onClick={closeAction}
                          disabled={saving}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 disabled:opacity-50 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => void submitAction()}
                          disabled={saving}
                          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer ${
                            actionStatus === "APPROVED"
                              ? "bg-emerald-600 hover:bg-emerald-700"
                              : "bg-rose-600 hover:bg-rose-700"
                          }`}
                        >
                          {saving && <RefreshCw size={13} className="animate-spin" />}
                          {saving
                            ? "Saving..."
                            : `Confirm ${actionStatus === "APPROVED" ? "Approval" : "Rejection"}`}
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Payment Slip Preview Modal */}
      {previewSlipUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-6 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Payment slip preview"
          onClick={() => setPreviewSlipUrl(null)}
        >
          <div
            className="relative flex max-h-[95vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 sm:px-5">
              <h2 className="text-sm font-bold text-slate-800 sm:text-base">Payment slip</h2>
              <div className="flex items-center gap-2">
                <a
                  href={previewSlipUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                >
                  <ExternalLink size={13} /> Open original
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewSlipUrl(null)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                  aria-label="Close payment slip preview"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <div className="flex min-h-0 items-center justify-center overflow-auto bg-slate-100 p-3 sm:p-5">
              <img
                src={previewSlipUrl}
                alt="Full payment slip"
                className="max-h-[calc(95vh-80px)] max-w-full rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const WalletEmpty = () => <Clock3 className="mx-auto mb-3 text-slate-300" size={36} />;

export default WalletUtrVerification;
