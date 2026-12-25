import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Edit3, Eye, Power, PowerOff, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ConfirmDialog, Modal } from './Modal';

const TONES = {
  plain: 'border-naam-border bg-white text-slate-600 enabled:hover:bg-slate-50 enabled:hover:text-naam-green',
  green: 'border-emerald-200 bg-emerald-50 text-naam-green enabled:hover:bg-naam-green enabled:hover:text-white',
  amber: 'border-amber-200 bg-amber-50 text-amber-700 enabled:hover:bg-amber-600 enabled:hover:text-white',
  red: 'border-red-200 bg-red-50 text-red-600 enabled:hover:bg-red-600 enabled:hover:text-white',
  alert: 'border-red-600 bg-red-600 text-white enabled:hover:bg-red-700',
};

// A button with only a picture. The label is shown when the mouse is on it, and is read aloud by screen readers.
export function IconButton({ icon: Icon, label, tone = 'plain', ...props }) {
  return (
    <button type="button" title={label} aria-label={label} {...props}
      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition-colors focus:outline-none focus:ring-2 focus:ring-naam-green/30 disabled:cursor-not-allowed disabled:opacity-40 sm:h-8 sm:w-8 ${TONES[tone]}`}>
      <Icon className="h-4 w-4" />
    </button>
  );
}

// View, Edit, Activate / Deactivate and Delete for one record. The same buttons on every admin list.
// path:    the list in the backend, for example 'villages'
// name:    what the user reads in the questions, for example "Rihe"
// details: [[label, value]] shown by View
// onEdit:  opens the edit form. locked: a reason why this record cannot be edited, switched or deleted by this user
export default function RowActions({ path, row, itemName, name, details, onEdit, editLocked = '', locked = '', offNote = 'It cannot be selected any more.' }) {
  const { currentUser, toggleActive, deleteRecord } = useApp();
  const [open, setOpen] = useState(''); // 'view', 'deactivate' or 'delete'
  const close = () => setOpen('');
  const isActive = row.active !== false;
  const what = itemName.toLowerCase();

  return (
    <div className="inline-flex flex-wrap items-center justify-end gap-1.5 text-left sm:flex-nowrap">
      <IconButton icon={Eye} label="View" onClick={() => setOpen('view')} />
      <IconButton icon={Edit3} label={editLocked || 'Edit'} disabled={Boolean(editLocked)} onClick={onEdit} />
      {currentUser.isSuperAdmin && (
        <>
          {isActive
            ? <IconButton icon={PowerOff} tone="amber" label={locked || 'Deactivate'} disabled={Boolean(locked)} onClick={() => setOpen('deactivate')} />
            : <IconButton icon={Power} tone="green" label="Activate" onClick={() => toggleActive(path, row)} />}
          <IconButton icon={Trash2} tone="red" label={locked || 'Delete'} disabled={Boolean(locked)} onClick={() => setOpen('delete')} />
        </>
      )}

      {/* Outside the list, because an inactive row is half transparent and would make the window transparent too */}
      {open && createPortal(<>
      <Modal isOpen={open === 'view'} onClose={close} title={`${itemName} Details`} subtitle={name} size="lg"
        footer={<button type="button" onClick={close} className="btn-secondary">Close</button>}>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3.5 sm:grid-cols-2">
          {details.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{label}</dt>
              <dd className="mt-0.5 text-sm text-slate-900 [overflow-wrap:anywhere]">{value === '' || value == null ? '—' : value}</dd>
            </div>
          ))}
        </dl>
      </Modal>

      <ConfirmDialog isOpen={open === 'deactivate'} onClose={close} onConfirm={() => toggleActive(path, row)}
        title={`Deactivate This ${itemName}?`} confirmLabel="Deactivate" danger>
        <p><strong className="text-slate-900">{name}</strong></p>
        <p>{offNote} Old records stay, and you can activate it again.</p>
      </ConfirmDialog>

      <ConfirmDialog isOpen={open === 'delete'} onClose={close} onConfirm={() => deleteRecord(path, row)}
        title={`Delete This ${itemName}?`} confirmLabel="Delete" danger>
        <p><strong className="text-slate-900">{name}</strong></p>
        <p>This {what} is erased for ever and cannot be brought back.</p>
        <p>If it was already used, for example in a trip, it cannot be deleted. Deactivate it instead.</p>
      </ConfirmDialog>
      </>, document.body)}
    </div>
  );
}
