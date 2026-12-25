import React, { useState } from 'react';
import { ChevronDown, MapPin, Package } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Pager, SearchBox, deliveryText, useList } from '../common/ListTools';
import { formatDateTime } from '../../utils/geoAndFormat';
import AuthImage from '../common/AuthImage';
import KitLines from '../common/KitLines';
import { StatusBadge } from '../common/StatusBadge';

function Detail({ label, children }) {
  return (
    <div>
      <dt className="text-[11px] text-slate-500">{label}</dt>
      <dd className="font-semibold text-slate-900">{children || '—'}</dd>
    </div>
  );
}

function FullDetails({ delivery: d, people }) {
  const list = useList(people, (p) => `${p.beneficiaryName} ${p.beneficiaryMobile} ${p.kitTitle} ${p.serializedKitId}`, { size: 5 });
  const { stage1Dispatch, stage2GpsArrival, stage3Handover, stage5AdminAudit } = d.verification;
  return (
    <div className="space-y-4 border-t border-naam-border p-4 text-xs">
      <KitLines kits={d.kits} />
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Detail label="From">{d.sourceName}</Detail>
        <Detail label="Village">{d.destinationName}</Detail>
        <Detail label="Trip Date">{d.dispatchDate}</Detail>
        <Detail label="Vehicle">{d.truckReg}</Detail>
        <Detail label="Driver">{d.driverName}</Detail>
        <Detail label="Seal Number">{d.sealNumber}</Detail>
        <Detail label="Truck Started">{formatDateTime(stage1Dispatch.timestamp)}</Detail>
        <Detail label="Truck Arrived">{formatDateTime(stage2GpsArrival.timestamp)}</Detail>
        <Detail label="Kits Received">{formatDateTime(stage3Handover.timestamp)}</Detail>
        <Detail label="Your Remarks">{stage3Handover.remarks}</Detail>
        {stage3Handover.resolutionNotes && <Detail label="Admin's Note">{stage3Handover.resolutionNotes}</Detail>}
        <Detail label="Final Approval">{stage5AdminAudit.locked ? `Approved ${formatDateTime(stage5AdminAudit.approvedAt)}` : 'Not approved yet'}</Detail>
      </dl>
      <div className="grid gap-3 sm:grid-cols-2">
        {[['Photo When Received', stage3Handover.podPhotoUrl], ['Loading Photo at Godown', stage1Dispatch.loadingPhotoUrl]]
          .filter(([, photo]) => photo).map(([label, photo]) => (
            <figure key={label}>
              <figcaption className="mb-1 text-[11px] font-bold text-slate-600">{label}</figcaption>
              <AuthImage src={photo} alt={label} className="h-48 w-full rounded-lg border border-slate-200 object-contain" />
            </figure>
          ))}
      </div>
      <div data-list className="scroll-mt-20">
        <h4 className="font-bold text-slate-900">Given To ({people.length})</h4>
        {people.length > 0 && <SearchBox list={list} placeholder="Search name, mobile, kit..." label="Search people" className="mt-1.5 w-full sm:w-72" />}
        {list.found.length === 0 ? <p className="mt-1 text-slate-500">{people.length ? 'Nothing matches your search.' : 'No kits given yet.'}</p> : (
          <ul className="mt-1.5 divide-y divide-slate-100 rounded-lg border border-slate-200 px-3">
            {list.shown.map((p) => (
              <li key={p.id} className="flex justify-between gap-3 py-2">
                <span><strong className="block text-slate-900">{p.beneficiaryName}</strong>{p.kitTitle}</span>
                <span className="text-right text-[11px] text-slate-500">{formatDateTime(p.distributedAt)}</span>
              </li>
            ))}
          </ul>
        )}
        <Pager list={list} compact />
      </div>
    </div>
  );
}

// Every delivery that this NM Coordinator has received. The server sends only their own.
export default function ReceivedHistoryView() {
  const { deliveries, beneficiaryDistributions } = useApp();
  const [openId, setOpenId] = useState('');

  const received = deliveries
    .filter((d) => d.verification.stage3Handover.verified)
    .sort((a, b) => new Date(b.verification.stage3Handover.timestamp) - new Date(a.verification.stage3Handover.timestamp));
  const list = useList(received, deliveryText);
  const total = received.reduce((sum, d) => sum + d.receivedQty, 0);

  return (
    <div data-list className="mx-auto max-w-4xl scroll-mt-20 space-y-4">
      <section className="card-surface flex flex-wrap items-center justify-between gap-3 p-4">
        <p className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
          <Package className="h-4 w-4 text-naam-green" />
          {received.length} {received.length === 1 ? 'delivery' : 'deliveries'} • {total} kits received
        </p>
        <SearchBox list={list} placeholder="Search kit, village, driver..." label="Search history" className="w-full sm:w-72" />
      </section>

      {list.found.length === 0 && (
        <p className="card-surface p-8 text-center text-xs text-slate-500">
          {received.length ? 'Nothing matches your search.' : 'No kits received yet. A delivery shows here after you receive it.'}
        </p>
      )}
      {list.shown.map((d) => (
        <article key={d.id} className="card-surface overflow-hidden">
          <button type="button" aria-expanded={openId === d.id} onClick={() => setOpenId(openId === d.id ? '' : d.id)}
            className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-2 p-4 text-left sm:flex-nowrap text-xs hover:bg-slate-50">
            <span className="w-full min-w-0 space-y-1 sm:w-auto">
              <span className="block text-[11px] text-slate-500"><span className="font-mono font-bold">{d.id}</span> • {formatDateTime(d.verification.stage3Handover.timestamp)}</span>
              <span className="block text-sm font-extrabold text-slate-900">{d.kits.map((k) => `${k.received} ${k.title}`).join(' + ')}</span>
              <span className="flex items-center gap-1 font-semibold text-naam-green"><MapPin className="h-3 w-3 shrink-0" />{d.destinationName}</span>
            </span>
            <span className="flex w-full shrink-0 items-center justify-between gap-2 sm:w-auto">
              <StatusBadge status={d.status} compact />
              <ChevronDown className={`h-4 w-4 text-slate-400 ${openId === d.id ? 'rotate-180' : ''}`} />
            </span>
          </button>
          {openId === d.id && <FullDetails delivery={d} people={beneficiaryDistributions.filter((p) => p.deliveryId === d.id)} />}
        </article>
      ))}
      <Pager list={list} className="rounded-xl border" />
    </div>
  );
}
