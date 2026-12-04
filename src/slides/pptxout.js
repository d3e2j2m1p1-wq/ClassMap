// ═══════════════════════════════════════════════
//  ClassMap Slides: writing a PowerPoint file (.pptx), on the device.
//  export.js lays each slide out exactly as Slides draws it and measures it into a "scene":
//  text boxes (real, editable text with its fonts, sizes, colours, bullets and links), pictures,
//  native tables, native charts (with their data in an embedded workbook, so "Edit data" works),
//  shapes and speaker notes. This file turns scenes into Office Open XML with JSZip.
//  PowerPoint, Keynote, Google Slides and LibreOffice all open the result.
//
//  scene = { w, h (design px), bg: { color } | { png: Blob }, notes, objects: [
//    { kind: 'text', x, y, w, h, rot, paras, fill, line, geom, radius, ins: [l,t,r,b], anchor, link },
//    { kind: 'pic', x, y, w, h, rot, png: Blob, crop: {l,t,r,b}, alt, link, radius },
//    { kind: 'table', x, y, w, h, cols: [w], rows: [{ h, cells: [{ paras, fill, ins, borders }] }] },
//    { kind: 'chart', x, y, w, h, chart: { kind, head, rows }, colors: [hex], fg, grid, font, size } ] }
//  para = { align, level, bullet: null | { char } | { num, start }, bulletColor, marL, indent,
//           spcBef, lnPct, runs: [{ t, b, i, u, s, caps, color, size, font, href } | { br: true, size }] }
//  Sizes are design pixels; `k` scales a slide into the PowerPoint page (fluid cards that run long).
// ═══════════════════════════════════════════════
import JSZip from 'jszip';

