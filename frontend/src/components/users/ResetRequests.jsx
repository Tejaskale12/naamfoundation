import React, { useState } from 'react';
import { KeyRound, Phone, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatDateTime } from '../../utils/geoAndFormat';
import { ConfirmDialog, Modal } from '../common/Modal';
import { IconButton } from '../common/RowActions';
import { StatusBadge } from '../common/StatusBadge';

const timeOf = (date) => new Date(date).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

// People who tapped "Forgot password" on the login page. Hidden when nobody asked.
export default function ResetRequests() {
  const { resetRequests, makeResetCode, removeResetRequest } = useApp();
  const [made, setMade] = useState(null); // { person, code, until }: the code is shown only this one time
  const [toRemove, setToRemove] = useState(null);
  const [busy, setBusy] = useState(false);

  const make = async (person) => {
    setBusy(true);
    const result = await makeResetCode(person);
    setBusy(false);
    if (result) setMade({ person, code: result.code, until: result.expires_at });
  };

  return (
    <>
      {resetRequests.length > 0 && (
        <section className="card-surface overflow-hidden border-amber-300">
          <div className="border-b border-amber-200 bg-amber-50 p-4 sm:p-5">
            <h2 className="text-sm font-bold text-slate-900 sm:text-base">Forgot Password Requests ({resetRequests.length})</h2>
            <p className="text-xs text-slate-600">Make a code, then call the person on the number shown here and tell them the code.</p>
          </div>
          <ul className="divide-y divide-naam-border">
            {resetRequests.map((person) => (
              <li key={person.id} className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold text-slate-900">{person.fullName}</p>
                    <StatusBadge status={person.role} />
                  </div>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
                    <a href={`tel:+91${person.mobile}`} className="inline-flex items-center gap-1 font-semibold text-naam-green hover:underline"><Phone className="h-3 w-3" />{person.mobile}</a>
                    <span>Asked {formatDateTime(person.requestedAt)}</span>
                    {person.codeUntil && <span className="font-semibold text-amber-700">Code works until {timeOf(person.codeUntil)}</span>}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" disabled={busy} onClick={() => make(person)} className="btn-primary min-h-[40px] px-3 py-1.5 text-xs sm:min-h-0">
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>{person.codeUntil ? 'Make New Code' : 'Make Code'}</span>
                  </button>
                  <IconButton icon={Trash2} tone="red" label="Remove Request" onClick={() => setToRemove(person)} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Modal isOpen={Boolean(made)} onClose={() => setMade(null)} title="Password Code" subtitle={made?.person.fullName} size="sm"
        footer={<button type="button" onClick={() => setMade(null)} className="btn-primary">Done</button>}>
        {made && (
          <div className="space-y-3 text-sm text-slate-600">
            <p className="rounded-xl border border-emerald-200 bg-naam-green-soft py-4 text-center font-mono text-3xl font-extrabold tracking-[0.3em] text-naam-green">{made.code}</p>
            <p>Call <strong className="text-slate-900">{made.person.fullName}</strong> on <a href={`tel:+91${made.person.mobile}`} className="font-bold text-naam-green underline">{made.person.mobile}</a> and tell them this code. It works once, until {timeOf(made.until)}.</p>
            <p className="font-semibold text-red-600">Do not give it to anyone who calls from another number. The code is not shown again.</p>
          </div>
        )}
      </Modal>

      <ConfirmDialog isOpen={Boolean(toRemove)} onClose={() => setToRemove(null)} onConfirm={() => removeResetRequest(toRemove)} title="Remove This Request?" confirmLabel="Remove" danger>
        <p>Do this when <strong className="text-slate-900">{toRemove?.fullName}</strong> did not ask for a new password. The account and password stay the same.</p>
      </ConfirmDialog>
    </>
  );
}
