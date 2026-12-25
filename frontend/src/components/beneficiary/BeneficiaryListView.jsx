import React from 'react';
import { useApp } from '../../context/AppContext';
import CrudPanel from '../common/CrudPanel';
import PincodeLookup from '../common/PincodeLookup';
import { PINCODE_FIELD, TALUKA_DISTRICT, fillFromPlaces, foundPlaces, typedPincode } from '../common/addressFields';
import BeneficiaryUpload from './BeneficiaryUpload';

const NOT_IN_SYSTEM = 'Not in the system';
// A name from an Excel file that is not in the system yet
const linked = (id, name) => (id ? name : (
  <>
    {name && <span className="block">{name}</span>}
    <span className="block text-[11px] font-semibold text-naam-amber">{name ? NOT_IN_SYSTEM : 'Not given'}</span>
  </>
));
const ADDRESS = ['taluka', 'district', 'pincode'];
const addressOf = (b) => [b.taluka, b.district, b.pincode].filter(Boolean).join(', ') || '—';

export default function BeneficiaryListView() {
  const { beneficiaries, beneficiaryDistributions, villages, users, currentUser, addBeneficiary, updateBeneficiary, inactive } = useApp();
  const isAdmin = currentUser.role === 'Admin';
  const coordinators = users.filter((u) => u.role === 'NM Coordinator' && u.active);
  // Selecting a village fills its taluka, district and pincode, but never changes what the admin typed
  const fillAddress = (villageId, form) => {
    const find = (id) => villages.find((v) => v.id === id) || {};
    const [now, before] = [find(villageId), find(form.villageId)];
    return Object.fromEntries(ADDRESS
      .filter((name) => !form[name] || form[name] === before[name])
      .map((name) => [name, now[name] || '']));
  };
  const villagesOf = (pincode) => (pincode ? villages.filter((v) => v.pincode === pincode) : []);
  // A typed pincode fills the taluka and district, and selects the village when only one has this pincode
  const fillFromPincode = (places, form) => {
    const fits = villagesOf(form.pincode);
    // A selected village stays only if it has this pincode, or none at all: a wrong village must not be saved by mistake
    const selected = villages.find((v) => v.id === form.villageId && (!v.pincode || v.pincode === form.pincode));
    const village = fits.length === 1 ? fits[0] : selected;
    const address = fillFromPlaces(places, form);
    return {
      ...address,
      taluka: (village?.pincode && village.taluka) || address.taluka,
      district: (village?.pincode && village.district) || address.district,
      villageId: village?.id || '',
    };
  };
  const pincodeField = {
    ...PINCODE_FIELD,
    below: (form, change) => {
      const pincode = typedPincode(form);
      const count = villagesOf(pincode).length;
      return (
        <>
          <PincodeLookup pincode={pincode} onFound={(places) => change(fillFromPincode(places, form))} />
          {pincode.length === 6 && count !== 1 && (
            <p className="mt-1 text-[11px] font-semibold text-naam-amber">
              {count ? `${count} villages have this pincode. They are first in the Village list.`
                : 'No village in the system has this pincode. Add it in Villages & Godowns first, or select another village.'}
            </p>
          )}
        </>
      );
    },
  };
  // Villages of the typed pincode come first. Its places that are not in the system are shown last, but cannot be selected:
  // a village needs its exact location before kits can be sent there.
  const villageOptions = (form) => {
    const first = villagesOf(typedPincode(form));
    const names = villages.map((v) => v.name.toLowerCase());
    return [
      ...[...first, ...villages.filter((v) => !first.includes(v))].map((v) => ({ value: v.id, label: first.includes(v) ? `${v.name} (${v.pincode})` : v.name })),
      ...foundPlaces(form).filter((p) => !names.includes(p.name.toLowerCase())).map((p, i) => ({ value: `new-${i}`, label: `${p.name} (not added yet)`, disabled: true })),
    ];
  };
  const kitsOf = (id) => beneficiaryDistributions.filter((r) => r.beneficiaryId === id).length;

  return (
    <div className="mx-auto max-w-[1600px]">
      <CrudPanel
        title={isAdmin ? 'Beneficiaries' : 'My Beneficiaries'} itemName="Beneficiary" readOnly={!isAdmin}
        subtitle={isAdmin ? 'Each beneficiary belongs to one coordinator' : 'People you can give kits to'}
        rows={beneficiaries} offRows={isAdmin ? inactive.beneficiaries : []} path="beneficiaries"
        onAdd={addBeneficiary} onUpdate={updateBeneficiary}
        toForm={(b) => b} moreButtons={<BeneficiaryUpload />}
        search={(b) => `${b.fullName} ${b.mobile} ${b.aadhaarMasked} ${b.villageName} ${b.taluka} ${b.district} ${b.pincode} ${b.coordinatorName} ${b.villageId && b.coordinatorId ? '' : NOT_IN_SYSTEM}`}
        columns={[
          { label: 'Name', render: (b) => <p className="font-bold text-slate-900">{b.fullName}</p> },
          { label: 'Mobile', render: (b) => b.mobile },
          { label: 'Aadhaar', render: (b) => <span className="font-mono">{b.aadhaarMasked || '—'}</span> },
          { label: 'Village', render: (b) => linked(b.villageId, b.villageName) },
          { label: 'Taluka, District, Pincode', render: addressOf },
          { label: 'Coordinator', render: (b) => linked(b.coordinatorId, b.coordinatorName) },
          { label: 'Kits Received', render: (b) => kitsOf(b.id) },
        ]}
        fields={[
          { name: 'fullName', label: 'Full Name', required: true },
          { name: 'mobile', label: 'Mobile Number', required: true, inputMode: 'numeric' },
          { name: 'aadhaar', label: 'Aadhaar Number', inputMode: 'numeric', maxLength: 14, autoComplete: 'off',
            hint: 'Not mandatory. Only the last 4 digits can be seen later. When editing, leave empty to keep it.' },
          pincodeField,
          { name: 'villageId', label: 'Village', requiredOnAdd: true, fill: fillAddress,
            hint: 'The pincode selects it. Or select it here to fill the address.', options: villageOptions },
          ...TALUKA_DISTRICT,
          { name: 'coordinatorId', label: 'Coordinator', requiredOnAdd: true, options: coordinators.map((c) => ({ value: c.id, label: c.fullName })) },
        ]}
      />
    </div>
  );
}