const EMU = 9525;                              // per CSS pixel (96 per inch)
const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
// XML text: escaped, and without the control characters XML 1.0 forbids
const x = s => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hex = c => (/^#?[0-9a-f]{6}$/i.test(c || '') ? c.replace('#', '').toUpperCase() : null);
const clr = c => (hex(c) ? `<a:solidFill><a:srgbClr val="${hex(c)}"/></a:solidFill>` : '');
const E = v => Math.round(v * EMU);
const relsXml = rels => `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.map(r => `<Relationship Id="${r.id}" Type="${r.type.startsWith('http') ? r.type : REL + '/' + r.type}" Target="${x(r.target)}"${r.external ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`;

// ── Text ──
function runXml(r, k, rel) {
  const sz = Math.max(100, Math.min(400000, Math.round((r.size || 24) * 0.75 * k * 100)));
  const attrs = `lang="${r.lang || 'en-US'}" sz="${sz}"${r.b ? ' b="1"' : ''}${r.i ? ' i="1"' : ''}${r.u ? ' u="sng"' : ''}${r.s ? ' strike="sngStrike"' : ''}${r.caps ? ' cap="all"' : ''} dirty="0"`;
  const font = r.font ? `<a:latin typeface="${x(r.font)}"/><a:cs typeface="${x(r.font)}"/>` : '';
  const link = r.href ? rel.link(r.href) : '';
  if (r.br) return `<a:br><a:rPr ${attrs}>${clr(r.color)}${font}</a:rPr></a:br>`;
  return `<a:r><a:rPr ${attrs}>${clr(r.color)}${font}${link}</a:rPr><a:t>${x(r.t)}</a:t></a:r>`;
}
function paraXml(p, k, rel) {
  const pa = [];
  if (p.marL) pa.push(`marL="${E(p.marL * k)}"`);
  if (p.indent) pa.push(`indent="${E(p.indent * k)}"`);
  pa.push(`algn="${{ center: 'ctr', right: 'r', end: 'r', justify: 'just' }[p.align] || 'l'}"`);
  let inner = '';
  if (p.lnPct) inner += `<a:lnSpc><a:spcPct val="${Math.round(Math.max(0.5, Math.min(3, p.lnPct)) * 100000)}"/></a:lnSpc>`;
  inner += `<a:spcBef><a:spcPts val="${Math.max(0, Math.round((p.spcBef || 0) * 0.75 * k * 100))}"/></a:spcBef>`;
  if (p.bullet) {
    if (p.bulletColor && hex(p.bulletColor)) inner += `<a:buClr><a:srgbClr val="${hex(p.bulletColor)}"/></a:buClr>`;
    if (p.bullet.num) inner += `<a:buFont typeface="+mj-lt"/><a:buAutoNum type="${p.bullet.num}"${p.bullet.start > 1 ? ` startAt="${p.bullet.start}"` : ''}/>`;
    else inner += `<a:buFont typeface="Arial"/><a:buChar char="${x(p.bullet.char || '•')}"/>`;
  } else inner += '<a:buNone/>';
  const runs = p.runs.filter(r => r.br || r.t);
  const last = p.runs[p.runs.length - 1] || {};
  const end = `<a:endParaRPr lang="en-US" sz="${Math.max(100, Math.round((last.size || p.size || 24) * 0.75 * k * 100))}" dirty="0">${clr(last.color)}</a:endParaRPr>`;
  return `<a:p><a:pPr ${pa.join(' ')}>${inner}</a:pPr>${runs.map(r => runXml(r, k, rel)).join('')}${end}</a:p>`;
}
const txBody = (o, k, rel, tag = 'p:txBody') => {
  const [l, t, r, b] = (o.ins || [0, 0, 0, 0]).map(v => E(v * k));
  const paras = o.paras?.length ? o.paras : [{ runs: [] }];
  return `<${tag}><a:bodyPr wrap="square" lIns="${l}" tIns="${t}" rIns="${r}" bIns="${b}" anchor="${o.anchor || 't'}" rtlCol="0"><a:noAutofit/></a:bodyPr><a:lstStyle/>${paras.map(p => paraXml(p, k, rel)).join('')}</${tag}>`;
};

const xfrm = (o, k, tag = 'a:xfrm') => `<${tag}${o.rot ? ` rot="${Math.round(o.rot * 60000)}"` : ''}><a:off x="${E(o.x * k)}" y="${E(o.y * k)}"/><a:ext cx="${Math.max(1, E(o.w * k))}" cy="${Math.max(1, E(o.h * k))}"/></${tag}>`;
// rounded corners as PowerPoint's corner size (adj = radius ÷ shorter side, in 1/100000)
const geom = (prst, o) => {
  const adj = prst === 'roundRect' && o.radius ? `<a:gd name="adj" fmla="val ${Math.round(Math.min(50000, (o.radius / Math.max(1, Math.min(o.w, o.h))) * 100000))}"/>` : '';
  return `<a:prstGeom prst="${prst}"><a:avLst>${adj}</a:avLst></a:prstGeom>`;
};
const lineXml = (c, w, k) => (hex(c) && w > 0 ? `<a:ln w="${E(w * k)}"><a:solidFill><a:srgbClr val="${hex(c)}"/></a:solidFill></a:ln>` : '<a:ln><a:noFill/></a:ln>');

function shapeXml(o, id, k, rel) {
  const prst = o.geom || (o.radius ? 'roundRect' : 'rect');
  const isBox = !o.fill && !o.line && !o.geom;
  const fill = hex(o.fill) ? clr(o.fill) : '<a:noFill/>';
  const name = isBox ? `TextBox ${id}` : `Shape ${id}`;
  const link = o.link ? rel.link(o.link) : '';
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"${o.alt ? ` descr="${x(o.alt)}"` : ''}>${link}</p:cNvPr><p:cNvSpPr${isBox ? ' txBox="1"' : ''}/><p:nvPr/></p:nvSpPr>`
    + `<p:spPr>${xfrm(o, k)}${geom(prst, o)}${fill}${lineXml(o.line, o.lineW || 1, k)}</p:spPr>${txBody(o, k, rel)}</p:sp>`;
}
function picXml(o, id, k, rel) {
  const rid = rel.media(o.png, o.ext || 'png');
  const c = o.crop || {};
  const src = c.l || c.t || c.r || c.b ? `<a:srcRect${['l', 't', 'r', 'b'].map(s => (c[s] ? ` ${s}="${Math.round(c[s] * 100000)}"` : '')).join('')}/>` : '<a:srcRect/>';
  const link = o.link ? rel.link(o.link) : '';
  return `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Picture ${id}" descr="${x(o.alt || '')}">${link}</p:cNvPr><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>`
    + `<p:blipFill><a:blip r:embed="${rid}"/>${src}<a:stretch><a:fillRect/></a:stretch></p:blipFill>`
    + `<p:spPr>${xfrm(o, k)}${geom(o.radius ? 'roundRect' : 'rect', o)}</p:spPr></p:pic>`;
}
function tableXml(o, id, k, rel) {
  const cols = o.cols.map(w => `<a:gridCol w="${E(w * k)}"/>`).join('');
  const ln = (tag, b) => (b && hex(b.c) && b.w > 0 ? `<a:${tag} w="${E(b.w * k)}"><a:solidFill><a:srgbClr val="${hex(b.c)}"/></a:solidFill></a:${tag}>` : `<a:${tag} w="0"><a:noFill/></a:${tag}>`);
  const rows = o.rows.map(r => `<a:tr h="${E(r.h * k)}">${r.cells.map(c => {
    const [l, t, rr, b] = (c.ins || [8, 4, 8, 4]).map(v => E(v * k));
    const body = txBody({ paras: c.paras, ins: [0, 0, 0, 0] }, k, rel, 'a:txBody').replace(/<a:bodyPr[^>]*>/, '<a:bodyPr>').replace('<a:noAutofit/>', '');
    const bd = c.borders || {};
    return `<a:tc>${body}<a:tcPr marL="${l}" marR="${rr}" marT="${t}" marB="${b}" anchor="${c.anchor || 'ctr'}">${ln('lnL', bd.l)}${ln('lnR', bd.r)}${ln('lnT', bd.t)}${ln('lnB', bd.b)}${hex(c.fill) ? clr(c.fill) : '<a:noFill/>'}</a:tcPr></a:tc>`;
  }).join('')}</a:tr>`).join('');
  return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="Table ${id}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>`
    + `${xfrm(o, k, 'p:xfrm')}<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="${o.header ? 1 : 0}" bandRow="0"/><a:tblGrid>${cols}</a:tblGrid>${rows}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
}
function chartFrameXml(o, id, k, rid) {
  return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="Chart ${id}"${o.alt ? ` descr="${x(o.alt)}"` : ''}/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr>${xfrm(o, k, 'p:xfrm')}`
    + `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="${rid}"/></a:graphicData></a:graphic></p:graphicFrame>`;
}

// ── Charts: the chart part, and its data as a small workbook ──
const colName = i => String.fromCharCode(65 + i);
const num = v => { const n = parseFloat(String(v ?? '').replace(/[,\s$€£¥]/g, '').replace(/%$/, '')); return Number.isFinite(n) ? n : null; };
function chartData(c) {
  const head = c.head || [''];
  const rows = (c.rows || []).filter(r => r.some(v => String(v).trim()));
  const series = head.slice(1).map((h, i) => ({ name: h || `Series ${i + 1}`, i: i + 1 })).filter(s => rows.some(r => num(r[s.i]) != null));
  return { rows, series: c.kind === 'pie' || c.kind === 'donut' ? series.slice(0, 1) : series };
}
export function chartXml(o) {
  const { rows, series } = chartData(o.chart);
  const n = rows.length;
  // Slides 18: columns, bars across, stacked, line, area, pie and donut are real PowerPoint charts
  const ck = o.chart.kind;
  const kind = ck === 'line' ? 'line' : ck === 'area' ? 'area' : ck === 'pie' || ck === 'donut' ? 'pie' : 'bar';
  const txt = (o.size || 14) * 0.75 * 100;
  const font = `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${Math.round(txt)}">${clr(o.fg)}${o.font ? `<a:latin typeface="${x(o.font)}"/>` : ''}</a:defRPr></a:pPr><a:endParaRPr lang="en-US"/></a:p></c:txPr>`;
  const cat = `<c:cat><c:strRef><c:f>Sheet1!$A$2:$A$${n + 1}</c:f><c:strCache><c:ptCount val="${n}"/>${rows.map((r, j) => `<c:pt idx="${j}"><c:v>${x(r[0])}</c:v></c:pt>`).join('')}</c:strCache></c:strRef></c:cat>`;
  const ser = series.map((s, si) => {
    const col = colName(s.i), color = o.colors[si % o.colors.length];
    const val = `<c:val><c:numRef><c:f>Sheet1!$${col}$2:$${col}$${n + 1}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${n}"/>${rows.map((r, j) => (num(r[s.i]) == null ? '' : `<c:pt idx="${j}"><c:v>${num(r[s.i])}</c:v></c:pt>`)).join('')}</c:numCache></c:numRef></c:val>`;
    const tx = `<c:tx><c:strRef><c:f>Sheet1!$${col}$1</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>${x(s.name)}</c:v></c:pt></c:strCache></c:strRef></c:tx>`;
    if (kind === 'pie') {
      const pts = rows.map((_, j) => `<c:dPt><c:idx val="${j}"/><c:bubble3D val="0"/><c:spPr>${clr(o.colors[j % o.colors.length])}<a:ln w="19050">${clr(o.bg) || '<a:noFill/>'}</a:ln></c:spPr></c:dPt>`).join('');
      return `<c:ser><c:idx val="${si}"/><c:order val="${si}"/>${tx}${pts}<c:dLbls><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${font}<c:showLegendKey val="0"/><c:showVal val="0"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="1"/><c:showBubbleSize val="0"/><c:showLeaderLines val="0"/></c:dLbls>${cat}${val}</c:ser>`;
    }
    if (kind === 'area') return `<c:ser><c:idx val="${si}"/><c:order val="${si}"/>${tx}<c:spPr><a:solidFill><a:srgbClr val="${hex(color) || '0E8A9E'}"><a:alpha val="${series.length > 1 ? 55000 : 70000}"/></a:srgbClr></a:solidFill><a:ln w="38100">${clr(color)}</a:ln></c:spPr>${cat}${val}</c:ser>`;
    if (kind === 'line') return `<c:ser><c:idx val="${si}"/><c:order val="${si}"/>${tx}<c:spPr><a:ln w="57150" cap="rnd">${clr(color)}<a:round/></a:ln></c:spPr><c:marker><c:symbol val="circle"/><c:size val="8"/><c:spPr>${clr(o.bg) || '<a:noFill/>'}<a:ln w="38100">${clr(color)}</a:ln></c:spPr></c:marker>${cat}${val}<c:smooth val="0"/></c:ser>`;
    const lbl = series.length === 1 && n <= 10 && ck !== 'stacked' ? `<c:dLbls><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${font}<c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>` : '';
    return `<c:ser><c:idx val="${si}"/><c:order val="${si}"/>${tx}<c:spPr>${clr(color)}</c:spPr><c:invertIfNegative val="0"/>${lbl}${cat}${val}</c:ser>`;
  }).join('');
  const across = ck === 'hbar';
  const axes = kind === 'pie' ? '' : `<c:catAx><c:axId val="111"/><c:scaling><c:orientation val="${across ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${across ? 'l' : 'b'}"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/><c:spPr><a:ln w="19050">${clr(o.grid) || '<a:noFill/>'}</a:ln></c:spPr>${font}<c:crossAx val="222"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>`
    + `<c:valAx><c:axId val="222"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="${across ? 'b' : 'l'}"/><c:majorGridlines><c:spPr><a:ln w="9525">${clr(o.grid) || '<a:noFill/>'}</a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${font}<c:crossAx val="111"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>`;
  const plot = kind === 'pie' ? (ck === 'donut' ? `<c:doughnutChart><c:varyColors val="1"/>${ser}<c:firstSliceAng val="0"/><c:holeSize val="55"/></c:doughnutChart>` : `<c:pieChart><c:varyColors val="1"/>${ser}<c:firstSliceAng val="0"/></c:pieChart>`)
    : kind === 'line' ? `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${ser}<c:marker val="1"/><c:axId val="111"/><c:axId val="222"/></c:lineChart>`
      : kind === 'area' ? `<c:areaChart><c:grouping val="standard"/><c:varyColors val="0"/>${ser}<c:axId val="111"/><c:axId val="222"/></c:areaChart>`
        : `<c:barChart><c:barDir val="${across ? 'bar' : 'col'}"/><c:grouping val="${ck === 'stacked' ? 'stacked' : 'clustered'}"/><c:varyColors val="0"/>${ser}<c:gapWidth val="${ck === 'stacked' ? 60 : 40}"/>${ck === 'stacked' ? '<c:overlap val="100"/>' : ''}<c:axId val="111"/><c:axId val="222"/></c:barChart>`;
  const legend = kind === 'pie' || series.length > 1 ? `<c:legend><c:legendPos val="${kind === 'pie' ? 'r' : 't'}"/><c:overlay val="0"/>${font}</c:legend>` : '';
  return `${HEAD}<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${REL}"><c:roundedCorners val="0"/>`
    + `<c:chart><c:autoTitleDeleted val="1"/><c:plotArea><c:layout/>${plot}${axes}<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr></c:plotArea>${legend}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>`
    + `<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${font}<c:externalData r:id="rId1"><c:autoUpdate val="0"/></c:externalData></c:chartSpace>`;
}
// The chart's numbers as a workbook, so PowerPoint's "Edit data" opens them
export async function chartWorkbook(c) {
  const { rows, series } = chartData(c);
  const head = c.head || [''];
  const cols = [0, ...series.map(s => s.i)];
  const cell = (ref, v, isNum) => (isNum ? `<c r="${ref}"><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t>${x(v)}</t></is></c>`);
  const sheetRows = [`<row r="1">${cols.map(i => cell(colName(i) + 1, head[i] || '', false)).join('')}</row>`,
    ...rows.map((r, j) => `<row r="${j + 2}">${cols.map(i => (i === 0 ? cell(colName(i) + (j + 2), r[0], false) : num(r[i]) == null ? '' : cell(colName(i) + (j + 2), num(r[i]), true))).join('')}</row>`)];
  const z = zip();
  z.file('[Content_Types].xml', `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`);
  z.file('_rels/.rels', relsXml([{ id: 'rId1', type: 'officeDocument', target: 'xl/workbook.xml' }]));
  z.file('xl/workbook.xml', `${HEAD}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>`);
  z.file('xl/_rels/workbook.xml.rels', relsXml([{ id: 'rId1', type: 'worksheet', target: 'worksheets/sheet1.xml' }, { id: 'rId2', type: 'styles', target: 'styles.xml' }]));
  z.file('xl/styles.xml', `${HEAD}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs></styleSheet>`);
  z.file('xl/worksheets/sheet1.xml', `${HEAD}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows.join('')}</sheetData></worksheet>`);
  return z.generateAsync({ type: 'uint8array' });
}

// ── The fixed parts: theme (the deck's colours and fonts), master, layout, notes master ──
function themeXml(name, t) {
  const c = v => `<a:srgbClr val="${hex(v) || '000000'}"/>`;
  const fs = (tag, f) => `<a:${tag}><a:latin typeface="${x(f)}"/><a:ea typeface=""/><a:cs typeface=""/></a:${tag}>`;
  const solid = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  return `${HEAD}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="${x(name)}"><a:themeElements><a:clrScheme name="${x(name)}">`
    + `<a:dk1>${c(t.fg)}</a:dk1><a:lt1>${c(t.bg)}</a:lt1><a:dk2>${c(t.h)}</a:dk2><a:lt2>${c(t.card)}</a:lt2>`
    + t.accents.slice(0, 6).map((v, i) => `<a:accent${i + 1}>${c(v)}</a:accent${i + 1}>`).join('')
    + `<a:hlink>${c(t.link)}</a:hlink><a:folHlink>${c(t.link)}</a:folHlink></a:clrScheme>`
    + `<a:fontScheme name="${x(name)}">${fs('majorFont', t.fontH)}${fs('minorFont', t.fontB)}</a:fontScheme>`
    + `<a:fmtScheme name="${x(name)}"><a:fillStyleLst>${solid}${solid}${solid}</a:fillStyleLst><a:lnStyleLst>`
    + [9525, 25400, 38100].map(w => `<a:ln w="${w}" cap="flat" cmpd="sng" algn="ctr">${solid}<a:prstDash val="solid"/></a:ln>`).join('')
    + `</a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst>${solid}${solid}${solid}</a:bgFillStyleLst></a:fmtScheme>`
    + '</a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>';
}
const emptyTree = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const CLRMAP = '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>';
const lvl = (i, sz, mj) => `<a:lvl${i}pPr marL="${(i - 1) * 457200}" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:defRPr sz="${sz}" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+${mj ? 'mj' : 'mn'}-lt"/><a:ea typeface="+${mj ? 'mj' : 'mn'}-ea"/><a:cs typeface="+${mj ? 'mj' : 'mn'}-cs"/></a:defRPr></a:lvl${i}pPr>`;
const MASTER = `${HEAD}<p:sldMaster ${NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>${emptyTree}</p:spTree></p:cSld>${CLRMAP}<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>`
  + `<p:txStyles><p:titleStyle>${lvl(1, 4400, true)}</p:titleStyle><p:bodyStyle>${lvl(1, 2800)}</p:bodyStyle><p:otherStyle>${lvl(1, 1800)}</p:otherStyle></p:txStyles></p:sldMaster>`;
const LAYOUT = `${HEAD}<p:sldLayout ${NS} type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>${emptyTree}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;
const notesMaster = (W, H) => `${HEAD}<p:notesMaster ${NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>${emptyTree}`
  + `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image Placeholder 1"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="${Math.round((6858000 - W) / 2)}" y="685800"/><a:ext cx="${W}" cy="${H}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln w="12700"><a:solidFill><a:srgbClr val="000000"/></a:solidFill></a:ln></p:spPr></p:sp>`
  + '<p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes Placeholder 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" sz="quarter" idx="3"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="685800" y="4343400"/><a:ext cx="5486400" cy="4114800"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0"/><a:lstStyle/><a:p><a:endParaRPr lang="en-US"/></a:p></p:txBody></p:sp>'
  + `</p:spTree></p:cSld>${CLRMAP}<p:notesStyle>${lvl(1, 1200)}</p:notesStyle></p:notesMaster>`;
const notesXml = text => `${HEAD}<p:notes ${NS}><p:cSld><p:spTree>${emptyTree}`
  + '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image Placeholder 1"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp>'
  + `<p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes Placeholder 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" sz="quarter" idx="3"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${String(text).split(/\r?\n/).map(l => `<a:p>${l ? `<a:r><a:rPr lang="en-US" dirty="0"/><a:t>${x(l)}</a:t></a:r>` : '<a:endParaRPr lang="en-US" dirty="0"/>'}</a:p>`).join('')}</p:txBody></p:sp>`
  + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>';

// ── The whole file ──
// opts = { title, author, lang, page: { w, h } (design px), theme: { name, fg, bg, h, card, accents, link, fontH, fontB } }
// no folder entries in the zip: some cloud services refuse files that have them
const zip = () => { const z = new JSZip(); const f = z.file.bind(z); z.file = (n, d, o) => (d === undefined ? f(n) : f(n, d, { createFolders: false, ...o })); return z; };

// A slide's transition as PowerPoint knows it (Flip, Cube and Magic Move become a fade there),
// and "next slide by itself after N seconds". Animations stay in ClassMap.
const TRANSITION_XML = {
  fade: '<p:fade/>', black: '<p:fade thruBlk="1"/>', 'push-left': '<p:push dir="l"/>', 'push-up': '<p:push dir="u"/>',
  'cover-left': '<p:cover dir="l"/>', 'cover-up': '<p:cover dir="u"/>', uncover: '<p:pull dir="l"/>', 'wipe-right': '<p:wipe dir="r"/>',
  'wipe-down': '<p:wipe dir="d"/>', split: '<p:split orient="vert" dir="out"/>', circle: '<p:circle/>', zoom: '<p:zoom/>', 'zoom-out': '<p:zoom dir="out"/>',
  flip: '<p:fade/>', cube: '<p:fade/>', morph: '<p:fade/>',
};
function transitionXml(sc) {
  const tr = sc.transition, kind = tr && TRANSITION_XML[tr.kind];
  const adv = sc.advance > 0 ? ` advTm="${Math.round(sc.advance * 1000)}"` : '';
  if (!kind && !adv) return '';
  const spd = { fast: 'fast', slow: 'slow' }[tr?.speed] || 'med';
  return `<p:transition spd="${spd}"${adv}>${kind || ''}</p:transition>`;
}

export async function writePptx(scenes, opts) {
  const z = zip();
  const W = E(opts.page.w), H = E(opts.page.h);
  const media = [], charts = [], types = new Set(['png']);
  let mediaN = 0, chartN = 0;
  const slideIds = scenes.map((_, i) => 256 + i);
  const slideRels = [];

  for (let si = 0; si < scenes.length; si++) {
    const sc = scenes[si];
    const k = sc.k || 1;
    const rels = [{ id: 'rId1', type: 'slideLayout', target: '../slideLayouts/slideLayout1.xml' }];
    const add = (type, target, external) => { const id = 'rId' + (rels.length + 1); rels.push({ id, type, target, external }); return id; };
    const linkIds = new Map();
    const rel = {
      media(blob, ext = 'png') {
        mediaN++; types.add(ext);
        const name = `image${mediaN}.${ext}`;
        media.push([name, blob]);
        return add('image', '../media/' + name);
      },
      // a link: a web address, or another slide of the deck (#slide=<id>)
      link(href) {
        if (linkIds.has(href)) return linkIds.get(href);
        let out;
        const m = /^#slide=(.+)$/.exec(href);
        if (m) {
          const j = opts.slideIndex?.(m[1]) ?? -1;
          out = j >= 0 ? `<a:hlinkClick r:id="${add('slide', `slide${j + 1}.xml`)}" action="ppaction://hlinksldjump"/>` : '';
        } else if (/^(https?:|mailto:)/i.test(href)) out = `<a:hlinkClick r:id="${add('hyperlink', href, true)}"/>`;
        else out = '';
        linkIds.set(href, out);
        return out;
      },
    };
    let id = 1, body = '';
    for (const o of sc.objects) {
      id++;
      if (o.kind === 'text') body += shapeXml(o, id, k, rel);
      else if (o.kind === 'pic') body += picXml(o, id, k, rel);
      else if (o.kind === 'table') body += tableXml(o, id, k, rel);
      else if (o.kind === 'chart') {
        chartN++;
        charts.push([chartN, o]);
        body += chartFrameXml(o, id, k, add('chart', `../charts/chart${chartN}.xml`));
      }
    }
    let bg = '';
    if (sc.bg?.png) bg = `<p:bg><p:bgPr><a:blipFill dpi="0" rotWithShape="1"><a:blip r:embed="${rel.media(sc.bg.png)}"/><a:srcRect/><a:stretch><a:fillRect/></a:stretch></a:blipFill><a:effectLst/></p:bgPr></p:bg>`;
    else if (hex(sc.bg?.color)) bg = `<p:bg><p:bgPr>${clr(sc.bg.color)}<a:effectLst/></p:bgPr></p:bg>`;
    if (sc.notes) add('notesSlide', `../notesSlides/notesSlide${si + 1}.xml`);
    z.file(`ppt/slides/slide${si + 1}.xml`, `${HEAD}<p:sld ${NS}><p:cSld>${bg}<p:spTree>${emptyTree}${body}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>${transitionXml(sc)}</p:sld>`);
    z.file(`ppt/slides/_rels/slide${si + 1}.xml.rels`, relsXml(rels));
    if (sc.notes) {
      z.file(`ppt/notesSlides/notesSlide${si + 1}.xml`, notesXml(sc.notes));
      z.file(`ppt/notesSlides/_rels/notesSlide${si + 1}.xml.rels`, relsXml([{ id: 'rId1', type: 'notesMaster', target: '../notesMasters/notesMaster1.xml' }, { id: 'rId2', type: 'slide', target: `../slides/slide${si + 1}.xml` }]));
    }
    slideRels.push(si);
  }
  for (const [name, blob] of media) z.file('ppt/media/' + name, blob);
  for (const [n, o] of charts) {
    z.file(`ppt/charts/chart${n}.xml`, chartXml(o));
    z.file(`ppt/charts/_rels/chart${n}.xml.rels`, relsXml([{ id: 'rId1', type: 'package', target: `../embeddings/Microsoft_Excel_Worksheet${n}.xlsx` }]));
    z.file(`ppt/embeddings/Microsoft_Excel_Worksheet${n}.xlsx`, await chartWorkbook(o.chart));
  }

  // presentation, its parts and the package
  const presRels = [{ id: 'rId1', type: 'slideMaster', target: 'slideMasters/slideMaster1.xml' }, { id: 'rId2', type: 'notesMaster', target: 'notesMasters/notesMaster1.xml' },
    { id: 'rId3', type: 'presProps', target: 'presProps.xml' }, { id: 'rId4', type: 'viewProps', target: 'viewProps.xml' }, { id: 'rId5', type: 'theme', target: 'theme/theme1.xml' },
    { id: 'rId6', type: 'tableStyles', target: 'tableStyles.xml' }, ...scenes.map((_, i) => ({ id: 'rId' + (7 + i), type: 'slide', target: `slides/slide${i + 1}.xml` }))];
  z.file('ppt/_rels/presentation.xml.rels', relsXml(presRels));
  const notesW = Math.round(Math.min(4572000, 3429000 * (W / H))), notesH = Math.round(notesW * (H / W));
  z.file('ppt/presentation.xml', `${HEAD}<p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:notesMasterIdLst><p:notesMasterId r:id="rId2"/></p:notesMasterIdLst>`
    + `<p:sldIdLst>${scenes.map((_, i) => `<p:sldId id="${slideIds[i]}" r:id="rId${7 + i}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${W}" cy="${H}"/><p:notesSz cx="6858000" cy="9144000"/>`
    + `<p:defaultTextStyle><a:defPPr><a:defRPr lang="${x(opts.lang || 'en-US')}"/></a:defPPr>${lvl(1, 1800)}</p:defaultTextStyle></p:presentation>`);
  z.file('ppt/presProps.xml', `${HEAD}<p:presentationPr ${NS}/>`);
  z.file('ppt/viewProps.xml', `${HEAD}<p:viewPr ${NS}><p:normalViewPr><p:restoredLeft sz="15620"/><p:restoredTop sz="94660"/></p:normalViewPr><p:gridSpacing cx="76200" cy="76200"/></p:viewPr>`);
  z.file('ppt/tableStyles.xml', `${HEAD}<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>`);
  z.file('ppt/theme/theme1.xml', themeXml(opts.theme.name || 'ClassMap', opts.theme));
  z.file('ppt/theme/theme2.xml', themeXml('Notes', { ...opts.theme, fg: '#000000', bg: '#FFFFFF', h: '#000000', card: '#EEEEEE' }));
  z.file('ppt/slideMasters/slideMaster1.xml', MASTER);
  z.file('ppt/slideMasters/_rels/slideMaster1.xml.rels', relsXml([{ id: 'rId1', type: 'slideLayout', target: '../slideLayouts/slideLayout1.xml' }, { id: 'rId2', type: 'theme', target: '../theme/theme1.xml' }]));
  z.file('ppt/slideLayouts/slideLayout1.xml', LAYOUT);
  z.file('ppt/slideLayouts/_rels/slideLayout1.xml.rels', relsXml([{ id: 'rId1', type: 'slideMaster', target: '../slideMasters/slideMaster1.xml' }]));
  z.file('ppt/notesMasters/notesMaster1.xml', notesMaster(notesW, notesH));
  z.file('ppt/notesMasters/_rels/notesMaster1.xml.rels', relsXml([{ id: 'rId1', type: 'theme', target: '../theme/theme2.xml' }]));

  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  z.file('docProps/core.xml', `${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${x(opts.title)}</dc:title><dc:creator>${x(opts.author || '')}</dc:creator><dc:language>${x(opts.lang || 'en-US')}</dc:language><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`);
  z.file('docProps/app.xml', `${HEAD}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>ClassMap Slides</Application><Slides>${scenes.length}</Slides><Notes>${scenes.filter(s => s.notes).length}</Notes></Properties>`);
  z.file('_rels/.rels', relsXml([{ id: 'rId1', type: 'officeDocument', target: 'ppt/presentation.xml' },
    { id: 'rId2', type: 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', target: 'docProps/core.xml' },
    { id: 'rId3', type: 'extended-properties', target: 'docProps/app.xml' }]));
  const MIME = { png: 'image/png', jpeg: 'image/jpeg', jpg: 'image/jpeg', gif: 'image/gif' };
  const P = 'application/vnd.openxmlformats-officedocument.presentationml.';
  z.file('[Content_Types].xml', `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>`
    + [...types].map(t => `<Default Extension="${t}" ContentType="${MIME[t]}"/>`).join('')
    + (charts.length ? '<Default Extension="xlsx" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"/>' : '')
    + `<Override PartName="/ppt/presentation.xml" ContentType="${P}presentation.main+xml"/><Override PartName="/ppt/presProps.xml" ContentType="${P}presProps+xml"/><Override PartName="/ppt/viewProps.xml" ContentType="${P}viewProps+xml"/><Override PartName="/ppt/tableStyles.xml" ContentType="${P}tableStyles+xml"/>`
    + `<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="${P}slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="${P}slideLayout+xml"/><Override PartName="/ppt/notesMasters/notesMaster1.xml" ContentType="${P}notesMaster+xml"/>`
    + '<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/ppt/theme/theme2.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>'
    + scenes.map((s, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="${P}slide+xml"/>${s.notes ? `<Override PartName="/ppt/notesSlides/notesSlide${i + 1}.xml" ContentType="${P}notesSlide+xml"/>` : ''}`).join('')
    + charts.map(([n]) => `<Override PartName="/ppt/charts/chart${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`).join('')
    + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>');
  return z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', compression: 'DEFLATE' });
}
