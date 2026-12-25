import React from 'react';

// Small table with the kit types of one delivery: sent, received and given
export default function KitLines({ kits }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full text-left text-xs">
        <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500">
          <tr>
            <th className="px-2.5 py-1.5">Kit</th>
            <th className="px-2.5 py-1.5 text-right">Sent</th>
            <th className="px-2.5 py-1.5 text-right">Received</th>
            <th className="px-2.5 py-1.5 text-right">Given</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {kits.map((k) => (
            <tr key={k.kitId}>
              <td className="px-2.5 py-1.5">
                <span className="block font-bold text-slate-900">{k.title}</span>
                <span className="block font-mono text-[10px] text-slate-500">{k.batchCode}</span>
              </td>
              <td className="px-2.5 py-1.5 text-right font-bold text-slate-900">{k.quantity}</td>
              <td className={`px-2.5 py-1.5 text-right font-bold ${k.received !== null && k.received < k.quantity ? 'text-red-600' : 'text-naam-green'}`}>
                {k.received ?? '—'}
              </td>
              <td className="px-2.5 py-1.5 text-right text-slate-700">{k.given}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
