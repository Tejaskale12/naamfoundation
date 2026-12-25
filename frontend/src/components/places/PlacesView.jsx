import React from 'react';
import { useApp } from '../../context/AppContext';
import CrudPanel from '../common/CrudPanel';
import PincodeLookup from '../common/PincodeLookup';
import Select from '../common/Select';
import { PINCODE_FIELD, TALUKA_DISTRICT, fillFromPlaces, typedPincode, valuesOf } from '../common/addressFields';
import { GPS_FIELDS, LocationHelp, checkGps } from './LocationHelp';
import { formatCoordinates } from '../../utils/geoAndFormat';

const ADDRESS_COLUMNS = [
  { label: 'Taluka', render: (place) => place.taluka || '—' },
  { label: 'District', render: (place) => place.district || '—' },
  { label: 'Pincode', render: (place) => place.pincode || '—' },
];
const gpsToForm = (place) => ({ ...place, latitude: place.coords[0], longitude: place.coords[1] });

// A typed pincode fills the taluka and district, and gives a list of its places.
// The selected place sets its own taluka and district. onChoose(place) => more boxes to fill
const pincodeWith = (label, onChoose) => ({
  ...PINCODE_FIELD, wide: true,
  below: (form, change) => (
    <PincodeLookup pincode={typedPincode(form)} onFound={(places) => change(fillFromPlaces(places, form))}>
      {(places) => {
        const several = ['taluka', 'district'].filter((key) => valuesOf(places, key).length > 1);
        const isPicked = (p) => p.name === form.pickedPlace && several.every((key) => p[key] === form[key]);
        return (
          <Select
            aria-label={`${label} of this pincode`} className="input-field" value={String(places.findIndex(isPicked))}
            onChange={({ target: { value } }) => {
              const place = places[value];
              if (!place) return;
              change({
                pickedPlace: place.name, talukaOther: false, districtOther: false,
                taluka: place.taluka || form.taluka, district: place.district || form.district, ...onChoose(place),
              });
            }}
          >
            <option value="-1">Select {label.toLowerCase()} ({places.length})</option>
            {places.map((p, i) => (
              <option key={`${p.name} ${i}`} value={i}>{p.name}{several.length > 0 && ` (${several.map((key) => p[key]).filter(Boolean).join(', ')})`}</option>
            ))}
          </Select>
        );
      }}
    </PincodeLookup>
  ),
});
const godownPincode = pincodeWith('Place', () => ({}));
const villagePincode = pincodeWith('Village', (place) => ({ name: place.name, pickedName: place.name }));

const partsOf = (itemName) => [
  { title: `${itemName} Details`, fields: ['pincode', 'name', 'taluka', 'district', 'address'] },
  { title: 'Exact Location', fields: ['latitude', 'longitude'], after: (form) => <LocationHelp form={form} itemName={itemName.toLowerCase()} /> },
];

export default function PlacesView() {
  const { godowns, villages, addGodown, updateGodown, addVillage, updateVillage, inactive } = useApp();
  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      <CrudPanel
        title="Villages" itemName="Village" subtitle="The driver can deliver only near the saved location of the village"
        rows={villages} offRows={inactive.villages} path="villages"
        onAdd={addVillage} onUpdate={updateVillage} toForm={gpsToForm} parts={partsOf('Village')} check={checkGps}
        search={(v) => `${v.name} ${v.taluka} ${v.district} ${v.pincode}`}
        columns={[
          { label: 'Village', render: (v) => <p className="font-bold text-slate-900">{v.name}</p> },
          ...ADDRESS_COLUMNS,
          { label: 'GPS', render: (v) => <span className="font-mono">{formatCoordinates(v.coords)}</span> },
        ]}
        fields={[
          villagePincode,
          { name: 'name', label: 'Village Name', required: true, wide: true, hint: 'Type the pincode to select the village from a list, or write the name here.' },
          ...TALUKA_DISTRICT,
          ...GPS_FIELDS,
        ]}
      />
      <CrudPanel
        title="Godowns" itemName="Godown" subtitle="Places where kits are stored"
        rows={godowns} offRows={inactive.godowns} path="godowns"
        onAdd={addGodown} onUpdate={updateGodown} toForm={gpsToForm} parts={partsOf('Godown')} check={checkGps}
        search={(g) => `${g.name} ${g.address} ${g.taluka} ${g.district} ${g.pincode}`}
        columns={[
          { label: 'Godown', render: (g) => <p className="font-bold text-slate-900">{g.name}</p> },
          { label: 'Address', render: (g) => g.address || '—' },
          ...ADDRESS_COLUMNS,
          { label: 'GPS', render: (g) => <span className="font-mono">{formatCoordinates(g.coords)}</span> },
        ]}
        fields={[
          { name: 'name', label: 'Godown Name', required: true, wide: true },
          godownPincode,
          ...TALUKA_DISTRICT,
          { name: 'address', label: 'Address', wide: true },
          ...GPS_FIELDS,
        ]}
      />
    </div>
  );
}
