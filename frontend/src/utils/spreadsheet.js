// Reads and writes simple Excel files (.xlsx) in the browser, without any extra package.
// An .xlsx file is a zip file with XML files inside.
const MAX_FILE = 20 * 1024 * 1024;
const MAX_UNZIPPED = 150 * 1024 * 1024;
const NOT_EXCEL = 'This is not a correct Excel file. Open it in Excel, choose Save As, and select "Excel Workbook (.xlsx)".';

// ---------- Reading ----------
async function unzip(buffer) {
  const view = new DataView(buffer);
  const u16 = (at) => view.getUint16(at, true);
  const u32 = (at) => view.getUint32(at, true);
  let end = buffer.byteLength - 22;
  while (end >= 0 && u32(end) !== 0x06054b50) end -= 1; // the list of files is at the end
  if (end < 0) throw new Error(NOT_EXCEL);

  const files = {};
  let at = u32(end + 16);
  for (let i = u16(end + 10); i > 0; i -= 1) {
    const [method, packed, size, nameLength, start] = [u16(at + 10), u32(at + 20), u32(at + 24), u16(at + 28), u32(at + 42)];
    const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength));
    files[name] = async () => {
      if (size > MAX_UNZIPPED) throw new Error('This file is too big.');
      const data = new Uint8Array(buffer, start + 30 + u16(start + 26) + u16(start + 28), packed);
      if (method === 0) return new TextDecoder().decode(data);
      return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    };
    at += 46 + nameLength + u16(at + 30) + u16(at + 32);
  }
  return files;
}

const parseXml = (text) => new DOMParser().parseFromString(text, 'application/xml');
const all = (node, tag) => [...node.getElementsByTagNameNS('*', tag)];
// The text of a cell can be in parts, one for each font. "rPh" is only a reading help, not text.
const textOf = (node) => all(node, 't').filter((t) => t.parentNode.localName !== 'rPh').map((t) => t.textContent).join('');
const columnOf = (ref) => [...ref.replace(/\d/g, '')].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;

function readSheet(xml, shared) {
  let lastRow = 0;
  return all(parseXml(xml), 'row').map((row) => {
    lastRow = Number(row.getAttribute('r')) || lastRow + 1;
    const cells = [];
    all(row, 'c').forEach((c) => {
      const ref = c.getAttribute('r');
      const type = c.getAttribute('t');
      const value = all(c, 'v')[0]?.textContent ?? '';
      let text = value;
      if (type === 's') text = shared[Number(value)] ?? '';
      else if (type === 'inlineStr') text = textOf(c);
      else if ((!type || type === 'n') && value !== '') text = String(Number(value)); // 9.811111112E9 -> 9811111112
      cells[ref ? columnOf(ref) : cells.length] = text;
    });
    return { row: lastRow, cells: Array.from(cells, (text) => text ?? '') };
  });
}

function readCsv(text) {
  const firstLine = text.split(/\r?\n/, 1)[0];
  const separator = [',', ';', '\t'].reduce((best, s) => (firstLine.split(s).length > firstLine.split(best).length ? s : best));
  const rows = [[]];
  let value = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const letter = text[i];
    if (quoted) {
      if (letter !== '"') value += letter;
      else if (text[i + 1] === '"') { value += '"'; i += 1; } else quoted = false;
    } else if (letter === '"' && !value) quoted = true;
    else if (letter === separator || letter === '\n') {
      rows.at(-1).push(value.replace(/\r$/, ''));
      value = '';
      if (letter === '\n') rows.push([]);
    } else value += letter;
  }
  rows.at(-1).push(value);
  return rows.map((cells, i) => ({ row: i + 1, cells }));
}

function decode(buffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1252').decode(buffer); // "CSV" of an older Excel
  }
}

