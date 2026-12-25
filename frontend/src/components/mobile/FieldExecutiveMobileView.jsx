import React, { useCallback, useState, useMemo, useEffect } from 'react';
import { ArrivedStops, firstOpenStop, useOpenNextStop } from './ArrivedStops';
import {
  AlertTriangle, CheckCircle2, ClipboardCheck, KeyRound, Lock, MapPin, Package, ShieldCheck, Users,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Pager, SearchBox, useList } from '../common/ListTools';
import Select from '../common/Select';
import NaamLogo from '../common/NaamLogo';
import AuthImage from '../common/AuthImage';
import KitLines from '../common/KitLines';
import LiveVehicle from '../common/LiveVehicle';
import { StatusBadge } from '../common/StatusBadge';
import LiveCameraCapture from '../common/LiveCameraCapture';
import { DELIVERY_STATUSES, formatDateTime } from '../../utils/geoAndFormat';

const labelClass = 'mb-1 block text-[11px] font-bold text-slate-700';
// The delivery that was received last comes first
const receivedAt = (d) => new Date(d.verification.stage3Handover.timestamp || 0).getTime();
const newestFirst = (deliveries) => [...deliveries].sort((a, b) => receivedAt(b) - receivedAt(a));
const onlyDigits = (value) => value.replace(/\D/g, '');

// Stage 3: receive the kits from the driver
function ReceiveKits({ delivery, onDone }) {
  const { verifyStage3Handover } = useApp();
  const [otp, setOtp] = useState('');
  const [counts, setCounts] = useState(() => Object.fromEntries(delivery.kits.map((k) => [k.kitId, '']))) // empty, so every kit is really counted;
  const [remarks, setRemarks] = useState('');
  const [photo, setPhoto] = useState(null);
  const [saving, setSaving] = useState(false);

  const received = delivery.verification.stage3Handover;
  if (received.verified) {
    return (
      <div className="space-y-3 rounded-xl border border-emerald-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2 text-naam-green">
          <CheckCircle2 className="h-5 w-5" />
          <div>
            <h3 className="text-xs font-extrabold text-slate-900">Kits Received</h3>
            <p className="text-[11px] text-slate-500">{delivery.receivedQty} of {delivery.dispatchedQty} kits • {formatDateTime(received.timestamp)}</p>
            <p className="text-[11px] text-slate-500">You have entered the OTP for this delivery. It is not needed again.</p>
          </div>
        </div>
        <KitLines kits={delivery.kits} />
        {received.podPhotoUrl && <AuthImage src={received.podPhotoUrl} alt="Kits received" className="min-h-[8rem] w-full rounded-lg" />}
        {received.hasMismatch ? (
          <p className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-[11px] text-red-700">
            The quantity does not match. Wait for an admin to check it.
          </p>
        ) : (
          <button type="button" onClick={onDone} className="btn-primary w-full py-2 text-xs">
            <Users className="h-3.5 w-3.5" />
            <span>Give Kits to Beneficiaries</span>
          </button>
        )}
      </div>
    );
  }

  if (!delivery.verification.stage2GpsArrival.verified) {
    const started = delivery.verification.stage1Dispatch.verified;
    return (
      <div className="space-y-3.5">
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
          <div className="flex items-center gap-2 font-bold">
            <Lock className="h-4 w-4 text-naam-amber" />
            <span>{started ? 'Vehicle Is on the Way' : 'Vehicle Has Not Started Yet'}</span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-amber-800">
            Vehicle {delivery.truckReg}, driver {delivery.driverName}.
            {delivery.tripLotCount > 1 && ` You are stop ${delivery.stopNumber} of ${delivery.tripLotCount}.`}
            {started && ' This page opens the receive form by itself when the vehicle arrives.'}
          </p>
        </div>
        {started && <LiveVehicle delivery={delivery} />}
      </div>
    );
  }

  const isShort = (k) => counts[k.kitId] !== '' && Number(counts[k.kitId]) !== k.quantity;
  const mismatch = delivery.kits.some(isShort);
  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    await verifyStage3Handover(delivery, { otp, received: counts, remarks, photo });
    setSaving(false);
  };

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-purple-200 bg-white p-3.5 shadow-sm">
      <div>
        <label htmlFor="handover-otp" className={labelClass}>OTP from Driver *</label>
        <input id="handover-otp" type="text" inputMode="numeric" maxLength={4} pattern="\d{4}" required value={otp} autoComplete="off"
          onChange={(e) => setOtp(onlyDigits(e.target.value))} placeholder="0000"
          className="input-field text-center font-mono text-sm font-bold tracking-widest" />
      </div>
      <div className="space-y-2">
        <p className={labelClass}>Count Each Kit *</p>
        {delivery.kits.map((k) => (
          <div key={k.kitId} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
            <label htmlFor={`received-${k.kitId}`} className="text-xs">
              <span className="block font-bold text-slate-900">{k.title}</span>
              <span className="block text-[11px] text-slate-500">{k.quantity} sent</span>
            </label>
            <input id={`received-${k.kitId}`} type="number" min="0" max={k.quantity} required placeholder="Count" value={counts[k.kitId]}
              onChange={(e) => setCounts((prev) => ({ ...prev, [k.kitId]: e.target.value }))}
              className={`input-field w-24 shrink-0 text-center font-bold ${isShort(k) ? 'border-red-400 bg-red-50/50 text-red-900' : ''}`} />
          </div>
        ))}
      </div>
      {mismatch && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2 text-[11px] text-red-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{delivery.kits.filter(isShort).map((k) => k.title).join(', ')}: the count does not match. Write the reason below. An admin will check it.</span>
        </div>
      )}
      <div>
        <label htmlFor="handover-remarks" className={labelClass}>Remarks {mismatch && '*'}</label>
        <textarea id="handover-remarks" rows={2} required={mismatch} value={remarks} onChange={(e) => setRemarks(e.target.value)} className="input-field text-xs" />
      </div>
      <LiveCameraCapture label="Photo of Received Kits" title="NAAM - Kits received" value={photo} onCapture={setPhoto} demoCoords={delivery.destinationCoords} />
      <button type="submit" disabled={!photo || saving} className={`w-full py-2.5 text-xs ${mismatch ? 'btn-amber' : 'btn-primary'}`}>
        <ShieldCheck className="h-4 w-4" />
        <span>{saving ? 'Saving...' : mismatch ? 'Submit with Mismatch' : 'Confirm Kits Received'}</span>
      </button>
    </form>
  );
}

