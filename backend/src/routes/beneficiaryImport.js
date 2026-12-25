// Many beneficiaries at once, from an Excel file. The browser reads the file and sends its rows as text.
import { setImmediate as letOthersWork } from 'node:timers/promises';
import { z } from 'zod';
import { pool, tx } from '../db.js';
import { loadFinder, plain } from '../services/linkBeneficiaries.js';
import { addLog, hashAadhaar, inputMessage } from '../utils.js';
import { beneficiarySchema } from './masters.js';

export const MAX_ROWS = 30000;
const PART = 500; // rows checked or saved at a time, so the live map and all others do not wait
const cell = z.string().max(500).default('');
const bodySchema = z.object({
  save: z.boolean().default(false), // false = only check the rows
  rows: z.array(z.object({
    row: z.number().int().positive(), // the row number in Excel
    full_name: cell, mobile: cell, aadhaar: cell, village: cell, taluka: cell, district: cell, pincode: cell, coordinator: cell,
  })).min(1, 'The file has no beneficiaries').max(MAX_ROWS, `One file can have at most ${MAX_ROWS.toLocaleString('en-IN')} beneficiaries. Split it into smaller files`),
});
const personSchema = beneficiarySchema.omit({ village_id: true, nm_id: true });

const SHORTENED = /^\d+([.,]\d+)?E\+?\d+$/i; // 1.23457E+11: Excel has lost the last digits

// One row of the file -> the row to save, or every reason why it cannot be saved
function checkRow(row, finder) {
  const reasons = [];
  const optional = (value) => value.trim() || null;
  const short = [['Mobile number', 'mobile'], ['Aadhaar number', 'aadhaar'], ['Pincode', 'pincode']].filter(([, key]) => SHORTENED.test(row[key].trim()));
  short.forEach(([label]) => reasons.push(`${label}: Excel has shortened this number. Set the cell to Text and type it again`));

  const person = personSchema.safeParse({
    full_name: row.full_name, mobile: row.mobile, aadhaar: row.aadhaar,
    taluka: optional(row.taluka), district: optional(row.district), pincode: optional(row.pincode),
  });
  if (!person.success) reasons.push(...person.error.issues.filter((i) => !short.some(([, key]) => key === i.path[0])).map(inputMessage));
  if (reasons.length) return { reasons };

  // A village or coordinator that is not in the system does not stop anybody. The typed name is kept, and linked later.
  const [village, coordinator] = [finder.village(row), finder.coordinator(row.coordinator)];
  const typed = (value) => value.normalize('NFC').trim().replace(/\s+/g, ' ').slice(0, 120) || null;
  const { aadhaar, ...rest } = person.data;
  for (const part of ['taluka', 'district', 'pincode']) rest[part] ??= village.found?.[part] ?? null; // like the form does
  return {
    village, coordinator,
    person: {
      ...rest,
      village_id: village.found?.village_id ?? null, typed_village: village.found ? null : typed(row.village),
      nm_id: coordinator.found?.user_id ?? null, typed_coordinator: coordinator.found ? null : typed(row.coordinator),
      aadhaar_hash: aadhaar ? hashAadhaar(aadhaar) : null, aadhaar_last4: aadhaar ? aadhaar.slice(-4) : null,
    },
  };
}

// The names that are not linked, the most frequent one first: [{ name, count, same }]
function countNames(rows, nameOf, resultOf) {
  const names = new Map();
  for (const item of rows) {
    if (resultOf(item).found) continue;
    const name = nameOf(item) || '';
    const entry = names.get(plain(name)) || { name, count: 0, same: resultOf(item).same };
    entry.count += 1;
    names.set(plain(name), entry);
  }
  return [...names.values()].sort((a, b) => b.count - a.count);
}

const ALREADY = 'A beneficiary with this Aadhaar number is already in the system';
const NAME_ALREADY = 'A beneficiary with the same name, mobile number and village is already in the system';
const personKey = (p) => `${plain(p.full_name)}|${p.mobile}|${p.village_id ?? `n:${plain(p.typed_village)}`}`;

