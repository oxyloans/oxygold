import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Coins,
  Plus,
  RefreshCw,
  Save,
} from "lucide-react";
import Button from "../components/ui/Button";
import Input from "../components/ui/Input";
import Modal from "../components/ui/Modal";
import Select from "../components/ui/Select";
import LoadingSpinner from "../components/ui/LoadingSpinner";
import Toast from "../../PhysicalGold/components/Toast";
import {
  fetchMetalFees,
  MakingFeeType,
  MetalFeeCategoryGroup,
  MetalFeeWeightItem,
  updateMetalFee,
} from "../services/adminService";

type DraftFee = {
  makingFee: string;
};

type StatusFilter = "ALL" | "CONFIGURED" | "PENDING";

const rowKey = (categoryId: number, weight: number) => `${categoryId}:${weight}`;

const isGoldCategory = (categoryName?: string | null): boolean =>
  (categoryName ?? "").trim().toLowerCase() === "gold";

const formatUpdatedAt = (dateStr?: string | null): string => {
  if (!dateStr) return "Not updated";
  try {
    let parseable = dateStr;
    if (
      dateStr.includes("T") &&
      !dateStr.endsWith("Z") &&
      !dateStr.includes("+") &&
      !dateStr.slice(10).includes("-")
    ) {
      parseable = dateStr + "Z";
    }
    const d = new Date(parseable);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return dateStr;
  }
};

const toNumber = (raw: string): number => {
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
};