// Stage 4: give one or more kits to a person. One OTP and one photo for all of them.
function GiveKit({ delivery, person, kits, ownDelivery, onOpenDelivery, onClose }) {
  const { sendBeneficiaryOtp, distributeKitToBeneficiary } = useApp();
  const [chosen, setChosen] = useState(() => (kits.length === 1 ? [kits[0].kitId] : []));
  const [sent, setSent] = useState(null);
  const [otp, setOtp] = useState('');
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const [otherVillage, setOtherVillage] = useState(false); // confirmed: use the kits of another village

  const sendOtp = async () => {
    setBusy(true);
    const result = await sendBeneficiaryOtp(delivery, person.id, otherVillage);
    if (result) setSent(result);
    setBusy(false);
  };
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    const saved = await distributeKitToBeneficiary(delivery, { beneficiaryId: person.id, kitIds: chosen, otp, photo });
    setBusy(false);
    if (saved) onClose();
  };

  // The kits would be saved under the wrong delivery, so ask first
  if (ownDelivery && !otherVillage) {
    return (
      <div className="space-y-3 rounded-xl border-2 border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900">
        <p className="flex items-center gap-2 font-extrabold"><AlertTriangle className="h-4 w-4 shrink-0 text-naam-amber" />{person.fullName} is from {person.villageName || 'an unknown village'}</p>
        <p className="text-[11px]">
          {ownDelivery.id} has {ownDelivery.kitSummary} for {ownDelivery.destinationName}. You are now giving kits of {delivery.id} ({delivery.destinationName}).
        </p>
        <button type="button" onClick={() => onOpenDelivery(ownDelivery.id)} className="btn-primary w-full py-2 text-xs">Open {ownDelivery.id} ({ownDelivery.destinationName})</button>
        <button type="button" onClick={() => setOtherVillage(true)} className="btn-secondary w-full py-2 text-[11px]">Give from {delivery.id} anyway</button>
        <button type="button" onClick={onClose} className="w-full text-[11px] font-bold text-slate-500 hover:text-slate-800">Back</button>
      </div>
    );
  }

  const toggle = (kitId) => setChosen((prev) => (prev.includes(kitId) ? prev.filter((x) => x !== kitId) : [...prev, kitId]));

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-naam-green/40 bg-white p-3.5 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-xs font-extrabold text-slate-900">{person.fullName}</h3>
          <p className="mt-0.5 text-[11px] text-slate-500">{person.mobile} • <span className="font-mono">{person.aadhaarMasked || 'Aadhaar not given'}</span></p>
        </div>
        <button type="button" onClick={onClose} className="text-[11px] font-bold text-slate-500 hover:text-slate-800">Back</button>
      </div>
      <fieldset className="space-y-1.5">
        <legend className={labelClass}>Kits to Give *</legend>
        {kits.map((k) => (
          <label key={k.kitId} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs">
            <input type="checkbox" checked={chosen.includes(k.kitId)} onChange={() => toggle(k.kitId)}
              className="h-4 w-4 rounded border-slate-300 text-naam-green focus:ring-naam-green" />
            <span className="flex-1 font-bold text-slate-900">{k.title}</span>
            <span className="text-[11px] text-slate-500">{k.received - k.given} left</span>
          </label>
        ))}
      </fieldset>
      <button type="button" onClick={sendOtp} disabled={busy || !chosen.length} className="btn-secondary w-full py-2 text-[11px]">
        <KeyRound className="h-3.5 w-3.5 text-purple-600" />
        <span>{sent ? 'Send OTP Again' : 'Send OTP'}</span>
      </button>
      {sent && (
        <>
          {sent.mock_otp && (
            <p className="rounded-lg border border-purple-200 bg-purple-50 p-2 text-center text-[11px] text-purple-800">
              Test mode, no SMS sent. OTP: <strong className="font-mono text-sm">{sent.mock_otp}</strong>
            </p>
          )}
          <div>
            <label htmlFor="beneficiary-otp" className={labelClass}>OTP from Beneficiary *</label>
            <input id="beneficiary-otp" type="text" inputMode="numeric" maxLength={4} pattern="\d{4}" required value={otp} autoComplete="off"
              onChange={(e) => setOtp(onlyDigits(e.target.value))} placeholder="0000"
              className="input-field text-center font-mono text-sm font-bold tracking-widest" />
          </div>
          <LiveCameraCapture label="Photo of Kit Delivery" title="NAAM - Kit delivered" value={photo} onCapture={setPhoto} demoCoords={delivery.destinationCoords} />
          <button type="submit" disabled={!photo || busy || !chosen.length} className="btn-primary w-full py-2.5 text-xs">
            <Package className="h-3.5 w-3.5" />
            <span>{busy ? 'Saving...' : chosen.length > 1 ? `Give ${chosen.length} Kits` : 'Give Kit'}</span>
          </button>
        </>
      )}
    </form>
  );
}

