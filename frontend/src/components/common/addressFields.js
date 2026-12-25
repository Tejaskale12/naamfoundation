// Form boxes shared by villages, godowns and beneficiaries.
// typedPincode: only a pincode that the admin typed is searched, not one that a village or the map has filled.
export const PINCODE_FIELD = {
  name: 'pincode', label: 'Pincode', inputMode: 'numeric', maxLength: 6, pattern: '[1-9][0-9]{5}', title: 'Enter the 6 digit pincode', placeholder: '411001',
  fill: (value) => ({ typedPincode: value }),
};
export const typedPincode = (form) => (form.typedPincode === form.pincode ? form.pincode || '' : '');

// The places [{ name, taluka, district }] that were found for the typed pincode
export const foundPlaces = (form) => (form.places && form.placesPincode === typedPincode(form) ? form.places : []);

// The different talukas or districts of these places, the most common one first
export function valuesOf(places, key) {
  const counts = {};
  places.forEach((p) => { if (p[key]) counts[p[key]] = (counts[p[key]] || 0) + 1; });
  return Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
}

// The taluka and district of these places. When there is more than one, a fitting value stays, or the most common one is filled.
function addressOfPlaces(places, form) {
  const pick = (key) => {
    const values = valuesOf(places, key);
    return !values.length || values.includes(form[key]) ? form[key] : values[0];
  };
  return { taluka: pick('taluka'), district: pick('district') };
}

// Forgets the place selected from the list. A village name that came from the list goes too.
const noPlace = (form) => ({ pickedPlace: '', ...(form.name && form.name === form.pickedName && { name: '' }) });

// After a pincode search
export const fillFromPlaces = (places, form) => ({
  places, placesPincode: form.pincode, talukaOther: false, districtOther: false,
  ...addressOfPlaces(places, form),
  ...(form.pickedPlace && !places.some((p) => p.name === form.pickedPlace) && noPlace(form)),
});

// Taluka and district are normal boxes. When the pincode has more than one, they are lists, and "Other" gives the box back.
const OTHER = '__other__';
const listField = (name, label, otherKey) => ({
  name, label, maxLength: 80,
  options: (form) => {
    const values = valuesOf(foundPlaces(form), name);
    if (values.length < 2 || form[`${name}Other`]) return null;
    if (form[name] && !values.includes(form[name])) values.push(form[name]);
    return [...values.map((value) => ({ value, label: value })), { value: OTHER, label: 'Other (type it)' }];
  },
  fill: (value, form) => {
    if (value === OTHER) return { [name]: '', [`${name}Other`]: true };
    const fits = foundPlaces(form).filter((p) => p[name] === value);
    if (!fits.length) return {};
    // Taluka and district always belong together, and to the selected place
    return {
      [otherKey]: addressOfPlaces(fits, form)[otherKey],
      ...(form.pickedPlace && !fits.some((p) => p.name === form.pickedPlace) && noPlace(form)),
    };
  },
});
export const TALUKA_DISTRICT = [listField('taluka', 'Taluka', 'district'), listField('district', 'District', 'taluka')];