const MetalFees: React.FC = () => {
  const [groups, setGroups] = useState<MetalFeeCategoryGroup[]>([]);
  const [drafts, setDrafts] = useState<Record<string, DraftFee>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<number | "ALL">("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [customForm, setCustomForm] = useState<{
    categoryId: string;
    weight: string;
    makingFee: string;
  }>({
    categoryId: "",
    weight: "",
    makingFee: "0",
  });
  const [isCustomSaving, setIsCustomSaving] = useState(false);

  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error" | "warning" | "info";
  } | null>(null);

  const syncDraftsFromGroups = useCallback((list: MetalFeeCategoryGroup[]) => {
    const next: Record<string, DraftFee> = {};
    list.forEach((group) => {
      group.weights.forEach((item) => {
        next[rowKey(group.categoryId, item.weight)] = {
          makingFee:
            item.makingFee !== null && item.makingFee !== undefined
              ? String(item.makingFee)
              : "",
        };
      });
    });
    setDrafts(next);
  }, []);

  const loadFees = useCallback(
    async (silent = false) => {
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      try {
        const list = await fetchMetalFees();
        setGroups(list);
        syncDraftsFromGroups(list);
      } catch (error: any) {
        setToast({
          message: error?.message || "Unable to load metal fees.",
          type: "error",
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [syncDraftsFromGroups],
  );

  useEffect(() => {
    loadFees(false);
  }, [loadFees]);

  const filteredGroups = useMemo(() => {
    return groups
      .filter(
        (group) =>
          selectedCategory === "ALL" || group.categoryId === selectedCategory,
      )
      .map((group) => ({
        ...group,
        weights: group.weights.filter((item) => {
          if (statusFilter === "CONFIGURED") return item.configured;
          if (statusFilter === "PENDING") return !item.configured;
          return true;
        }),
      }))
      .filter((group) => group.weights.length > 0);
  }, [groups, selectedCategory, statusFilter]);

  const handleDraftChange = (
    categoryId: number,
    weight: number,
    field: keyof DraftFee,
    value: string,
  ) => {
    const key = rowKey(categoryId, weight);
    setDrafts((prev) => {
      const currentDraft = prev[key] ?? { makingFee: "" };
      return {
        ...prev,
        [key]: {
          ...currentDraft,
          [field]: value,
        },
      };
    });
  };

  const isRowDirty = (categoryId: number, item: MetalFeeWeightItem): boolean => {
    const draft = drafts[rowKey(categoryId, item.weight)];
    if (!draft) return false;
    const origMaking =
      item.makingFee !== null && item.makingFee !== undefined
        ? String(item.makingFee)
        : "";
    return draft.makingFee !== origMaking;
  };

  const handleSaveRow = async (
    categoryId: number,
    categoryName: string,
    item: MetalFeeWeightItem,
  ) => {
    const key = rowKey(categoryId, item.weight);
    const draft = drafts[key] ?? { makingFee: "" };
    const makingFee = toNumber(draft.makingFee);
    const makingFeeType: MakingFeeType = isGoldCategory(categoryName)
      ? "PERCENTAGE"
      : (item.makingFeeType ?? "FIXED");

    setSavingKey(key);
    try {
      await updateMetalFee({
        categoryId,
        weight: item.weight,
        makingFee,
        makingFeeType,
      });
      setToast({
        message: `${categoryName} (${item.weight}g) fees updated successfully.`,
        type: "success",
      });
      await loadFees(true);
    } catch (error: any) {
      setToast({
        message: error?.message || "Failed to update metal fee.",
        type: "error",
      });
    } finally {
      setSavingKey(null);
    }
  };

  const openCustomModal = () => {
    const defaultCategoryId =
      selectedCategory !== "ALL"
        ? String(selectedCategory)
        : groups[0]
          ? String(groups[0].categoryId)
          : "";
    setCustomForm({
      categoryId: defaultCategoryId,
      weight: "",
      makingFee: "0",
    });
    setIsCustomModalOpen(true);
  };

  const handleSaveCustomWeight = async (e: React.FormEvent) => {
    e.preventDefault();
    const categoryId = toNumber(customForm.categoryId);
    const weight = toNumber(customForm.weight);
    const makingFee = toNumber(customForm.makingFee);
    if (!Number.isInteger(categoryId) || categoryId <= 0 || weight <= 0) {
      setToast({
        message: "Select a valid category and enter a weight greater than 0.",
        type: "warning",
      });
      return;
    }

    const selectedGroup = groups.find((g) => g.categoryId === categoryId);
    const makingFeeType: MakingFeeType = isGoldCategory(
      selectedGroup?.categoryName,
    )
      ? "PERCENTAGE"
      : "FIXED";

    setIsCustomSaving(true);
    try {
      await updateMetalFee({
        categoryId,
        weight,
        makingFee,
        makingFeeType,
      });
      setToast({
        message: `Metal fee saved for ${weight}g.`,
        type: "success",
      });
      setIsCustomModalOpen(false);
      await loadFees(true);
    } catch (error: any) {
      setToast({
        message: error?.message || "Failed to save custom weight fee.",
        type: "error",
      });
    } finally {
      setIsCustomSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-800 sm:text-xl">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FBF7EC] text-[#8B6914] border border-[#E8D8A8]/70">
              <Coins size={19} />
            </span>
            Metal Fees
          </h1>
          <p className="mt-1 text-xs text-slate-500 sm:text-[13px]">
            Configure making fees by metal category and weight slab.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={() => loadFees(true)}
            disabled={loading || refreshing}
          >
            <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
            Refresh
          </Button>
          <Button variant="primary" onClick={openCustomModal} disabled={loading}>
            <Plus size={15} />
            Configure Weight
          </Button>
        </div>
      </div>

      {/* Category & Status Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategory("ALL")}
            className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${selectedCategory === "ALL"
              ? "bg-[#8B6914] text-white shadow-2xs"
              : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
              }`}
          >
            All Categories
          </button>
          {groups.map((group) => (
            <button
              key={group.categoryId}
              type="button"
              onClick={() => setSelectedCategory(group.categoryId)}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${selectedCategory === group.categoryId
                ? "bg-[#8B6914] text-white shadow-2xs"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                }`}
            >
              {group.categoryName} ({group.weights.length})
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 self-start rounded-lg bg-slate-100 p-0.5 sm:self-auto">
          {(
            [
              { label: "All", value: "ALL" },
              { label: "Configured", value: "CONFIGURED" },
              { label: "Pending", value: "PENDING" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setStatusFilter(tab.value)}
              className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide transition-all ${statusFilter === tab.value
                ? "bg-white text-[#8B6914] shadow-2xs"
                : "text-slate-500 hover:text-slate-700"
                }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200/80 bg-white py-16">
          <LoadingSpinner size="md" />
          <p className="mt-3 text-xs font-medium text-slate-400">
            Loading metal categories and weight fees...
          </p>
        </div>
      ) : filteredGroups.length === 0 ? (
        <div className="rounded-xl border border-slate-200/80 bg-white p-10 text-center">
          <Coins size={28} className="mx-auto text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-slate-600">
            No weight slabs match the selected filter.
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Adjust filters above or configure a new weight slab.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {filteredGroups.map((group) => {
            const configuredInGroup = group.weights.filter(
              (w) => w.configured,
            ).length;

            return (
              <section
                key={group.categoryId}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8D8A8]/70 bg-[#FBF7EC] px-4 py-3 sm:px-5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#8B6914] text-xs font-bold text-white">
                      {group.categoryName.slice(0, 2).toUpperCase()}
                    </span>
                    <div>
                      <h2 className="text-sm font-bold text-slate-800">
                        {group.categoryName}
                      </h2>
                      <p className="text-[11px] font-medium text-slate-500">
                        Category ID: {group.categoryId}
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full border border-[#E8D8A8] bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#8B6914]">
                    {configuredInGroup} / {group.weights.length} Configured
                  </span>
                </div>

                {/* Desktop & Tablet Table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[760px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="px-4 py-2.5">Weight</th>
                        <th className="px-4 py-2.5">
                          {isGoldCategory(group.categoryName)
                            ? "Making Fee (%)"
                            : "Making Fee (₹)"}
                        </th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5">Updated At</th>
                        <th className="px-4 py-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {group.weights.map((item) => {
                        const key = rowKey(group.categoryId, item.weight);
                        const draft = drafts[key] ?? {
                          makingFee: "",
                        };
                        const isSaving = savingKey === key;
                        const dirty = isRowDirty(group.categoryId, item);
                        const isPercentage =
                          isGoldCategory(group.categoryName) ||
                          item.makingFeeType === "PERCENTAGE";

                        return (
                          <tr
                            key={key}
                            className="transition-colors hover:bg-slate-50/60"
                          >
                            <td className="px-4 py-3">
                              <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-800">
                                {item.weight} g
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="relative w-36">
                                {!isPercentage && (
                                  <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                                    ₹
                                  </span>
                                )}
                                <input
                                  type="number"
                                  step="0.01"
                                  placeholder="0"
                                  aria-label={`${group.categoryName} ${item.weight}g making fee`}
                                  value={draft.makingFee}
                                  disabled={isSaving}
                                  onChange={(e) =>
                                    handleDraftChange(
                                      group.categoryId,
                                      item.weight,
                                      "makingFee",
                                      e.target.value,
                                    )
                                  }
                                  className={`w-full rounded-md border border-slate-200 bg-white py-1.5 text-[13px] font-semibold text-slate-800 transition focus:border-[#B38B22] focus:outline-none focus:ring-1 focus:ring-[#D4AF37] ${
                                    isPercentage ? "pl-3 pr-7" : "pl-6 pr-2.5"
                                  }`}
                                />
                                {isPercentage && (
                                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                                    %
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              {item.configured ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                                  <CheckCircle2 size={12} />
                                  Configured
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700">
                                  <Clock size={12} />
                                  Pending
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-500">
                              {formatUpdatedAt(item.updatedAt)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <Button
                                size="sm"
                                variant={
                                  dirty || !item.configured ? "primary" : "outline"
                                }
                                isLoading={isSaving}
                                disabled={isSaving}
                                onClick={() =>
                                  handleSaveRow(
                                    group.categoryId,
                                    group.categoryName,
                                    item,
                                  )
                                }
                              >
                                {!isSaving && <Save size={12} />}
                                {item.configured
                                  ? dirty
                                    ? "Update"
                                    : "Save"
                                  : "Configure"}
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards */}
                <div className="divide-y divide-slate-100 md:hidden">
                  {group.weights.map((item) => {
                    const key = rowKey(group.categoryId, item.weight);
                    const draft = drafts[key] ?? {
                      makingFee: "",
                    };
                    const isSaving = savingKey === key;
                    const dirty = isRowDirty(group.categoryId, item);
                    const isPercentage =
                      isGoldCategory(group.categoryName) ||
                      item.makingFeeType === "PERCENTAGE";

                    return (
                      <div key={key} className="space-y-3 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-800">
                              {item.weight} g
                            </span>
                          </div>
                          {item.configured ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                              <CheckCircle2 size={12} />
                              Configured
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700">
                              <Clock size={12} />
                              Pending
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 gap-3">
                          <Input
                            className="!mb-0"
                            label={
                              isPercentage
                                ? "Making Fee (%)"
                                : "Making Fee (₹)"
                            }
                            type="number"
                            step="0.01"
                            placeholder="0"
                            value={draft.makingFee}
                            disabled={isSaving}
                            onChange={(e) =>
                              handleDraftChange(
                                group.categoryId,
                                item.weight,
                                "makingFee",
                                e.target.value,
                              )
                            }
                          />
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="text-[11px] text-slate-400">
                            {formatUpdatedAt(item.updatedAt)}
                          </span>
                          <Button
                            size="sm"
                            variant={
                              dirty || !item.configured ? "primary" : "outline"
                            }
                            isLoading={isSaving}
                            disabled={isSaving}
                            onClick={() =>
                              handleSaveRow(
                                group.categoryId,
                                group.categoryName,
                                item,
                              )
                            }
                          >
                            {!isSaving && <Save size={12} />}
                            {item.configured
                              ? dirty
                                ? "Update Fee"
                                : "Save"
                              : "Configure"}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Custom Weight Configuration Modal */}
      <Modal
        isOpen={isCustomModalOpen}
        onClose={() => setIsCustomModalOpen(false)}
        title="Configure Weight Fee"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => setIsCustomModalOpen(false)}
              disabled={isCustomSaving}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="custom-metal-fee-form"
              isLoading={isCustomSaving}
              disabled={isCustomSaving}
            >
              {!isCustomSaving && <Save size={14} />}
              Save Fee
            </Button>
          </div>
        }
      >
        <form
          id="custom-metal-fee-form"
          onSubmit={handleSaveCustomWeight}
          noValidate
          className="space-y-4"
        >
          {groups.length > 0 ? (
            <Select
              label="Category"
              value={customForm.categoryId}
              onChange={(val) =>
                setCustomForm((prev) => ({
                  ...prev,
                  categoryId: val as string,
                }))
              }
              options={groups.map((g) => ({
                label: `${g.categoryName} (ID: ${g.categoryId})`,
                value: String(g.categoryId),
              }))}
              placeholder="Select metal category"
            />
          ) : (
            <Input
              label="Category ID"
              type="number"
              value={customForm.categoryId}
              onChange={(e) =>
                setCustomForm((prev) => ({
                  ...prev,
                  categoryId: e.target.value,
                }))
              }
            />
          )}

          <Input
            label="Weight (grams)"
            type="number"
            step="any"
            placeholder="e.g. 1, 5, 10"
            value={customForm.weight}
            onChange={(e) =>
              setCustomForm((prev) => ({ ...prev, weight: e.target.value }))
            }
          />

          <Input
            label={
              isGoldCategory(
                groups.find((g) => String(g.categoryId) === customForm.categoryId)
                  ?.categoryName,
              )
                ? "Making Fee (%)"
                : "Making Fee (₹)"
            }
            type="number"
            step="0.01"
            value={customForm.makingFee}
            onChange={(e) =>
              setCustomForm((prev) => ({ ...prev, makingFee: e.target.value }))
            }
          />
        </form>
      </Modal>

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

export default MetalFees;