// Kits already given from this delivery
function GivenList({ records }) {
  const list = useList(records, (r) => `${r.beneficiaryName} ${r.beneficiaryMobile} ${r.serializedKitId} ${r.kitTitle}`, { size: 5 });
  return (
    <div className="rounded-xl border border-naam-border bg-white p-3.5 shadow-sm">
      <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Kits Given ({records.length})</h4>
      {records.length > 0 && <SearchBox list={list} placeholder="Search name, mobile, kit ID" label="Search kits given" className="mt-2" />}
      {list.found.length === 0 && <p className="mt-2 text-xs text-slate-400">{records.length ? 'Nothing matches your search.' : 'No kits given yet.'}</p>}
      <div className="mt-2.5 space-y-2">
        {list.shown.map((rec) => (
          <div key={rec.id} className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs">
            <AuthImage src={rec.selfiePhotoUrl} alt={`Kit given to ${rec.beneficiaryName}`} className="h-11 w-11 shrink-0 rounded-lg object-cover" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold text-slate-900">{rec.beneficiaryName}</p>
              <p className="font-mono text-[10px] font-bold text-naam-green">{rec.serializedKitId}</p>
              <p className="text-[10px] text-slate-500">{formatDateTime(rec.distributedAt)}</p>
            </div>
          </div>
        ))}
      </div>
      <Pager list={list} compact />
    </div>
  );
}

