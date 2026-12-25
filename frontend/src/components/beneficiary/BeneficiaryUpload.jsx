import React, { useRef, useState } from 'react';
import { CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Modal } from '../common/Modal';
import { downloadFile, makeSpreadsheet, readSpreadsheet } from '../../utils/spreadsheet';

const MAX_ROWS = 30000; // the same limit as in the backend
const SHOWN_PROBLEMS = 100; // more would make the window slow. All of them are in the file to download.
const show = (number) => number.toLocaleString('en-IN');
// The columns of the file. "other" are more names that people use for the same column.
const COLUMNS = [
  { key: 'full_name', title: 'Full Name', required: true, other: ['name', 'beneficiaryname', 'beneficiary', 'nameofbeneficiary'] },
  { key: 'mobile', title: 'Mobile Number', required: true, other: ['mobile', 'mobileno', 'phone', 'phoneno', 'phonenumber', 'contact', 'contactno', 'contactnumber'] },
  { key: 'aadhaar', title: 'Aadhaar Number', other: ['aadhaar', 'aadhaarno', 'aadhaarcard', 'aadhaarcardno', 'aadhaarcardnumber', 'aadhar', 'aadharno', 'aadharnumber', 'aadharcard', 'aadharcardno', 'aadharcardnumber', 'adhar', 'adharno', 'adharnumber'] },
  { key: 'village', title: 'Village', other: ['villagename'] },
  { key: 'taluka', title: 'Taluka', other: ['tehsil', 'tahsil'] },
  { key: 'district', title: 'District', other: [] },
  { key: 'pincode', title: 'Pincode', other: ['pin'] },
  { key: 'coordinator', title: 'Coordinator', other: ['nmcoordinator', 'coordinatorname', 'nmcoordinatorname', 'coordinatormobile'] },
];
const letters = (text) => text.toLowerCase().replace(/[^a-z]/g, '');
const columnFor = (text) => COLUMNS.find((c) => letters(c.title) === letters(text) || c.other.includes(letters(text)));

// Finds the row with the column titles, on any sheet, and reads everything below it
function toRows(sheets) {
  const titles = sheets.flatMap((sheet) => sheet.slice(0, 20).map((line, index) => {
    const places = {};
    line.cells.forEach((text, place) => {
      const column = columnFor(text);
      if (column && !(column.key in places)) places[column.key] = place;
    });
    return { sheet, index, places };
  }));
  const best = titles.reduce((a, b) => (Object.keys(b.places).length > Object.keys(a.places).length ? b : a), { places: {} });
  const missing = COLUMNS.filter((c) => c.required && !(c.key in best.places)).map((c) => c.title);
  if (missing.length) throw new Error(`The file has no column for: ${missing.join(', ')}. Use the sample file.`);

  const rows = best.sheet.slice(best.index + 1).map(({ row, cells }) => ({
    row,
    // Characters that cannot be seen or saved are left out
    ...Object.fromEntries(Object.entries(best.places).map(([key, place]) => [key, (cells[place] ?? '').replace(/[\p{Cc}\uFEFF]+/gu, ' ').slice(0, 500)])),
  })).filter((line) => COLUMNS.some(({ key }) => line[key]?.trim()));
  if (!rows.length) throw new Error('The file has no beneficiaries below the column titles.');
  if (rows.length > MAX_ROWS) throw new Error(`The file has ${show(rows.length)} beneficiaries. The limit for one file is ${show(MAX_ROWS)}, so split it into smaller files.`);
  return rows;
}

const people = (count) => `${show(count)} ${count === 1 ? 'beneficiary' : 'beneficiaries'}`;

// Names of the file that are not in the system. These people are added anyway.
function NotLinked({ title, names, help }) {
  if (!names.length) return null;
  const total = names.reduce((sum, n) => sum + n.count, 0);
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 [overflow-wrap:anywhere]">
      <p className="font-bold">{title}: {people(total)}</p>
      <p className="mt-1 max-h-24 overflow-y-auto">
        {names.slice(0, SHOWN_PROBLEMS).map((n) => `${n.name || 'Empty'} (${show(n.count)}${n.same > 1 ? `, ${n.same} have this name` : ''})`).join(', ')}
        {names.length > SHOWN_PROBLEMS && ` and ${show(names.length - SHOWN_PROBLEMS)} more names`}
      </p>
      <p className="mt-1 text-amber-800">{help}</p>
    </div>
  );
}