// -> a list of sheets. A sheet is a list of { row: number in Excel, cells: [text] }
export async function readSpreadsheet(file) {
  if (file.size > MAX_FILE) throw new Error('This file is too big. The limit is 20 MB.');
  const buffer = await file.arrayBuffer().catch(() => { throw new Error('This file cannot be read. Close it in Excel and try again.'); });
  const start = new Uint8Array(buffer, 0, Math.min(4, buffer.byteLength)).join();
  if (start === '208,207,17,224') {
    throw new Error('This is an old Excel file (.xls), or it has a password. In Excel choose Save As, select "Excel Workbook (.xlsx)" and use no password.');
  }
  if (!start.startsWith('80,75')) {
    if (/\.csv$/i.test(file.name)) return [readCsv(decode(buffer))];
    throw new Error(NOT_EXCEL);
  }
  let sheets;
  try {
    const files = await unzip(buffer);
    const names = Object.keys(files).filter((name) => /^xl\/worksheets\/[^/]+\.xml$/i.test(name)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    const sharedName = Object.keys(files).find((name) => /^xl\/sharedStrings\.xml$/i.test(name));
    const shared = sharedName ? all(parseXml(await files[sharedName]()), 'si').map(textOf) : [];
    sheets = await Promise.all(names.map(async (name) => readSheet(await files[name](), shared)));
  } catch (error) {
    throw error.message.startsWith('This file is too big') ? error : new Error(NOT_EXCEL);
  }
  if (!sheets.length) throw new Error(NOT_EXCEL);
  return sheets;
}

// ---------- Writing ----------
const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
const crc32 = (bytes) => (bytes.reduce((crc, byte) => CRC[(crc ^ byte) & 255] ^ (crc >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;

function zip(files) {
  const parts = [];
  const list = [];
  let offset = 0;
  const header = (signature, numbers) => { // [value, bytes] one after the other
    const view = new DataView(new ArrayBuffer(4 + numbers.reduce((sum, [, size]) => sum + size, 0)));
    view.setUint32(0, signature, true);
    let at = 4;
    numbers.forEach(([value, size]) => {
      if (size === 4) view.setUint32(at, value, true); else view.setUint16(at, value, true);
      at += size;
    });
    return new Uint8Array(view.buffer);
  };
  Object.entries(files).forEach(([path, content]) => {
    const name = new TextEncoder().encode(path);
    const data = new TextEncoder().encode(content);
    // version, flags, not compressed, time, date (1 January 2024), checksum, sizes, name length, no extra
    const common = [[20, 2], [0x0800, 2], [0, 2], [0, 2], [0x5821, 2], [crc32(data), 4], [data.length, 4], [data.length, 4], [name.length, 2], [0, 2]];
    const local = header(0x04034b50, common);
    list.push(header(0x02014b50, [[20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]]), name);
    parts.push(local, name, data);
    offset += local.length + name.length + data.length;
  });
  const listSize = list.reduce((sum, bytes) => sum + bytes.length, 0);
  const count = Object.keys(files).length;
  const end = header(0x06054b50, [[0, 2], [0, 2], [count, 2], [count, 2], [listSize, 4], [offset, 4], [0, 2]]);
  return new Blob([...parts, ...list, end], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

const escapeXml = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const letterOf = (index) => String.fromCharCode(65 + index); // enough for 26 columns
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';

// sheets: [{ name, rows: [[text]], choices: { column index: 'Sheet!$A$2:$A$9' }, choiceRows }]. The first row is bold.
// choices: a drop-down in the first choiceRows rows of this column.
// Every cell is text, so Excel never shortens a long number.
export function makeSpreadsheet(sheets) {
  const sheetXml = ({ rows, choices = {}, choiceRows = 0 }) => {
    const lists = Object.entries(choices);
    return `${XML}<worksheet xmlns="${MAIN}"><cols><col min="1" max="${rows[0].length}" width="24" style="1" customWidth="1"/></cols><sheetData>${
      rows.map((cells, r) => `<row r="${r + 1}">${cells.map((text, c) => (text === '' ? '' : `<c r="${letterOf(c)}${r + 1}" s="${r ? 1 : 2}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(text)}</t></is></c>`)).join('')}</row>`).join('')
    }</sheetData>${lists.length ? `<dataValidations count="${lists.length}">${
      lists.map(([c, source]) => `<dataValidation type="list" allowBlank="1" sqref="${letterOf(Number(c))}2:${letterOf(Number(c))}${choiceRows + 1}"><formula1>${escapeXml(source)}</formula1></dataValidation>`).join('')
    }</dataValidations>` : ''}</worksheet>`;
  };
  const each = (make) => sheets.map((sheet, i) => make(i + 1, sheet)).join('');
  return zip({
    '[Content_Types].xml': `${XML}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${each((n) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)}</Types>`,
    '_rels/.rels': `${XML}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${XML}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${each((n, { name }) => `<sheet name="${escapeXml(name)}" sheetId="${n}" r:id="rId${n}"/>`)}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${XML}<Relationships xmlns="${PACKAGE}/relationships">${each((n) => `<Relationship Id="rId${n}" Type="${REL}/worksheet" Target="worksheets/sheet${n}.xml"/>`)}<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${XML}<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="49" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/></cellXfs></styleSheet>`,
    ...Object.fromEntries(sheets.map((sheet, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(sheet)])),
  });
}

export function downloadFile(blob, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