// People who can still get a kit. It stays mounted while a kit is given, so the search and the page are kept.
function PeopleList({ people, kitsFor, onSelect }) {
  const list = useList(people, (b) => `${b.fullName} ${b.mobile} ${b.aadhaarMasked} ${b.villageName} ${b.taluka} ${b.district} ${b.pincode}`, { size: 8 });
  return (
    <div data-list className="scroll-mt-20 rounded-xl border border-naam-border bg-white p-3.5 shadow-sm">
      <h3 className="text-xs font-extrabold text-slate-900">Select Beneficiary ({people.length} waiting)</h3>
      <SearchBox list={list} placeholder="Search name, mobile or village" label="Search beneficiaries" className="mt-2" />
      <div className="mt-2 space-y-1.5">
        {list.found.length === 0 && <p className="py-4 text-center text-xs text-slate-400">No beneficiaries found.</p>}
        {list.shown.map((b) => (
          <button key={b.id} type="button" onClick={() => onSelect(b.id)}
            className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-left text-xs hover:border-naam-green hover:bg-emerald-50">
            <span>
              <span className="block font-bold text-slate-900">{b.fullName}</span>
              <span className="block text-[11px] text-slate-500">{b.mobile} • {b.villageName}</span>
              <span className="block text-[11px] text-naam-green">Can get: {kitsFor(b).map((k) => k.title).join(', ')}</span>
            </span>
            <span className="shrink-0 text-[11px] font-bold text-naam-green">Give Kit</span>
          </button>
        ))}
      </div>
      <Pager list={list} compact />
    </div>
  );
}

