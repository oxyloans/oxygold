import React, { useCallback, useEffect, useState } from "react";
import { HandCoins, RefreshCw, Save } from "lucide-react";
import Button from "../components/ui/Button";
import Input from "../components/ui/Input";
import Toast from "../../PhysicalGold/components/Toast";
import {
  fetchHandlingFee,
  HandlingFeeConfiguration,
  updateHandlingFee,
} from "../services/adminService";

const HandlingFee: React.FC = () => {
  const [configuration, setConfiguration] =
    useState<HandlingFeeConfiguration | null>(null);
  const [fee, setFee] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error" | "warning" | "info";
  } | null>(null);

  const loadHandlingFee = useCallback(async () => {
    setLoading(true);
    try {
      const current = await fetchHandlingFee();
      setConfiguration(current);
      setFee(
        current.handlingFee !== null ? String(current.handlingFee) : "",
      );
    } catch (error: any) {
      setToast({
        message: error?.message || "Unable to load handling fee.",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHandlingFee();
  }, [loadHandlingFee]);

  const saveHandlingFee = async (event: React.FormEvent) => {
    event.preventDefault();
    const amount = Number(fee);
    if (!fee.trim() || !Number.isFinite(amount) || amount < 0) {
      setToast({
        message: "Enter a valid handling fee of 0 or more.",
        type: "warning",
      });
      return;
    }

    setSaving(true);
    try {
      const updated = await updateHandlingFee(amount);
      setConfiguration(updated);
      setFee(
        updated.handlingFee !== null ? String(updated.handlingFee) : String(amount),
      );
      setToast({
        message: "Handling fee updated successfully.",
        type: "success",
      });
    } catch (error: any) {
      setToast({
        message: error?.message || "Unable to update handling fee.",
        type: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const savedFee =
    configuration?.handlingFee !== null && configuration?.handlingFee !== undefined
      ? new Intl.NumberFormat("en-IN", {
          style: "currency",
          currency: "INR",
          maximumFractionDigits: 2,
        }).format(configuration.handlingFee)
      : "Not set";

  return (
    <div className="mx-auto max-w-4xl space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-800 sm:text-xl">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E8D8A8]/70 bg-[#FBF7EC] text-[#8B6914]">
              <HandCoins size={20} />
            </span>
            Handling Fee
          </h1>
          <p className="mt-1.5 text-xs text-slate-500 sm:text-[13px]">
            Manage the handling charge applied to metal orders. This is separate
            from category and weight-based making fees.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={loadHandlingFee}
          disabled={loading || saving}
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
          Refresh
        </Button>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200/80 bg-white py-16 text-center text-xs text-slate-400 shadow-2xs">
          <RefreshCw
            size={20}
            className="mx-auto mb-3 animate-spin text-[#8B6914]"
          />
          Loading handling fee...
        </div>
      ) : (
        <>
          <section className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Current handling fee
                </p>
                <p className="mt-1 text-2xl font-bold tracking-tight text-slate-800 sm:text-3xl">
                  {savedFee}
                </p>
                {configuration?.updatedAt && (
                  <p className="mt-1.5 text-[11px] text-slate-400">
                    Last updated:{" "}
                    {new Date(configuration.updatedAt).toLocaleString("en-IN")}
                  </p>
                )}
              </div>
              <span
                className={`inline-flex w-fit items-center rounded-full px-3 py-1.5 text-[11px] font-bold ${
                  configuration?.configured
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-amber-50 text-amber-700"
                }`}
              >
                {configuration?.configured ? "Configured" : "Not configured"}
              </span>
            </div>
          </section>

          <form
            onSubmit={saveHandlingFee}
            className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:p-6"
          >
            <div className="mb-5 border-b border-slate-100 pb-4">
              <h2 className="text-sm font-bold text-slate-800">
                Update handling fee
              </h2>
              <p className="mt-1 text-[11px] leading-5 text-slate-500">
                Enter a fee amount in rupees. Use 0 if no handling charge
                should apply.
              </p>
            </div>

            <Input
              label="Handling Fee (₹)"
              type="number"
              min="0"
              step="0.01"
              value={fee}
              onChange={(event) => setFee(event.target.value)}
              disabled={saving}
            />

            <div className="mt-5 flex justify-end border-t border-slate-100 pt-4">
              <Button
                type="submit"
                disabled={saving}
                className="w-full sm:w-auto"
              >
                {saving ? (
                  <RefreshCw size={14} className="animate-spin" />
                ) : (
                  <Save size={14} />
                )}
                {saving ? "Saving..." : "Save Handling Fee"}
              </Button>
            </div>
          </form>
        </>
      )}

      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}
    </div>
  );
};

export default HandlingFee;
