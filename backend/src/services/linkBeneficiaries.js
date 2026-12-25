// Finds the village and the coordinator of a beneficiary by the names that somebody typed in an Excel file.
export const plain = (value) => (value || '').normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();

// All records with the same name or number, found at once also for a long file
function groupBy(rows, ...keysOf) {
  const groups = new Map();
  for (const row of rows) for (const key of new Set(keysOf.map((keyOf) => keyOf(row)))) groups.set(key, [...(groups.get(key) || []), row]);
  return (key) => groups.get(key) || [];
}

// -> { village, coordinator }. Both give { found, same }: the record or null, and how many records have this name.
export async function loadFinder(db) {
  const villages = (await db.query('SELECT village_id, village_name, taluka, district, pincode FROM village_master WHERE is_active')).rows;
  const coordinators = (await db.query("SELECT user_id, full_name, mobile FROM user_master WHERE role = 'FIELD_EXECUTIVE' AND is_active")).rows;
  const villagesNamed = groupBy(villages, (v) => plain(v.village_name));
  const coordinatorsNamed = groupBy(coordinators, (c) => plain(c.full_name), (c) => c.mobile);
  return {
    village({ village, taluka, district }) {
      const same = villagesNamed(plain(village));
      // Two villages can have the same name: taluka and district tell which one it is
      const fits = same.length <= 1 ? same : same.filter((v) => (taluka || district)
        && [[taluka, v.taluka], [district, v.district]].every(([typed, saved]) => !plain(typed) || plain(typed) === plain(saved)));
      return { found: fits.length === 1 ? fits[0] : null, same: same.length };
    },
    coordinator(typed) {
      const fits = [...new Set([...coordinatorsNamed(plain(typed)), ...coordinatorsNamed(plain(typed).replace(/\D/g, '').slice(-10))])];
      return { found: fits.length === 1 ? fits[0] : null, same: fits.length };
    },
  };
}

// Runs after a village or a user was added or changed: links the people who were waiting for it
export async function linkBeneficiaries(db) {
  const places = (await db.query(`SELECT DISTINCT typed_village, taluka, district FROM beneficiary_master
    WHERE village_id IS NULL AND typed_village IS NOT NULL`)).rows;
  const names = (await db.query('SELECT DISTINCT typed_coordinator FROM beneficiary_master WHERE nm_id IS NULL AND typed_coordinator IS NOT NULL')).rows;
  if (!places.length && !names.length) return;
  const finder = await loadFinder(db);
  for (const { typed_village, taluka, district } of places) {
    const { found } = finder.village({ village: typed_village, taluka, district });
    if (!found) continue;
    // A person who is already saved in this village stays as they are, so nobody is there twice
    await db.query(
      `UPDATE beneficiary_master b SET village_id = $1, typed_village = NULL,
         taluka = COALESCE(b.taluka, $2), district = COALESCE(b.district, $3), pincode = COALESCE(b.pincode, $4)
       WHERE village_id IS NULL AND typed_village = $5 AND taluka IS NOT DISTINCT FROM $6 AND district IS NOT DISTINCT FROM $7
         AND NOT EXISTS (SELECT 1 FROM beneficiary_master s WHERE b.aadhaar_hash IS NULL AND s.aadhaar_hash IS NULL AND s.village_id = $1
           AND s.mobile = b.mobile AND lower(regexp_replace(s.full_name, '\\s+', ' ', 'g')) = lower(regexp_replace(b.full_name, '\\s+', ' ', 'g')))`,
      [found.village_id, found.taluka, found.district, found.pincode, typed_village, taluka, district]);
  }
  for (const { typed_coordinator } of names) {
    const { found } = finder.coordinator(typed_coordinator);
    if (found) {
      await db.query('UPDATE beneficiary_master SET nm_id = $1, typed_coordinator = NULL WHERE nm_id IS NULL AND typed_coordinator = $2',
        [found.user_id, typed_coordinator]);
    }
  }
}
