import React, { useState } from 'react';
import { CheckCircle2, Plus } from 'lucide-react';
import { Pager, SearchBox, useList } from './ListTools';
import Select from './Select';
import { Modal } from './Modal';
import RowActions from './RowActions';
import { StatusBadge } from './StatusBadge';

// One numbered part of a big form. Without a title it adds nothing.
function FormPart({ title, number, children }) {
  if (!title) return children;
  return (
    <section className="min-w-0 rounded-xl border border-naam-border bg-slate-50/60 p-4">
      <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-900">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-naam-green text-xs text-white">{number}</span>
        {title}
      </h3>
      {children}
    </section>
  );
}

// A searchable table with pages and an add / edit form. Used by every simple list screen.
// fields:  [{ name, label, type, options: [{ value, label }], required, hint, fill, ...input props }]
//          fill: optional (new value, form) => values for other boxes, such as the address of the selected village
//          below: optional (form, change) => content below the box. options can also be (form) => list, or null for a normal box
// columns: [{ label, render(row) }]
// path: the list in the backend, used to activate, deactivate and delete. offRows are the deactivated records.
// check: optional (form) => what is still missing, or ''
// parts: optional [{ title, fields: [names], after: (form) => content below the boxes }], for a wide form with numbered parts
// wide: a field over the full width of the form
// moreButtons: optional buttons or filters next to the Add button. filterKey: value of such a filter, a new one opens page 1
export default function CrudPanel({ title, subtitle, itemName, rows, offRows = [], path, columns, fields, search, toForm, onAdd, onUpdate, parts, check, moreButtons, filterKey = '', readOnly = false }) {
  const [editing, setEditing] = useState(null); // null = closed, {} = new, row = edit
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false); // Save was pressed, so show what is missing

  const [showOff, setShowOff] = useState(false);

  const isNew = !editing?.id;
  const missing = check?.(form) || '';
  const hasStatus = columns.some((c) => c.label === 'Status');
  const list = useList(showOff ? [...rows, ...offRows] : rows, search, { filterKey: `${showOff} ${filterKey}` });

  const change = (values) => setForm((prev) => ({ ...prev, ...values }));

  const open = (row) => {
    const values = row ? toForm(row) : {};
    setForm(Object.fromEntries(fields.map((f) => [f.name, values[f.name] ?? f.initial ?? ''])));
    setTried(false);
    setEditing(row || {});
  };

  const submit = async (event) => {
    event.preventDefault();
    setTried(true);
    if (missing) return;
    setSaving(true);
    const saved = await (isNew ? onAdd(form) : onUpdate(editing.id, form));
    setSaving(false);
    if (saved && isNew) list.setPage(1); // the new record is the first one
    if (saved) setEditing(null); // stays open when the server reports a mistake
  };

  return (
    <section data-list className="card-surface scroll-mt-20 overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-naam-border bg-slate-50/70 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-sm font-bold text-slate-900 sm:text-base">{title} ({list.found.length})</h2>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <SearchBox list={list} label={`Search ${title}`} />
          {offRows.length > 0 && (
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
              <input type="checkbox" checked={showOff} onChange={(e) => setShowOff(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-naam-green focus:ring-naam-green" />
              Show inactive ({offRows.length})
            </label>
          )}
          {!readOnly && moreButtons}
          {!readOnly && (
            <button type="button" onClick={() => open(null)} className="btn-primary text-xs sm:text-sm">
              <Plus className="h-4 w-4" />
              <span>Add {itemName}</span>
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="stack-table w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-naam-border bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {columns.map((c) => <th key={c.label} className="px-5 py-3">{c.label}</th>)}
              {!readOnly && <th className="px-5 py-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-naam-border">
            {list.found.length === 0 && (
              <tr>
                <td colSpan={columns.length + 1} className="px-5 py-10 text-center text-sm text-slate-500">No records found.</td>
              </tr>
            )}
            {list.shown.map((row) => (
              <tr key={row.id} className={row.active === false ? 'bg-slate-100/80 opacity-75' : 'hover:bg-slate-50/70'}>
                {columns.map((c) => <td key={c.label} data-label={c.label} className="px-5 py-3.5 text-xs text-slate-700">{c.render(row)}</td>)}
                {!readOnly && (
                  <td className="px-5 py-3.5 text-right">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      {row.active === false && !hasStatus && <StatusBadge status="Inactive" />}
                      <RowActions path={path} row={row} itemName={itemName} name={row.regNumber || row.fullName || row.name} onEdit={() => open(row)}
                        details={[...columns.map((c) => [c.label, c.render(row)]), ...(hasStatus ? [] : [['Status', <StatusBadge key="status" status={row.active === false ? 'Inactive' : 'Active'} />]])]} />
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager list={list} />

      <Modal isOpen={Boolean(editing)} onClose={() => setEditing(null)} title={`${isNew ? 'Add' : 'Edit'} ${itemName}`} size={parts ? '2xl' : 'lg'}>
        <form onSubmit={submit} className="space-y-4">
          <div className={parts ? 'grid grid-cols-1 gap-4 lg:grid-cols-2' : ''}>
            {(parts || [{}]).map((part, index) => (
              <FormPart key={part.title || 'all'} title={part.title} number={index + 1}>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {fields.filter((f) => !part.fields || part.fields.includes(f.name)).map(({ name, label, options, required, requiredOnAdd, hint, initial, fill, below, wide, ...input }) => {
                    const must = Boolean(required || (requiredOnAdd && isNew));
                    const choices = typeof options === 'function' ? options(form) : options;
                    const common = {
                      id: `field-${name}`,
                      required: must,
                      value: form[name] ?? '',
                      onChange: ({ target: { value } }) => setForm((prev) => ({ ...prev, [name]: value, ...fill?.(value, prev) })),
                      className: 'input-field',
                    };
                    return (
                      <div key={name} className={wide ? 'sm:col-span-2' : ''}>
                        <label htmlFor={common.id} className="mb-1 block text-xs font-semibold text-slate-700">{label}{must && ' *'}</label>
                        {choices ? (
                          <Select {...common}>
                            <option value="">Select</option>
                            {choices.map((o) => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
                          </Select>
                        ) : (
                          <input type="text" {...input} {...common} />
                        )}
                        {below?.(form, change)}
                        {hint && <p className="mt-1 text-[11px] text-slate-500">{hint}</p>}
                      </div>
                    );
                  })}
                </div>
                {part.after?.(form)}
              </FormPart>
            ))}
          </div>
          {tried && missing && <p role="alert" className="text-sm font-semibold text-red-600">{missing}</p>}
          <div className="flex items-center justify-end gap-2.5 border-t border-naam-border pt-4">
            <button type="button" onClick={() => setEditing(null)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">
              <CheckCircle2 className="h-4 w-4" />
              <span>{saving ? 'Saving...' : 'Save'}</span>
            </button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