function UploadForm({ onClose }) {
  const { villages, users, importBeneficiaries } = useApp();
  const [file, setFile] = useState(null); // { name, rows }
  const [result, setResult] = useState(null); // the answer of the server
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const done = Boolean(result?.saved);

  const running = useRef(false); // a double click must not send the file twice
  const run = async (action) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(e.message);
    }
    running.current = false;
    setBusy(false);
  };

  const choose = (event) => {
    const chosen = event.target.files[0];
    event.target.value = ''; // so the same file can be chosen again after a correction
    if (!chosen) return;
    setFile(null);
    setResult(null);
    run(async () => {
      const rows = toRows(await readSpreadsheet(chosen));
      const checked = await importBeneficiaries(rows, false);
      setFile({ name: chosen.name, rows });
      setResult(checked);
    });
  };
  const add = (event) => {
    event.preventDefault();
    if (file && !done && result.ready) run(async () => setResult(await importBeneficiaries(file.rows, true)));
  };

  const downloadSample = () => {
    const names = [...new Set(villages.map((v) => v.name))];
    const coordinators = [...new Set(users.filter((u) => u.role === 'NM Coordinator' && u.active).map((u) => u.fullName))];
    const lists = Array.from({ length: Math.max(names.length, coordinators.length) }, (_, i) => [names[i] || '', coordinators[i] || '']);
    const choices = {};
    if (names.length) choices[COLUMNS.findIndex((c) => c.key === 'village')] = `Lists!$A$2:$A$${names.length + 1}`;
    if (coordinators.length) choices[COLUMNS.findIndex((c) => c.key === 'coordinator')] = `Lists!$B$2:$B$${coordinators.length + 1}`;
    downloadFile(makeSpreadsheet([
      { name: 'Beneficiaries', rows: [COLUMNS.map((c) => c.title)], choices, choiceRows: MAX_ROWS },
      { name: 'Lists', rows: [['Villages in the system', 'Active coordinators'], ...lists] },
    ]), 'beneficiaries-sample.xlsx');
  };

  const downloadProblems = () => downloadFile(makeSpreadsheet([
    { name: 'Problems', rows: [['Row in your file', 'Full Name', 'What is wrong'], ...result.problems.map((p) => [String(p.row), p.name, p.message])] },
  ]), 'rows-to-correct.xlsx');

  return (
    <form onSubmit={add} className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-naam-border bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs leading-relaxed text-slate-600">
          <strong className="text-slate-900">1. Fill the sample file.</strong> Write one beneficiary in each row. Only full name and mobile number
          are needed. Empty taluka, district and pincode are filled from the village.
        </p>
        <button type="button" onClick={downloadSample} className="btn-secondary shrink-0 text-xs">
          <Download className="h-4 w-4" />
          <span>Sample File</span>
        </button>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-naam-border bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="min-w-0 text-xs leading-relaxed text-slate-600 [overflow-wrap:anywhere]">
          <strong className="text-slate-900">2. Choose your file.</strong> Excel (.xlsx) or CSV, at most {show(MAX_ROWS)} beneficiaries.
          {file && <span className="mt-1 flex items-center gap-1.5 font-bold text-naam-green"><FileSpreadsheet className="h-4 w-4 shrink-0" />{file.name}</span>}
        </p>
        <label className={`${file ? 'btn-secondary' : 'btn-primary'} shrink-0 cursor-pointer text-xs focus-within:ring-2 ${busy ? 'pointer-events-none opacity-50' : ''}`}>
          <Upload className="h-4 w-4" />
          <span>{busy ? 'Please wait...' : file ? 'Choose Again' : 'Choose File'}</span>
          <input type="file" accept=".xlsx,.xls,.csv" aria-label="Excel file" disabled={busy} onChange={choose} className="sr-only" />
        </label>
      </div>

      {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}

      {result && (
        <div role="status" className="space-y-2 text-sm">
          {done ? <p className="font-bold text-naam-green">{people(result.added)} added.</p>
            : <p className="font-bold text-slate-900">{show(result.ready)} of {people(result.total)} can be added.</p>}
          <NotLinked title="Village not in the system" names={result.notLinked.villages}
            help="They are added with this name. When you add the village in Villages & Godowns, they are linked to it automatically." />
          <NotLinked title="Coordinator not in the system" names={result.notLinked.coordinators}
            help="They are added with this name, but nobody can give them kits yet. When you add the coordinator in Users & Roles, they are linked automatically." />
          {result.problems.length > 0 && (
            <>
              <p className="text-xs text-slate-600">
                {done ? 'These rows were not added.' : 'These rows will be left out.'} Correct them in the file and choose it again. Nobody is added twice.
              </p>
              <ul className="max-h-60 divide-y divide-naam-border overflow-y-auto rounded-xl border border-naam-border text-xs">
                {result.problems.slice(0, SHOWN_PROBLEMS).map((p) => (
                  <li key={p.row} className="px-3 py-2 [overflow-wrap:anywhere]">
                    <span className="font-bold text-slate-900">Row {p.row}{p.name && `, ${p.name}`}</span>
                    <span className="block text-red-600">{p.message}</span>
                  </li>
                ))}
              </ul>
              {result.problems.length > SHOWN_PROBLEMS && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span>The first {SHOWN_PROBLEMS} of {show(result.problems.length)} rows are shown.</span>
                  <button type="button" onClick={downloadProblems} className="btn-secondary text-xs">
                    <Download className="h-4 w-4" />
                    <span>Download All</span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      <div className="flex items-center justify-end gap-2.5 border-t border-naam-border pt-4">
        <button type="button" onClick={onClose} className="btn-secondary">{done ? 'Close' : 'Cancel'}</button>
        {!done && (
          <button type="submit" disabled={busy || !result?.ready} className="btn-primary">
            <CheckCircle2 className="h-4 w-4" />
            <span>{busy && file ? 'Saving...' : result?.ready ? `Add ${people(result.ready)}` : 'Add'}</span>
          </button>
        )}
      </div>
    </form>
  );
}

export default function BeneficiaryUpload() {
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);
  return (
    <>
      <button type="button" onClick={() => setIsOpen(true)} className="btn-secondary text-xs sm:text-sm">
        <Upload className="h-4 w-4" />
        <span>Upload Excel</span>
      </button>
      <Modal isOpen={isOpen} onClose={close} title="Upload Beneficiaries from Excel" size="lg">
        <UploadForm onClose={close} />
      </Modal>
    </>
  );
}
