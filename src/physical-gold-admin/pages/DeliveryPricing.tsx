import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Truck,
  X,
} from "lucide-react";
import Button from "../components/ui/Button";
import Input from "../components/ui/Input";
import Switch from "../components/ui/Switch";
import Toast from "../../PhysicalGold/components/Toast";
import {
  createDeliveryPricingSlab,
  DeliveryPricingConfiguration,
  DeliveryPricingPayload,
  DeliveryPricingSlab,
  DeliveryPricingSlabPayload,
  fetchDeliveryPricing,
  fetchDeliveryPricingSlabs,
  updateDeliveryPricing,
  updateDeliveryPricingSlab,
} from "../services/adminService";

type ConfigurationDraft = {
  freeDeliveryThreshold: string;
  warehouseLatitude: string;
  warehouseLongitude: string;
  enabled: boolean;
};

type SlabDraft = {
  minKm: string;
  maxKm: string;
  fee: string;
  active: boolean;
};

type EditingSlabDraft = SlabDraft & { id: number };

const emptySlabDraft: SlabDraft = {
  minKm: "",
  maxKm: "",
  fee: "0",
  active: true,
};

const configurationToDraft = (
  configuration: DeliveryPricingConfiguration,
): ConfigurationDraft => ({
  freeDeliveryThreshold:
    configuration.freeDeliveryThreshold !== null
      ? String(configuration.freeDeliveryThreshold)
      : "",
  warehouseLatitude:
    configuration.warehouseLatitude !== null
      ? String(configuration.warehouseLatitude)
      : "",
  warehouseLongitude:
    configuration.warehouseLongitude !== null
      ? String(configuration.warehouseLongitude)
      : "",
  enabled: configuration.enabled,
});

const parseSlabDraft = (draft: SlabDraft): DeliveryPricingSlabPayload | null => {
  const minKm = Number(draft.minKm);
  const maxKm = Number(draft.maxKm);
  const fee = Number(draft.fee);
  if (
    !draft.minKm.trim() ||
    !draft.maxKm.trim() ||
    !draft.fee.trim() ||
    !Number.isFinite(minKm) ||
    !Number.isFinite(maxKm) ||
    !Number.isFinite(fee) ||
    minKm < 0 ||
    maxKm <= minKm ||
    fee < 0
  ) {
    return null;
  }
  return { minKm, maxKm, fee, active: draft.active };
};

