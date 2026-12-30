// 엑셀(.xlsx) 파일 쓰기. 외부 라이브러리 없음. 묶는 일은 log/zip.js. DOM 없음(node 시험 가능).
// 칸: 글자·숫자 그대로, Date=날짜, {v:값, f:'SUM(A1:A3)', s:'모양 이름'}. 글자는 늘 글자칸으로 넣어 '='로 시작해도 수식이 되지 않는다.
import { zip } from '../log/zip.js';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const xml = s => [...String(s ?? '')].filter(c => { const n = c.codePointAt(0); return n === 9 || n === 10 || n === 13 || (n >= 32 && !(n >= 0xD800 && n <= 0xDFFF) && n !== 0xFFFE && n !== 0xFFFF); }).slice(0, 32000).join('').replace(/[&<>"]/g, c => ESC[c]);
/** 1 → A, 27 → AA */
export const col = n => { let s = ''; for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
const serial = d => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5) + 25569; // 엑셀 날짜 번호

// 모양: [글꼴, 채움, 테두리, 숫자 형식, 가로 맞춤, 줄바꿈]. 형식 164=돈, 165=수량, 166=날짜
const FMT = { 164: '#,##0', 165: '#,##0.00', 166: 'yyyy-mm-dd' };
const STYLES = {
  text: [0, 0, 1, 0, '', 1], center: [0, 0, 1, 0, 'center'], won: [0, 0, 1, 164], qty: [0, 0, 1, 165], date: [0, 0, 1, 166, 'center'],
  edit: [0, 3, 1, 164], editText: [0, 3, 1, 0, 'center'], head: [1, 2, 1, 0, 'center', 1], group: [1, 2, 1, 0], groupWon: [1, 2, 1, 164],
  sum: [1, 4, 2, 0], sumWon: [1, 4, 2, 164], title: [2, 0, 0, 0], note: [3, 0, 0, 0]
};
const NAMES = Object.keys(STYLES), styleId = s => { const i = NAMES.indexOf(s); if (i < 0) throw new Error('엑셀 모양 이름이 없어: ' + s); return i + 1; };
const font = (size, bold, color) => `<font>${bold ? '<b/>' : ''}<sz val="${size}"/><color rgb="${color}"/><name val="맑은 고딕"/><family val="2"/></font>`;
const fill = c => `<fill><patternFill patternType="solid"><fgColor rgb="${c}"/><bgColor indexed="64"/></patternFill></fill>`, side = (n, st) => `<${n} style="${st}"><color rgb="FFB9C2BC"/></${n}>`;
function stylesXML() {
  const xf = ([f, l, b, n, align = '', wrap]) => `<xf numFmtId="${n}" fontId="${f}" fillId="${l}" borderId="${b}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment${align ? ` horizontal="${align}"` : ''} vertical="center"${wrap ? ' wrapText="1"' : ''}/></xf>`;
  return `<styleSheet xmlns="${NS}"><numFmts count="3">${Object.entries(FMT).map(([i, f]) => `<numFmt numFmtId="${i}" formatCode="${f}"/>`).join('')}</numFmts>`
    + `<fonts count="4">${font(10, 0, 'FF1D2A24')}${font(10, 1, 'FF1D2A24')}${font(16, 1, 'FF1D2A24')}${font(10, 0, 'FF5E6B64')}</fonts>`
    + `<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill('FFE3EAE4')}${fill('FFFFF6D6')}${fill('FFD0DED4')}</fills>`
    + `<borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left', 'right', 'top', 'bottom'].map(n => side(n, 'thin')).join('')}<diagonal/></border><border>${side('left', 'thin')}${side('right', 'thin')}${side('top', 'medium')}${side('bottom', 'medium')}<diagonal/></border></borders>`
    + `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${NAMES.length + 1}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${Object.values(STYLES).map(xf).join('')}</cellXfs>`
    + `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
}
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PACK = 'http://schemas.openxmlformats.org/package/2006';
const CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml', HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

/** writeXLSX([{name, cols:[폭], rows:[[칸]], freeze:고정할 줄 수, filter:'A4:O50', lists:[{ref, items}], portrait}]) → Promise<Blob> */
export async function writeXLSX(sheets, { title = '', creator = '집짓기 설계실', now = new Date() } = {}) {
  const strings = new Map(), str = s => { const k = xml(s); if (!strings.has(k)) strings.set(k, strings.size); return strings.get(k); }; let used = 0;
  const cell = (c, r, i) => {
    if (c === null || c === undefined || c === '') return '';
    const o = typeof c === 'object' && !(c instanceof Date) ? c : { v: c }, ref = col(i + 1) + (r + 1), st = o.s ? ` s="${styleId(o.s)}"` : '', v = o.v instanceof Date ? serial(o.v) : o.v;
    if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`엑셀 ${ref} 칸이 숫자가 아니야`);
    if (o.f) return `<c r="${ref}"${st}${typeof v === 'string' ? ' t="str"' : ''}><f>${xml(o.f)}</f>${v === undefined || v === null ? '' : `<v>${xml(v)}</v>`}</c>`;
    if (typeof v === 'number') return `<c r="${ref}"${st}><v>${v}</v></c>`;
    if (v === null || v === undefined || v === '') return `<c r="${ref}"${st}/>`;
    used++; return `<c r="${ref}"${st} t="s"><v>${str(v)}</v></c>`;
  };
  const sheetXML = (s, n) => {
    const pane = s.freeze ? `<pane ySplit="${s.freeze}" topLeftCell="A${s.freeze + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft"/>` : '';
    const lists = (s.lists || []).map(l => `<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="${l.ref}"><formula1>"${xml(l.items.join(','))}"</formula1></dataValidation>`);
    return `<worksheet xmlns="${NS}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0"${n ? '' : ' tabSelected="1"'} workbookViewId="0">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="17"/>`
      + `<cols>${s.cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${s.rows.map((r, i) => `<row r="${i + 1}">${r.map((c, j) => cell(c, i, j)).join('')}</row>`).join('')}</sheetData>`
      + (s.filter ? `<autoFilter ref="${s.filter}"/>` : '') + (lists.length ? `<dataValidations count="${lists.length}">${lists.join('')}</dataValidations>` : '')
      + `<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" fitToWidth="1" fitToHeight="0" orientation="${s.portrait ? 'portrait' : 'landscape'}"/></worksheet>`;
  };
  const quote = n => `'${n.replace(/'/g, "''")}'`, abs = r => r.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2'), names = [];
  sheets.forEach((s, i) => {
    if (s.filter) names.push(`<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${xml(quote(s.name) + '!' + abs(s.filter))}</definedName>`);
    if (s.freeze) names.push(`<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${xml(`${quote(s.name)}!$${s.freeze}:$${s.freeze}`)}</definedName>`);
  });
  const body = sheets.map(sheetXML), rel = (id, type, target) => `<Relationship Id="${id}" Type="${type}" Target="${target}"/>`, part = (path, type) => `<Override PartName="${path}" ContentType="${type}"/>`, n = sheets.length;
  const files = [
    ['[Content_Types].xml', `<Types xmlns="${PACK}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${part('/xl/workbook.xml', CT + '.sheet.main+xml')}${sheets.map((_, i) => part(`/xl/worksheets/sheet${i + 1}.xml`, CT + '.worksheet+xml')).join('')}${part('/xl/styles.xml', CT + '.styles+xml')}${part('/xl/sharedStrings.xml', CT + '.sharedStrings+xml')}${part('/docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml')}</Types>`],
    ['_rels/.rels', `<Relationships xmlns="${PACK}/relationships">${rel('rId1', OFFICE + '/officeDocument', 'xl/workbook.xml')}${rel('rId2', PACK + '/relationships/metadata/core-properties', 'docProps/core.xml')}</Relationships>`],
    ['docProps/core.xml', `<cp:coreProperties xmlns:cp="${PACK}/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(title)}</dc:title><dc:creator>${xml(creator)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now.toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`],
    ['xl/workbook.xml', `<workbook xmlns="${NS}" xmlns:r="${OFFICE}"><bookViews><workbookView/></bookViews><sheets>${sheets.map((s, i) => `<sheet name="${xml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${names.length ? `<definedNames>${names.join('')}</definedNames>` : ''}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<Relationships xmlns="${PACK}/relationships">${sheets.map((_, i) => rel(`rId${i + 1}`, OFFICE + '/worksheet', `worksheets/sheet${i + 1}.xml`)).join('')}${rel(`rId${n + 1}`, OFFICE + '/styles', 'styles.xml')}${rel(`rId${n + 2}`, OFFICE + '/sharedStrings', 'sharedStrings.xml')}</Relationships>`],
    ['xl/styles.xml', stylesXML()],
    ['xl/sharedStrings.xml', `<sst xmlns="${NS}" count="${used}" uniqueCount="${strings.size}">${[...strings.keys()].map(s => `<si><t xml:space="preserve">${s}</t></si>`).join('')}</sst>`],
    ...body.map((b, i) => [`xl/worksheets/sheet${i + 1}.xml`, b])
  ];
  const blob = await zip(files.map(([name, text]) => ({ name, blob: new Blob([HEAD + text]) })));
  return new Blob([blob], { type: CT + '.sheet' });
}
