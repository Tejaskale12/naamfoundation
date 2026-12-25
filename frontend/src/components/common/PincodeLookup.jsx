import React, { useEffect, useRef, useState } from 'react';
import { placesOfPincode } from '../../services/pincode';
import { valuesOf } from './addressFields';

// Shown below the pincode box. Searches as soon as 6 digits are typed.
// onFound(places) fills the form. It also runs, with no places, when nothing was found.
// children: optional (places) => more content below the result
export default function PincodeLookup({ pincode, onFound, children }) {
  const [result, setResult] = useState(null); // { pincode, places, error }
  const latest = useRef(onFound);
  latest.current = onFound;
  const complete = /^[1-9]\d{5}$/.test(pincode);

  useEffect(() => {
    if (!complete) return undefined;
    let current = true; // false when another pincode is typed, or the form is closed
    placesOfPincode(pincode)
      .then((places) => ({ places, error: places.length ? '' : 'No place found for this pincode. Check the number.' }))
      .catch((e) => ({ places: [], error: e.message }))
      .then(({ places, error }) => {
        if (!current) return;
        setResult({ pincode, places, error });
        latest.current(places);
      });
    return () => { current = false; };
  }, [pincode, complete]);

  if (!complete) return null;
  if (result?.pincode !== pincode) return <p role="status" className="mt-1 text-[11px] text-slate-500">Searching this pincode...</p>;
  if (result.error) return <p role="alert" className="mt-1 text-[11px] font-semibold text-red-600">{result.error}</p>;
  const [talukas, districts] = ['taluka', 'district'].map((key) => valuesOf(result.places, key));
  const several = [[talukas, 'talukas'], [districts, 'districts']].filter(([values]) => values.length > 1).map(([values, label]) => `${values.length} ${label}`);
  return (
    <div role="status" className="mt-1 space-y-2">
      <p className="text-[11px] font-semibold text-naam-green">Found: {[talukas.join(' / '), districts.join(' / '), result.places[0].state].filter(Boolean).join(', ')}</p>
      {several.length > 0 && <p className="text-[11px] font-semibold text-naam-amber">This pincode has {several.join(' and ')}. Select the correct one from the list.</p>}
      {children?.(result.places)}
    </div>
  );
}
