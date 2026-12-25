import React, { useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import Select from './Select';

const lower = (value) => String(value ?? '').toLowerCase();

// 1. Records with exactly the typed text, also in the middle of a word: "shin" finds Shinde.
// 2. If there are none: the typed words in any order, each at the start of a word ("Shinde Ramesh" finds Ramesh Shinde),
//    or a number typed with spaces ("MH 12 AB 1234", "98230 10001").
// A word is not searched in the middle of numbers here, or "Person 40" would show everybody with 40 in the mobile number.
export function findRows(rows, textOf, query) {
  const words = lower(query).split(/\s+/).filter(Boolean);
  if (!words.length) return rows;
  const texts = rows.map((row) => lower(textOf(row)).replace(/\s+/g, ' '));
  const exact = rows.filter((_, i) => texts[i].includes(words.join(' ')));
  if (exact.length || words.length === 1) return exact;
  return rows.filter((_, i) => {
    const parts = texts[i].split(' ');
    return parts.some((part) => part.includes(words.join('')))
      || words.every((word) => parts.some((part) => part.replace(/^[^\p{L}\p{N}]+/u, '').startsWith(word)));
  });
}

// Search and pages for any list on the screen.
// rows: the records, already filtered by the dropdowns of the screen.
// textOf(row): all text of a record that can be searched.
// filterKey: the values of the dropdowns. When it changes, the list goes back to page 1.
// When only the records change (live refresh), the user stays on the same page.
export function useList(rows, textOf, { size: firstSize = 10, filterKey = '' } = {}) {
  const [query, setQueryText] = useState('');
  const [size, setSizeValue] = useState(firstSize);
  const [wanted, setPage] = useState(1);
  const [lastKey, setLastKey] = useState(filterKey);
  if (lastKey !== filterKey) {
    setLastKey(filterKey);
    setPage(1);
  }

  const found = findRows(rows, textOf, query);
  const pages = Math.max(1, Math.ceil(found.length / size));
  const page = Math.min(wanted, pages); // the last page can disappear when records change
  const start = (page - 1) * size;

  return {
    query, found, page, pages, size, start, total: rows.length,
    sizes: [firstSize, firstSize * 2, firstSize * 5],
    shown: found.slice(start, start + size),
    setPage,
    setQuery: (text) => { setQueryText(text); setPage(1); },
    setSize: (value) => { setSizeValue(value); setPage(1); },
    // Opens the page that holds this record
    showRow: (isRow) => {
      const index = found.findIndex(isRow);
      if (index >= 0) setPage(Math.floor(index / size) + 1);
    },
  };
}

// Everything about a delivery that an admin may search for
export const deliveryText = (d) => [
  d.id, `Trip ${d.tripId}`, d.status, d.dispatchDate, d.sourceName, d.destinationName, d.truckReg, d.driverName, d.coordinatorName, d.sealNumber,
  d.cancelReason, d.verification?.stage5AdminAudit?.certificateId, ...d.kits.flatMap((k) => [k.title, k.batchCode]),
].join(' ');

export function SearchBox({ list, placeholder = 'Search...', label, className = 'min-w-[220px] flex-1 sm:flex-initial' }) {
  const input = useRef(null);
  return (
    <div className={`relative ${className}`}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input
        ref={input}
        type="text"
        enterKeyHint="search"
        autoComplete="off"
        value={list.query}
        onChange={(e) => list.setQuery(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="input-field py-2 pl-9 pr-8 text-xs sm:text-sm"
      />
      {list.query && (
        <button type="button" aria-label="Clear search" onClick={() => { list.setQuery(''); input.current.focus(); }}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

// 1 … 4 5 6 … 20
function pageNumbers(page, pages) {
  const numbers = [...new Set([1, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  return numbers.flatMap((n, i) => (i && n - numbers[i - 1] > 1 ? [`gap-${n}`, n] : [n]));
}

// compact: for small lists inside a card, a drawer or the phone screens
export function Pager({ list, compact = false, className = '' }) {
  const bar = useRef(null);
  const numbers = useMemo(() => pageNumbers(list.page, list.pages), [list.page, list.pages]);
  if (!list.found.length) return null;

  const go = (page) => {
    list.setPage(page);
    // On a long page the start of the list is above the screen, so bring it back
    const top = bar.current.closest('[data-list]');
    if (top && top.getBoundingClientRect().top < 0) top.scrollIntoView({ block: 'start' });
  };
  const button = 'inline-flex h-8 min-w-[2rem] items-center justify-center gap-1 rounded-lg border px-2 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40';
  const plain = 'border-naam-border bg-white text-slate-700 enabled:hover:bg-slate-50 enabled:hover:text-naam-green';

  return (
    <nav ref={bar} aria-label="Pages" className={`flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 ${compact ? 'pt-2.5' : 'border-t border-naam-border bg-slate-50/70 px-4 py-3 sm:px-5'} ${className}`}>
      <div className="flex flex-wrap items-center gap-3">
        <p role="status" className={compact ? 'text-[11px]' : ''}>
          {list.start + 1}–{list.start + list.shown.length} of <strong className="text-slate-900">{list.found.length}</strong>
          {list.found.length < list.total && ` (${list.total} in all)`}
        </p>
        {!compact && (
          <label className="flex items-center gap-1.5">
            <span>Rows</span>
            <Select value={list.size} onChange={(e) => list.setSize(Number(e.target.value))} className="w-auto rounded-lg border border-naam-border bg-white py-1 pl-2 pr-6 text-xs font-semibold">
              {list.sizes.map((n) => <option key={n} value={n}>{n}</option>)}
            </Select>
          </label>
        )}
      </div>
      <div className="flex items-center gap-1">
        <button type="button" aria-label="Previous page" disabled={list.page === 1} onClick={() => go(list.page - 1)} className={`${button} ${plain}`}>
          <ChevronLeft className="h-3.5 w-3.5" />
          {!compact && <span className="hidden sm:inline">Previous</span>}
        </button>
        {compact ? <span className="px-1.5 text-[11px] font-semibold">Page {list.page} of {list.pages}</span> : numbers.map((n) => (typeof n === 'string' ? (
          <span key={n} className="px-1 text-slate-400">…</span>
        ) : (
          <button key={n} type="button" aria-label={`Page ${n}`} aria-current={n === list.page ? 'page' : undefined} onClick={() => go(n)}
            className={`${button} ${n === list.page ? 'border-naam-green bg-naam-green text-white' : plain}`}>
            {n}
          </button>
        )))}
        <button type="button" aria-label="Next page" disabled={list.page === list.pages} onClick={() => go(list.page + 1)} className={`${button} ${plain}`}>
          {!compact && <span className="hidden sm:inline">Next</span>}
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </nav>
  );
}
