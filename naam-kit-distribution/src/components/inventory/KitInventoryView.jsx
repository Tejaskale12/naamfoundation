import React, { useState, useMemo } from 'react';
import {
  Package,
  Plus,
  Search,
  Edit3,
  Warehouse,
  Truck,
  Calendar,
  CheckCircle2,
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
  Layers,
  Boxes,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Modal } from '../common/Modal';
import { formatDateDDMMYYYY } from '../../utils/geoAndFormat';

const PRESET_KIT_TITLES = [
  'Agri Kit',
  'Family Ration Kit',
  'Flood Relief Kit',
  'Student Education Kit',
];

const EMPTY_KIT_FORM = {
  title: 'Agri Kit',
  batchCode: '',
  description: '',
  totalQuantity: '200',
  date: '',
  defaultVehicleDetails: '',
  godownId: '',
};

export default function KitInventoryView() {
  const {
    kits,
    godowns,
    trucks,
    addKit,
    updateKit,
    getKitStockStats,
    setActiveView,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [godownFilter, setGodownFilter] = useState('All');

  // Add / Edit Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingKit, setEditingKit] = useState(null);
  const [formState, setFormState] = useState(EMPTY_KIT_FORM);

  const godownById = useMemo(() => {
    const map = new Map();
    godowns.forEach((g) => map.set(g.id, g));
    return map;
  }, [godowns]);

  // Enrich each kit with live stock reconciliation numbers
  const enrichedKits = useMemo(() => {
    return kits.map((kit) => {
      const stock = getKitStockStats(kit.id);
      const godown = godownById.get(kit.godownId);
      return {
        ...kit,
        stock,
        godownName: godown?.name || 'Pune Central Godown',
        godownDistrict: godown?.district || 'Pune',
      };
    });
  }, [kits, getKitStockStats, godownById]);

  // Aggregate Inventory KPIs
  const totals = useMemo(() => {
    return enrichedKits.reduce(
      (acc, item) => ({
        totalStock: acc.totalStock + item.stock.total,
        available: acc.available + item.stock.available,
        assigned: acc.assigned + item.stock.assigned,
        verified: acc.verified + item.stock.verified,
        flagged: acc.flagged + item.stock.flagged,
      }),
      { totalStock: 0, available: 0, assigned: 0, verified: 0, flagged: 0 }
    );
  }, [enrichedKits]);

  const filteredKits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedKits.filter((kit) => {
      if (godownFilter !== 'All' && kit.godownId !== godownFilter) return false;
      if (!q) return true;
      return (
        kit.title.toLowerCase().includes(q) ||
        kit.batchCode.toLowerCase().includes(q) ||
        kit.description.toLowerCase().includes(q) ||
        kit.godownName.toLowerCase().includes(q) ||
        (kit.defaultVehicleDetails || '').toLowerCase().includes(q)
      );
    });
  }, [enrichedKits, searchQuery, godownFilter]);

  const openAddModal = () => {
    const defaultGodown = godowns[0]?.id || 'GDW-PUN-01';
    const defaultTruck = trucks[0]
      ? `${trucks[0].regNumber} (${trucks[0].truckType})`
      : 'MH12 AB 1234 (Eicher 14ft)';
    const nextBatchSeq = String(kits.length + 5).padStart(2, '0');

    setEditingKit(null);
    setFormState({
      title: 'Agri Kit',
      batchCode: `NAAM-KIT-2026-${nextBatchSeq}`,
      description: '',
      totalQuantity: '250',
      date: formatDateDDMMYYYY(new Date()),
      defaultVehicleDetails: defaultTruck,
      godownId: defaultGodown,
    });
    setModalOpen(true);
  };

  const openEditModal = (kit) => {
    setEditingKit(kit);
    setFormState({
      title: kit.title,
      batchCode: kit.batchCode,
      description: kit.description,
      totalQuantity: String(kit.totalQuantity),
      date: kit.date,
      defaultVehicleDetails: kit.defaultVehicleDetails || '',
      godownId: kit.godownId || godowns[0]?.id || 'GDW-PUN-01',
    });
    setModalOpen(true);
  };

  const handleSaveKit = (event) => {
    event.preventDefault();
    if (!formState.title.trim() || !formState.batchCode.trim()) return;

    if (editingKit) {
      updateKit(editingKit.id, formState);
    } else {
      addKit(formState);
    }
    setModalOpen(false);
    setEditingKit(null);
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      {/* Stock Reconciliation Summary Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="card-surface border-t-4 border-t-slate-700 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Total Stock
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <Boxes className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl font-extrabold text-slate-900">
            {totals.totalStock.toLocaleString('en-IN')}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Across {kits.length} active kit batches
          </p>
        </div>

        <div className="card-surface border-t-4 border-t-blue-600 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Available in Godown
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <Warehouse className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl font-extrabold text-blue-700">
            {totals.available.toLocaleString('en-IN')}
          </p>
          <p className="mt-1 text-xs text-slate-500">Ready for new dispatch</p>
        </div>

        <div className="card-surface border-t-4 border-t-naam-amber p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Assigned / Active
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-naam-amber">
              <Truck className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl font-extrabold text-amber-700">
            {totals.assigned.toLocaleString('en-IN')}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Assigned, In Transit &amp; at Village
          </p>
        </div>

        <div className="card-surface border-t-4 border-t-naam-green p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Verified &amp; Locked
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-naam-green">
              <ShieldCheck className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl font-extrabold text-naam-green">
            {totals.verified.toLocaleString('en-IN')}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Audit-locked distributions
          </p>
        </div>

        <div className="card-surface border-t-4 border-t-red-600 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Flagged Hold
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 text-red-600">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl font-extrabold text-red-700">
            {totals.flagged.toLocaleString('en-IN')}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Pending shortage reconciliation
          </p>
        </div>
      </section>

      {/* Toolbar & Inventory Table */}
      <section className="card-surface overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-naam-border bg-slate-50/70 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 sm:text-base">
              Relief Kit Batches &amp; Live Stock Reconciliation
            </h2>
            <p className="text-xs text-slate-500">
              Automatically reconciles godown stock against active dispatches, village receipts, and verified audits
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[220px] flex-1 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search kit title, batch, vehicle..."
                className="input-field pl-9 py-2 text-xs sm:text-sm"
              />
            </div>

            <select
              value={godownFilter}
              onChange={(e) => setGodownFilter(e.target.value)}
              className="input-field w-auto py-2 text-xs sm:text-sm"
              aria-label="Filter by godown"
            >
              <option value="All">All Godowns</option>
              {godowns.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setActiveView('distribution')}
              className="btn-secondary py-2 text-xs sm:text-sm"
            >
              <span>Dispatch Kits</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={openAddModal}
              className="btn-primary py-2 text-xs sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              <span>Add Kit Batch</span>
            </button>
          </div>
        </div>

        {/* Visual Batch Cards Grid */}
        <div className="grid grid-cols-1 gap-4 p-4 sm:p-5 xl:grid-cols-2">
          {filteredKits.length === 0 ? (
            <div className="col-span-full rounded-xl border border-dashed border-slate-300 py-12 text-center">
              <Package className="mx-auto h-9 w-9 text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-600">
                No kit batches match your search or godown filter.
              </p>
            </div>
          ) : (
            filteredKits.map((kit) => {
              const total = Math.max(1, kit.stock.total);
              const verifiedPct = Math.round((kit.stock.verified / total) * 100);
              const assignedPct = Math.round((kit.stock.assigned / total) * 100);
              const flaggedPct = Math.round((kit.stock.flagged / total) * 100);
              const availablePct = Math.max(
                0,
                100 - verifiedPct - assignedPct - flaggedPct
              );

              return (
                <article
                  key={kit.id}
                  className="flex flex-col justify-between rounded-xl border border-naam-border bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
                >
                  {/* Card Top Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-naam-green/10 text-naam-green">
                        <Package className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-extrabold text-slate-900">
                            {kit.title}
                          </h3>
                          <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700">
                            {kit.batchCode}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {kit.description}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openEditModal(kit)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-naam-border bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-naam-green"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                  </div>

                  {/* Metadata Row */}
                  <div className="mt-4 grid grid-cols-1 gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs sm:grid-cols-3">
                    <div className="flex items-center gap-1.5 text-slate-700">
                      <Warehouse className="h-3.5 w-3.5 shrink-0 text-naam-green" />
                      <span className="truncate font-semibold">
                        {kit.godownName}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-700">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>Stock Date: {kit.date}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-700">
                      <Truck className="h-3.5 w-3.5 shrink-0 text-naam-amber" />
                      <span className="truncate">
                        {kit.defaultVehicleDetails || 'Any Available Truck'}
                      </span>
                    </div>
                  </div>

                  {/* Live Stock Reconciliation Bar */}
                  <div className="mt-4">
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-700">
                        Stock Reconciliation ({kit.stock.total} Total Kits)
                      </span>
                      <span className="font-semibold text-naam-green">
                        {kit.stock.available} Available ({availablePct}%)
                      </span>
                    </div>

                    <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      {verifiedPct > 0 && (
                        <div
                          style={{ width: `${verifiedPct}%` }}
                          className="bg-naam-green transition-all"
                          title={`Verified & Completed: ${kit.stock.verified} kits`}
                        />
                      )}
                      {assignedPct > 0 && (
                        <div
                          style={{ width: `${assignedPct}%` }}
                          className="bg-naam-amber transition-all"
                          title={`Assigned / Active: ${kit.stock.assigned} kits`}
                        />
                      )}
                      {flaggedPct > 0 && (
                        <div
                          style={{ width: `${flaggedPct}%` }}
                          className="bg-red-600 transition-all"
                          title={`Flagged Hold: ${kit.stock.flagged} kits`}
                        />
                      )}
                      {availablePct > 0 && (
                        <div
                          style={{ width: `${availablePct}%` }}
                          className="bg-blue-500/80 transition-all"
                          title={`Available in Godown: ${kit.stock.available} kits`}
                        />
                      )}
                    </div>

                    {/* 4-Column Breakdown Pills */}
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <div className="rounded-lg border border-blue-100 bg-blue-50/70 px-2.5 py-2">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-blue-700">
                          Available
                        </p>
                        <p className="mt-0.5 text-base font-extrabold text-blue-900">
                          {kit.stock.available}
                        </p>
                      </div>
                      <div className="rounded-lg border border-amber-100 bg-amber-50/70 px-2.5 py-2">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-amber-800">
                          Assigned
                        </p>
                        <p className="mt-0.5 text-base font-extrabold text-amber-900">
                          {kit.stock.assigned}
                        </p>
                      </div>
                      <div className="rounded-lg border border-emerald-100 bg-emerald-50/70 px-2.5 py-2">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-naam-green">
                          Verified
                        </p>
                        <p className="mt-0.5 text-base font-extrabold text-naam-green">
                          {kit.stock.verified}
                        </p>
                      </div>
                      <div className="rounded-lg border border-red-100 bg-red-50/70 px-2.5 py-2">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-red-700">
                          Flagged
                        </p>
                        <p className="mt-0.5 text-base font-extrabold text-red-900">
                          {kit.stock.flagged}
                        </p>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>

      {/* ADD / EDIT KIT MODAL */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingKit ? `Edit Kit Batch — ${editingKit.title}` : 'Add New Relief Kit Batch'}
        subtitle="Define kit contents, batch code, total stock quantity, and default vehicle allocation"
        size="lg"
      >
        <form onSubmit={handleSaveKit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Kit Title *
              </label>
              <input
                type="text"
                list="naam-kit-presets"
                required
                value={formState.title}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, title: e.target.value }))
                }
                placeholder="e.g., Agri Kit"
                className="input-field"
              />
              <datalist id="naam-kit-presets">
                {PRESET_KIT_TITLES.map((preset) => (
                  <option key={preset} value={preset} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Batch Code *
              </label>
              <input
                type="text"
                required
                value={formState.batchCode}
                onChange={(e) =>
                  setFormState((p) => ({
                    ...p,
                    batchCode: e.target.value.toUpperCase(),
                  }))
                }
                placeholder="NAAM-AGR-2026-05"
                className="input-field font-mono uppercase"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Kit Contents Description *
              </label>
              <textarea
                rows={3}
                required
                value={formState.description}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, description: e.target.value }))
                }
                placeholder="List exact items inside each kit for godown and village inspection checklists..."
                className="input-field"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Total Quantity (Units) *
              </label>
              <input
                type="number"
                min="1"
                required
                value={formState.totalQuantity}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, totalQuantity: e.target.value }))
                }
                className="input-field"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Stock Date (dd-mm-yyyy) *
              </label>
              <input
                type="text"
                required
                value={formState.date}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, date: e.target.value }))
                }
                placeholder="17-12-2026"
                className="input-field"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Primary Storage Godown *
              </label>
              <select
                value={formState.godownId}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, godownId: e.target.value }))
                }
                className="input-field"
              >
                {godowns.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.district})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Default Vehicle Details
              </label>
              <input
                type="text"
                list="naam-truck-defaults"
                value={formState.defaultVehicleDetails}
                onChange={(e) =>
                  setFormState((p) => ({
                    ...p,
                    defaultVehicleDetails: e.target.value,
                  }))
                }
                placeholder="MH12 AB 1234 (Eicher 14ft)"
                className="input-field"
              />
              <datalist id="naam-truck-defaults">
                {trucks.map((t) => (
                  <option
                    key={t.id}
                    value={`${t.regNumber} (${t.truckType})`}
                  />
                ))}
              </datalist>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-naam-green-soft p-3 text-xs text-naam-green">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 shrink-0" />
              <span>
                Available stock is dynamically recalculated whenever deliveries are dispatched, received, or audit-locked.
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-naam-border pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              <CheckCircle2 className="h-4 w-4" />
              <span>{editingKit ? 'Save Kit Changes' : 'Add Kit Batch'}</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}