// Finds people that are already known. The Aadhaar number tells who a person is.
// When it is not given on one of the two sides, the same name, mobile number and village is the same person.
function knownPeople() {
  const byAadhaar = new Map();
  const byName = new Map(); // -> { row, withoutAadhaar }
  return {
    add(p, row) {
      if (p.aadhaar_hash) byAadhaar.set(p.aadhaar_hash, row);
      const same = byName.get(personKey(p));
      byName.set(personKey(p), { row: same?.row ?? row, withoutAadhaar: !p.aadhaar_hash || Boolean(same?.withoutAadhaar) });
    },
    // { row, by } of the same person, or undefined
    find(p) {
      if (p.aadhaar_hash && byAadhaar.has(p.aadhaar_hash)) return { row: byAadhaar.get(p.aadhaar_hash), by: 'Aadhaar' };
      const same = byName.get(personKey(p));
      return same && (!p.aadhaar_hash || same.withoutAadhaar) ? { row: same.row, by: 'name' } : undefined;
    },
  };
}

// Good rows are added, the others are listed with the reason. So the same file can be corrected and sent again.
export async function importBeneficiaries(req, res) {
  const { save, rows } = bodySchema.parse(req.body);
  const finder = await loadFinder(pool);

  const problems = [];
  const good = [];
  const problem = (row, message) => problems.push({ row: row.row, name: row.full_name.trim(), message });
  for (const [i, row] of rows.entries()) {
    if (i % PART === 0) await letOthersWork();
    const { person, reasons, village, coordinator } = checkRow(row, finder);
    if (person) good.push({ row, person, village, coordinator });
    else problem(row, reasons.join('. '));
  }

  const saved = knownPeople();
  (await pool.query('SELECT full_name, mobile, village_id, typed_village, aadhaar_hash FROM beneficiary_master WHERE aadhaar_hash = ANY($1::text[]) OR mobile = ANY($2::text[])',
    [good.map((g) => g.person.aadhaar_hash).filter(Boolean), [...new Set(good.map((g) => g.person.mobile))]])).rows.forEach((p) => saved.add(p));
  const inFile = knownPeople();
  const ready = good.filter(({ row, person }) => {
    const old = saved.find(person);
    const other = old ? null : inFile.find(person);
    if (old) problem(row, old.by === 'Aadhaar' ? ALREADY : NAME_ALREADY);
    else if (other) problem(row, other.by === 'Aadhaar' ? `Same Aadhaar number as row ${other.row}` : `Same name, mobile number and village as row ${other.row}`);
    else inFile.add(person, row.row);
    return !old && !other;
  });

  let added = 0;
  if (save && ready.length) {
    await tx(async (db) => {
      await db.query("SELECT pg_advisory_xact_lock(hashtext('beneficiary import'))"); // two files at the same moment: one after the other
      // From the last to the first: lists show the newest record first, so they keep the order of the file
      const people = ready.toReversed();
      for (let start = 0; start < people.length; start += PART) {
        const part = people.slice(start, start + PART);
        const done = await db.query(
          `INSERT INTO beneficiary_master (full_name, mobile, aadhaar_hash, aadhaar_last4, village_id, typed_village, nm_id, typed_coordinator, taluka, district, pincode)
           SELECT full_name, mobile, aadhaar_hash, aadhaar_last4, village_id, typed_village, nm_id, typed_coordinator, taluka, district, pincode
           FROM json_to_recordset($1::json) AS p(place int, full_name text, mobile text, aadhaar_hash text, aadhaar_last4 text, village_id int, typed_village text, nm_id int,
             typed_coordinator text, taluka text, district text, pincode text) ORDER BY place
           ON CONFLICT DO NOTHING RETURNING full_name, mobile, village_id, typed_village, aadhaar_hash`,
          [JSON.stringify(part.map(({ person }, place) => ({ ...person, place })))]);
        added += done.rowCount;
        if (done.rowCount === part.length) continue;
        const isSaved = new Set(done.rows.map((p) => p.aadhaar_hash || personKey(p)));
        for (const { row, person } of part) { // another admin was faster
          if (!isSaved.has(person.aadhaar_hash || personKey(person))) problem(row, person.aadhaar_hash ? ALREADY : NAME_ALREADY);
        }
      }
      if (added) await addLog(db, req.user.user_id, 'CREATED', { details: `beneficiary_master: ${added} from a file` });
    });
  }
  problems.sort((a, b) => a.row - b.row);
  res.json({
    total: rows.length, ready: ready.length, added, problems,
    notLinked: {
      villages: countNames(ready, (r) => r.person.typed_village, (r) => r.village),
      coordinators: countNames(ready, (r) => r.person.typed_coordinator, (r) => r.coordinator),
    },
  });
}