function BeneficiaryTab({ delivery, onOpenDelivery, onGiving }) {
  const { deliveries, beneficiaries, beneficiaryDistributions } = useApp();
  const [personId, setPersonId] = useState('');
  useEffect(() => {
    onGiving(Boolean(personId));
    return () => onGiving(false);
  }, [personId, onGiving]);

  const stage3 = delivery.verification.stage3Handover;
  if (!stage3.verified || stage3.hasMismatch) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
        <div className="flex items-center gap-2 font-bold"><Lock className="h-4 w-4 text-naam-amber" /><span>Locked</span></div>
        <p className="mt-1 text-[11px] text-amber-800">
          {stage3.hasMismatch ? 'An admin must check the quantity mismatch first.' : 'Receive the kits from the driver first.'}
        </p>
      </div>
    );
  }

  const records = beneficiaryDistributions.filter((r) => r.deliveryId === delivery.id);
  const kitsLeft = delivery.kits.filter((k) => k.received > k.given);
  const locked = delivery.verification.stage5AdminAudit.locked;
  // One person can get only one kit from the same batch
  const taken = new Set(beneficiaryDistributions.map((r) => `${r.beneficiaryId}-${r.kitId}`));
  const kitsFor = (b) => kitsLeft.filter((k) => !taken.has(`${b.id}-${k.kitId}`));
  // People of this delivery's village come first
  const isLocal = (b) => b.villageId === delivery.villageId;
  const waiting = beneficiaries.filter((b) => kitsFor(b).length > 0).sort((a, b) => isLocal(b) - isLocal(a));
  // The delivery that came for this person's own village, if it still has a kit for them
  const ownDeliveryOf = (b) => (isLocal(b) ? null : newestFirst(deliveries).find((d) => d.villageId === b.villageId
    && d.status === DELIVERY_STATUSES.RECEIVED && d.kits.some((k) => k.received > k.given && !taken.has(`${b.id}-${k.kitId}`))));
  const person = waiting.find((b) => b.id === personId);

  return (
    <div className="space-y-3.5">
      <div className="space-y-1 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs font-bold text-naam-green">
        <p>Kits Left in {delivery.id} ({delivery.destinationName})</p>
        {delivery.kits.map((k) => (
          <p key={k.kitId} className="flex justify-between gap-2 font-semibold text-slate-700">
            <span>{k.title}</span>
            <span>{k.received - k.given} of {k.received}</span>
          </p>
        ))}
      </div>

      {locked || !kitsLeft.length ? (
        <p className="rounded-xl border border-naam-border bg-white p-4 text-center text-xs text-slate-600">
          {locked ? 'This delivery is locked by the admin.' : 'All kits are given.'}
        </p>
      ) : (
        <>
          {person && <GiveKit key={person.id} delivery={delivery} person={person} kits={kitsFor(person)} ownDelivery={ownDeliveryOf(person)} onOpenDelivery={onOpenDelivery} onClose={() => setPersonId('')} />}
          <div className={person ? 'hidden' : ''}><PeopleList people={waiting} kitsFor={kitsFor} onSelect={setPersonId} /></div>
        </>
      )}

      <GivenList records={records} />
    </div>
  );
}

const hasKitsToGive = (d) => d?.status === DELIVERY_STATUSES.RECEIVED && d.kits.some((k) => k.received > k.given);
// Opens the delivery that needs work first: arrived, on the way, not started, then the kits received last
function firstDelivery(deliveries) {
  const oldestFirst = [...deliveries].sort((a, b) => a.assignId - b.assignId);
  return firstOpenStop(oldestFirst) || oldestFirst.find((d) => d.status === DELIVERY_STATUSES.FLAGGED)
    || newestFirst(deliveries).find(hasKitsToGive) || deliveries[0];
}