const DeliveryPricing: React.FC = () => {
  const [configuration, setConfiguration] =
    useState<DeliveryPricingConfiguration | null>(null);
  const [configurationDraft, setConfigurationDraft] =
    useState<ConfigurationDraft>({
      freeDeliveryThreshold: "",
      warehouseLatitude: "",
      warehouseLongitude: "",
      enabled: false,
    });
  const [slabs, setSlabs] = useState<DeliveryPricingSlab[]>([]);
  const [slabDraft, setSlabDraft] = useState<SlabDraft>(emptySlabDraft);
  const [editingSlab, setEditingSlab] = useState<EditingSlabDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingConfiguration, setSavingConfiguration] = useState(false);
  const [creatingSlab, setCreatingSlab] = useState(false);
  const [savingSlabId, setSavingSlabId] = useState<number | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error" | "warning" | "info";
  } | null>(null);

  const loadPricing = useCallback(async () => {
    setLoading(true);
    try {
      const [currentConfiguration, currentSlabs] = await Promise.all([
        fetchDeliveryPricing(),
        fetchDeliveryPricingSlabs(),
      ]);
      setConfiguration(currentConfiguration);
      setConfigurationDraft(configurationToDraft(currentConfiguration));
      setSlabs(currentSlabs);
      setEditingSlab(null);
    } catch (error: any) {
      setToast({
        message: error?.message || "Unable to load delivery pricing.",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPricing();
  }, [loadPricing]);

  const saveConfiguration = async (event: React.FormEvent) => {
    event.preventDefault();
    const threshold =
      configurationDraft.freeDeliveryThreshold.trim() === ""
        ? 0
        : Number(configurationDraft.freeDeliveryThreshold);
    const latitude = Number(configurationDraft.warehouseLatitude);
    const longitude = Number(configurationDraft.warehouseLongitude);

    if (
      !Number.isFinite(threshold) ||
      threshold < 0 ||
      !configurationDraft.warehouseLatitude.trim() ||
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90 ||
      !configurationDraft.warehouseLongitude.trim() ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    ) {
      setToast({
        message:
          "Enter a non-negative free-delivery threshold and valid warehouse coordinates.",
        type: "warning",
      });
      return;
    }

    const payload: DeliveryPricingPayload = {
      freeDeliveryThreshold: threshold,
      warehouseLatitude: latitude,
      warehouseLongitude: longitude,
      enabled: configurationDraft.enabled,
    };

    setSavingConfiguration(true);
    try {
      const saved = await updateDeliveryPricing(payload);
      setConfiguration(saved);
      setConfigurationDraft(configurationToDraft(saved));
      setToast({
        message: "Delivery pricing settings updated successfully.",
        type: "success",
      });
    } catch (error: any) {
      setToast({
        message:
          error?.message || "Unable to update delivery pricing settings.",
        type: "error",
      });
    } finally {
      setSavingConfiguration(false);
    }
  };

  const createSlab = async (event: React.FormEvent) => {
    event.preventDefault();
    const payload = parseSlabDraft(slabDraft);
    if (!payload) {
      setToast({
        message: "Enter a valid distance range and a fee of 0 or more.",
        type: "warning",
      });
      return;
    }

    setCreatingSlab(true);
    try {
      const created = await createDeliveryPricingSlab(payload);
      setSlabs((current) =>
        [...current, created].sort(
          (left, right) => left.minKm - right.minKm || left.maxKm - right.maxKm,
        ),
      );
      setSlabDraft(emptySlabDraft);
      setToast({
        message: "Delivery pricing slab added successfully.",
        type: "success",
      });
    } catch (error: any) {
      setToast({
        message: error?.message || "Unable to add delivery pricing slab.",
        type: "error",
      });
    } finally {
      setCreatingSlab(false);
    }
  };

  const beginEditingSlab = (slab: DeliveryPricingSlab) => {
    setEditingSlab({
      id: slab.id,
      minKm: String(slab.minKm),
      maxKm: String(slab.maxKm),
      fee: String(slab.fee),
      active: slab.active,
    });
  };

  const saveSlab = async () => {
    if (!editingSlab) return;
    const payload = parseSlabDraft(editingSlab);
    if (!payload) {
      setToast({
        message: "Enter a valid distance range and a fee of 0 or more.",
        type: "warning",
      });
      return;
    }

    setSavingSlabId(editingSlab.id);
    try {
      const saved = await updateDeliveryPricingSlab(editingSlab.id, payload);
      setSlabs((current) =>
        current
          .map((slab) => (slab.id === saved.id ? saved : slab))
          .sort(
            (left, right) =>
              left.minKm - right.minKm || left.maxKm - right.maxKm,
          ),
      );
      setEditingSlab(null);
      setToast({
        message: "Delivery pricing slab updated successfully.",
        type: "success",
      });
    } catch (error: any) {
      setToast({
        message: error?.message || "Unable to update delivery pricing slab.",
        type: "error",
      });
    } finally {
      setSavingSlabId(null);
    }
  };

  const updateConfigurationField = <K extends keyof ConfigurationDraft>(
    key: K,
    value: ConfigurationDraft[K],
  ) => {
    setConfigurationDraft((current) => ({ ...current, [key]: value }));
  };

  const updateNewSlabField = <K extends keyof SlabDraft>(
    key: K,
    value: SlabDraft[K],
  ) => {
    setSlabDraft((current) => ({ ...current, [key]: value }));
  };

  const updateEditingSlabField = <K extends keyof SlabDraft>(
    key: K,
    value: SlabDraft[K],
  ) => {
    setEditingSlab((current) => (current ? { ...current, [key]: value } : current));
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-800 sm:text-xl">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-100 bg-emerald-50 text-emerald-700">
              <Truck size={20} />
            </span>
            Delivery Pricing
          </h1>
          <p className="mt-1.5 text-xs text-slate-500 sm:text-[13px]">
            Manage delivery availability, warehouse coordinates, and distance-based fee slabs.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={loadPricing}
          disabled={
            loading ||
            savingConfiguration ||
            creatingSlab ||
            savingSlabId !== null
          }
          className="w-full sm:w-auto"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
          Refresh
        </Button>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200/80 bg-white py-16 text-center text-xs text-slate-400 shadow-2xs">
          <RefreshCw
            size={20}
            className="mx-auto mb-3 animate-spin text-emerald-600"
          />
          Loading delivery pricing settings and slabs...
        </div>
      ) : (
        <>
          <form
            onSubmit={saveConfiguration}
            className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-2xs"
          >
            <div className="flex flex-col gap-4 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div>
                <h2 className="text-sm font-bold text-slate-800">
                  Delivery settings
                </h2>
                <p className="mt-1 text-[11px] leading-5 text-slate-500">
                  These settings are used with the distance fee slabs below.
                </p>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
                <Switch
                  checked={configurationDraft.enabled}
                  onChange={(enabled) =>
                    updateConfigurationField("enabled", enabled)
                  }
                  label="Enable delivery pricing"
                  disabled={savingConfiguration}
                />
              </div>
            </div>

            <div className="p-4 sm:p-6">
              <div className="grid gap-3 sm:grid-cols-2 sm:gap-x-5">
                <div className="rounded-lg border border-slate-100 bg-slate-50/50 px-3 pt-2">
                  <Input
                    type="number"
                    min="0"
                    step="any"
                    label="Free-delivery threshold (₹)"
                    helperText="Use 0 for no order-value threshold."
                    value={configurationDraft.freeDeliveryThreshold}
                    onChange={(event) =>
                      updateConfigurationField(
                        "freeDeliveryThreshold",
                        event.target.value,
                      )
                    }
                    disabled={savingConfiguration}
                  />
                </div>
                <div className="rounded-lg border border-slate-100 bg-slate-50/50 px-3 pt-2 sm:col-span-2">
                  <h3 className="mb-1 flex items-center gap-2 text-[12px] font-bold text-slate-700">
                    <MapPin size={14} className="text-emerald-600" />
                    Warehouse coordinates
                  </h3>
                  <p className="mb-3 text-[11px] leading-4 text-slate-400">
                    Used as the origin for delivery distance calculations.
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      type="number"
                      min="-90"
                      max="90"
                      step="any"
                      label="Latitude"
                      value={configurationDraft.warehouseLatitude}
                      onChange={(event) =>
                        updateConfigurationField(
                          "warehouseLatitude",
                          event.target.value,
                        )
                      }
                      disabled={savingConfiguration}
                    />
                    <Input
                      type="number"
                      min="-180"
                      max="180"
                      step="any"
                      label="Longitude"
                      value={configurationDraft.warehouseLongitude}
                      onChange={(event) =>
                        updateConfigurationField(
                          "warehouseLongitude",
                          event.target.value,
                        )
                      }
                      disabled={savingConfiguration}
                    />
                  </div>
                </div>
              </div>

              {configuration?.updatedAt && (
                <p className="mt-3 text-[11px] text-slate-400">
                  Last updated:{" "}
                  {new Date(configuration.updatedAt).toLocaleString("en-IN")}
                </p>
              )}

              <div className="mt-5 flex justify-end border-t border-slate-100 pt-4">
                <Button
                  type="submit"
                  variant="primary"
                  disabled={savingConfiguration}
                  className="w-full sm:w-auto"
                >
                  {savingConfiguration ? (
                    <RefreshCw size={14} className="animate-spin" />
                  ) : (
                    <Save size={14} />
                  )}
                  {savingConfiguration ? "Saving..." : "Save delivery settings"}
                </Button>
              </div>
            </div>
          </form>

          <section className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-2xs">
            <div className="border-b border-slate-100 px-4 py-4 sm:px-6">
              <h2 className="text-sm font-bold text-slate-800">
                Distance fee slabs
              </h2>
              <p className="mt-1 text-[11px] leading-5 text-slate-500">
                Set the charge for each delivery-distance range.
              </p>
            </div>

            <form
              onSubmit={createSlab}
              className="grid gap-3 border-b border-slate-100 bg-slate-50/60 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-[1fr_1fr_1fr_auto_auto]"
            >
              <Input
                type="number"
                min="0"
                step="any"
                label="From (km)"
                placeholder="0"
                value={slabDraft.minKm}
                onChange={(event) =>
                  updateNewSlabField("minKm", event.target.value)
                }
                disabled={creatingSlab}
              />
              <Input
                type="number"
                min="0"
                step="any"
                label="To (km)"
                placeholder="3"
                value={slabDraft.maxKm}
                onChange={(event) =>
                  updateNewSlabField("maxKm", event.target.value)
                }
                disabled={creatingSlab}
              />
              <Input
                type="number"
                min="0"
                step="0.01"
                label="Fee (₹)"
                placeholder="0"
                value={slabDraft.fee}
                onChange={(event) =>
                  updateNewSlabField("fee", event.target.value)
                }
                disabled={creatingSlab}
              />
              <div className="flex items-center px-1 sm:col-span-2 lg:col-span-1">
                <Switch
                  checked={slabDraft.active}
                  onChange={(active) => updateNewSlabField("active", active)}
                  label="Active"
                  disabled={creatingSlab}
                />
              </div>
              <div className="flex items-center sm:col-span-2 lg:col-span-1">
                <Button
                  type="submit"
                  disabled={creatingSlab}
                  className="w-full lg:w-auto"
                >
                  {creatingSlab ? (
                    <RefreshCw size={14} className="animate-spin" />
                  ) : (
                    <Plus size={14} />
                  )}
                  Add slab
                </Button>
              </div>
            </form>

            {slabs.length === 0 ? (
              <div className="px-4 py-12 text-center sm:px-6">
                <Truck size={26} className="mx-auto text-slate-300" />
                <p className="mt-2 text-sm font-semibold text-slate-600">
                  No delivery slabs configured
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Add a distance range above to configure delivery fees.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-slate-100 bg-white text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-4 py-3 sm:px-6">Distance range</th>
                      <th className="px-4 py-3">Fee</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right sm:px-6">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {slabs.map((slab) => {
                      const editing = editingSlab?.id === slab.id;
                      const rowSaving = savingSlabId === slab.id;
                      return (
                        <tr
                          key={slab.id}
                          className="text-[13px] transition-colors hover:bg-slate-50/60"
                        >
                          <td className="px-4 py-3 sm:px-6">
                            {editing && editingSlab ? (
                              <div className="flex items-center gap-2">
                                <input
                                  aria-label="Minimum distance in kilometres"
                                  className="w-24 rounded-md border border-slate-200 px-2 py-1.5 text-xs"
                                  type="number"
                                  min="0"
                                  step="any"
                                  value={editingSlab.minKm}
                                  onChange={(event) =>
                                    updateEditingSlabField(
                                      "minKm",
                                      event.target.value,
                                    )
                                  }
                                  disabled={rowSaving}
                                />
                                <span className="text-slate-400">to</span>
                                <input
                                  aria-label="Maximum distance in kilometres"
                                  className="w-24 rounded-md border border-slate-200 px-2 py-1.5 text-xs"
                                  type="number"
                                  min="0"
                                  step="any"
                                  value={editingSlab.maxKm}
                                  onChange={(event) =>
                                    updateEditingSlabField(
                                      "maxKm",
                                      event.target.value,
                                    )
                                  }
                                  disabled={rowSaving}
                                />
                                <span className="text-xs text-slate-500">km</span>
                              </div>
                            ) : (
                              <span className="font-semibold text-slate-700">
                                {slab.minKm} - {slab.maxKm} km
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-700">
                            {editing && editingSlab ? (
                              <input
                                aria-label="Slab fee in rupees"
                                className="w-28 rounded-md border border-slate-200 px-2 py-1.5 text-xs"
                                type="number"
                                min="0"
                                step="0.01"
                                value={editingSlab.fee}
                                onChange={(event) =>
                                  updateEditingSlabField(
                                    "fee",
                                    event.target.value,
                                  )
                                }
                                disabled={rowSaving}
                              />
                            ) : (
                              `₹${slab.fee}`
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {editing && editingSlab ? (
                              <Switch
                                checked={editingSlab.active}
                                onChange={(active) =>
                                  updateEditingSlabField("active", active)
                                }
                                label={editingSlab.active ? "Active" : "Inactive"}
                                disabled={rowSaving}
                              />
                            ) : (
                              <span
                                className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                                  slab.active
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-slate-100 text-slate-500"
                                }`}
                              >
                                {slab.active ? "Active" : "Inactive"}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right sm:px-6">
                            {editing ? (
                              <div className="flex justify-end gap-1">
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={saveSlab}
                                  disabled={rowSaving}
                                >
                                  {rowSaving ? (
                                    <RefreshCw
                                      size={12}
                                      className="animate-spin"
                                    />
                                  ) : (
                                    <Check size={12} />
                                  )}
                                  Save
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setEditingSlab(null)}
                                  disabled={rowSaving}
                                  aria-label="Cancel slab edit"
                                >
                                  <X size={12} />
                                </Button>
                              </div>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => beginEditingSlab(slab)}
                                disabled={savingSlabId !== null}
                              >
                                <Pencil size={12} />
                                Edit
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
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

export default DeliveryPricing;