export default function FieldExecutiveMobileView() {
  const { deliveries } = useApp();
  const [tab, setTab] = useState(() => (hasKitsToGive(firstDelivery(deliveries)) ? 'give' : 'receive'));
  const [giving, setGiving] = useState(false); // the form for one person is open
  const [selectedId, setSelectedId] = useState('');

  const firstId = useMemo(() => firstDelivery(deliveries)?.id || '', [deliveries]);
  useEffect(() => {
    if (!deliveries.some((d) => d.id === selectedId)) setSelectedId(firstId);
  }, [deliveries, selectedId, firstId]);
  const openToReceive = useCallback((id) => { setSelectedId(id); setTab('receive'); }, []);
  // While kits are given, only an arrived vehicle opens by itself, because its OTP is needed now
  const openNext = useCallback((id) => {
    if (tab === 'receive' || deliveries.find((d) => d.id === id)?.status === DELIVERY_STATUSES.ARRIVED) openToReceive(id);
  }, [tab, deliveries, openToReceive]);
  // While the form for one person is open, only the message is shown, so nothing typed is lost
  useOpenNextStop(deliveries, selectedId, openNext, { paused: giving });
  const selectDelivery = (id) => {
    setSelectedId(id);
    setTab(hasKitsToGive(deliveries.find((d) => d.id === id)) ? 'give' : 'receive');
  };
  const delivery = deliveries.find((d) => d.id === selectedId);

  return (
    <div className="field-page mx-auto flex min-h-[640px] max-w-md flex-col overflow-hidden rounded-2xl border border-naam-border bg-slate-50 shadow-elevated">
      <header className="shrink-0 bg-naam-green px-4 pb-3 pt-4 text-white">
        <div className="flex items-center justify-between gap-2">
          <NaamLogo size="xs" variant="dark" showText />
          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-purple-600 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white shadow-sm">
            <ClipboardCheck className="h-3 w-3" />
            NM Coordinator
          </span>
        </div>
        <label htmlFor="fe-delivery-select" className="mb-1 mt-3 block text-[10px] font-bold uppercase tracking-wider text-emerald-200/90">
          Select Delivery ({deliveries.length})
        </label>
        <Select id="fe-delivery-select" value={selectedId} onChange={(e) => selectDelivery(e.target.value)}
          className="w-full rounded-xl border border-white/20 bg-naam-green-dark/80 px-3 py-2 text-xs font-semibold text-white focus:border-amber-300 focus:outline-none">
          {deliveries.map((d) => (
            <option key={d.id} value={d.id} className="text-slate-900">{d.id} • {d.destinationName} ({d.kitSummary}) [{d.status}]</option>
          ))}
        </Select>
        {delivery && !delivery.verification.stage3Handover.verified && (
          <div className="mt-2 rounded-xl bg-white p-3 text-xs text-slate-900">
            <p className="flex justify-between gap-2 font-extrabold text-naam-green">
              <span>Kits You Will Pick Up</span>
              <span>{delivery.dispatchedQty} in total</span>
            </p>
            <ul className="mt-1.5 divide-y divide-slate-100">
              {delivery.kits.map((k) => (
                <li key={k.kitId} className="flex items-center justify-between gap-2 py-1.5">
                  <span className="min-w-0">
                    <span className="block font-bold">{k.title}</span>
                    <span className="block font-mono text-[10px] text-slate-500">{k.batchCode}</span>
                    {k.description && <span className="block text-[11px] text-slate-500">{k.description}</span>}
                  </span>
                  <strong className="shrink-0 text-base">{k.quantity}</strong>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl bg-naam-green-dark/85 p-1">
          {[['receive', 'Receive Kits', ClipboardCheck], ['give', 'Give Kits', Users]].map(([id, label, Icon]) => (
            <button key={id} type="button" onClick={() => setTab(id)}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-bold transition-all ${
                tab === id ? 'bg-white text-naam-green shadow-sm' : 'text-emerald-100 hover:bg-white/10'}`}>
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </header>

      <div className="flex-1 space-y-3.5 p-3.5">
        <ArrivedStops deliveries={deliveries} selectedId={tab === 'receive' ? selectedId : ''} onOpen={openToReceive}
          text={(d) => `Open it and enter the OTP from driver ${d.driverName}.`} />
        {!delivery ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
            No deliveries are assigned to you yet.
          </div>
        ) : (
          <>
            <section className="rounded-xl border border-naam-border bg-white p-3.5 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-extrabold text-slate-900">{delivery.id}</p>
                  <p className="mt-0.5 text-[11px] font-semibold text-slate-600">From: {delivery.sourceName}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] font-bold text-naam-green">
                    <MapPin className="h-3 w-3 shrink-0" />
                    {delivery.destinationName}
                  </p>
                </div>
                <StatusBadge status={delivery.status} compact />
              </div>
              <p className="mt-2.5 rounded-lg bg-slate-50 p-2 text-[11px] text-slate-600">
                {delivery.truckReg} • {delivery.driverName} • Seal <span className="font-mono">{delivery.sealNumber}</span>
              </p>
            </section>
            {tab === 'receive'
              ? <ReceiveKits key={delivery.id} delivery={delivery} onDone={() => setTab('give')} />
              : <BeneficiaryTab key={delivery.id} delivery={delivery} onOpenDelivery={setSelectedId} onGiving={setGiving} />}
          </>
        )}
      </div>
    </div>
  );
}
