import "server-only";
import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import type { Document as XmlDocument, Element as XmlElement } from "@xmldom/xmldom";
import {
  cleanClinicalText,
  type ClinicalExpedienteData,
  type InformeValoracion,
  type ItemConExplicacion,
  type RegistroSesionesIndividuales,
  type SustanciaClave,
  type ValoracionInicial,
} from "@/lib/schemas/clinical-record";
import { getCustomDocxTemplatePath } from "./env";
import { EXPEDIENTE_TEMPLATE_BASE64 } from "./expediente-template-base64";

const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const XML_NS = "http://www.w3.org/XML/1998/namespace";

const FONT_FAMILY = "Arial";
const COLOR_HEADING = "000000";
const COLOR_BODY = "1F2937";
const BORDER_COLOR = "64748B";
const PRIMARY_SUBSTANCE_FILL = "F4B083";
const TITLE_SHADING = "D9D9D9";
const SUBHEADER_SHADING = "EAECEF";

const OPEN_QUESTIONS_PART_1: ReadonlyArray<{ row: number; question: string }> = [
  {
    row: 31,
    question:
      "¿Cuánto ha sido el lapso de tiempo más largo que se ha mantenido sin consumir?",
  },
  { row: 32, question: "¿Qué lo llevó a recaer?" },
  {
    row: 33,
    question:
      "¿A qué edad inició la ingestión de alcohol u otro tipo de drogas?",
  },
  {
    row: 34,
    question:
      "¿Cuál fue la razón principal de su inicio en el consumo de alcohol u otro tipo de drogas?",
  },
  {
    row: 35,
    question:
      "¿A qué edad el consumo se convirtió en un problema? ¿Qué estaba sucediendo en ese momento?",
  },
];

const OPEN_QUESTIONS_PART_2: ReadonlyArray<{ row: number; question: string }> = [
  {
    row: 58,
    question:
      "¿Cuáles problemas ha tenido por su forma de consumir, a nivel familiar, de pareja, laboral, social, judicial o económico?",
  },
  { row: 59, question: "¿Tiene dificultad para dormir?" },
  { row: 60, question: "¿Padece de pesadillas?" },
  { row: 61, question: "¿Se le dificulta socializar?" },
  { row: 62, question: "¿Quiénes son las personas que lo apoyan?" },
  {
    row: 63,
    question: "Actualmente, ¿tiene algún conflicto familiar o de pareja?",
  },
  { row: 64, question: "¿Cuál es la función del consumo en su vida?" },
  {
    row: 65,
    question:
      "¿Considera que necesita ayuda para dejar de beber o consumir otras drogas?",
  },
  { row: 66, question: "¿Cuál es su principal meta en este momento?" },
];

const SUBSTANCE_CELL_MAP: Record<
  SustanciaClave,
  { row: number; checkCol: number; labelCol: number }
> = {
  alcohol: { row: 15, checkCol: 1, labelCol: 2 },
  alucinogenos: { row: 15, checkCol: 3, labelCol: 4 },
  anfetaminas: { row: 16, checkCol: 1, labelCol: 2 },
  cocaina: { row: 16, checkCol: 3, labelCol: 4 },
  codeina: { row: 17, checkCol: 1, labelCol: 2 },
  crack: { row: 17, checkCol: 3, labelCol: 4 },
  inhalantes: { row: 18, checkCol: 1, labelCol: 2 },
  marihuana: { row: 18, checkCol: 3, labelCol: 4 },
  tabaco: { row: 19, checkCol: 1, labelCol: 2 },
  tranquilizantes: { row: 19, checkCol: 3, labelCol: 4 },
  otros: { row: 20, checkCol: 1, labelCol: 2 },
};

interface CellFormatOptions {
  align?: "left" | "center";
  vAlign?: "top" | "center";
  bold?: boolean;
  fontSizeHalfPt?: number;
  color?: string;
  bulleted?: boolean;
  spaceBefore?: number;
  spaceAfter?: number;
  lineSpacing?: number;
}

export class DocxExportError extends Error {
  constructor(message: string, public readonly cause?: unknown) {
    super(message);
    this.name = "DocxExportError";
  }
}

function getDirectChildrenByLocalName(
  parent: XmlElement,
  localName: string
): XmlElement[] {
  const result: XmlElement[] = [];
  for (let i = 0; i < parent.childNodes.length; i += 1) {
    const node = parent.childNodes.item(i);
    if (
      node &&
      node.nodeType === 1 &&
      (node as XmlElement).localName === localName
    ) {
      result.push(node as XmlElement);
    }
  }
  return result;
}

function getFirstDirectChild(
  parent: XmlElement,
  localName: string
): XmlElement | null {
  return getDirectChildrenByLocalName(parent, localName)[0] ?? null;
}

function removeDirectChildrenByLocalName(
  parent: XmlElement,
  localName: string
): void {
  const matches = getDirectChildrenByLocalName(parent, localName);
  for (const el of matches) {
    parent.removeChild(el);
  }
}

function getCell(
  rows: XmlElement[],
  rowIndex: number,
  colIndex: number
): XmlElement {
  const row = rows[rowIndex];
  if (!row) {
    throw new DocxExportError(
      `La plantilla .docx no contiene la fila esperada #${rowIndex}.`
    );
  }
  const cells = getDirectChildrenByLocalName(row, "tc");
  const cell = cells[colIndex];
  if (!cell) {
    throw new DocxExportError(
      `La plantilla .docx no contiene la celda esperada (${rowIndex}, ${colIndex}).`
    );
  }
  return cell;
}

/**
 * Inserta un hijo dentro de un contenedor de propiedades OOXML respetando el orden del esquema.
 */
function upsertOrderedChild(
  parent: XmlElement,
  newChild: XmlElement,
  order: readonly string[]
): void {
  const targetName = newChild.localName ?? "";
  if (targetName) {
    removeDirectChildrenByLocalName(parent, targetName);
  }

  const targetIdx = order.indexOf(targetName);
  if (targetIdx === -1) {
    parent.appendChild(newChild);
    return;
  }

  for (let i = 0; i < parent.childNodes.length; i += 1) {
    const node = parent.childNodes.item(i);
    if (!node || node.nodeType !== 1) continue;
    const existingName = (node as XmlElement).localName ?? "";
    const existingIdx = order.indexOf(existingName);
    if (existingIdx !== -1 && existingIdx > targetIdx) {
      parent.insertBefore(newChild, node);
      return;
    }
  }
  parent.appendChild(newChild);
}

const TBLPR_ORDER = [
  "tblStyle",
  "tblpPr",
  "tblOverlap",
  "bidiVisual",
  "tblStyleRowBandSize",
  "tblStyleColBandSize",
  "tblW",
  "jc",
  "tblCellSpacing",
  "tblInd",
  "tblBorders",
  "shd",
  "tblLayout",
  "tblCellMar",
  "tblLook",
] as const;

const TRPR_ORDER = ["cantSplit", "trHeight", "tblHeader", "jc"] as const;

const TCPR_ORDER = [
  "cnfStyle",
  "tcW",
  "gridSpan",
  "hMerge",
  "vMerge",
  "tcBorders",
  "shd",
  "noWrap",
  "tcMar",
  "textDirection",
  "tcFitText",
  "vAlign",
] as const;

const PPR_ORDER = [
  "pStyle",
  "keepNext",
  "keepLines",
  "pageBreakBefore",
  "numPr",
  "spacing",
  "ind",
  "jc",
  "rPr",
] as const;

function createCleanRunPr(
  doc: XmlDocument,
  opts: { bold?: boolean; fontSizeHalfPt?: number; color?: string } = {}
): XmlElement {
  const {
    bold = false,
    fontSizeHalfPt = 20,
    color = COLOR_BODY,
  } = opts;

  const rPr = doc.createElementNS(W_NS, "w:rPr");

  const rFonts = doc.createElementNS(W_NS, "w:rFonts");
  rFonts.setAttributeNS(W_NS, "w:ascii", FONT_FAMILY);
  rFonts.setAttributeNS(W_NS, "w:hAnsi", FONT_FAMILY);
  rFonts.setAttributeNS(W_NS, "w:cs", FONT_FAMILY);
  rFonts.setAttributeNS(W_NS, "w:eastAsia", FONT_FAMILY);
  rPr.appendChild(rFonts);

  if (bold) {
    rPr.appendChild(doc.createElementNS(W_NS, "w:b"));
    rPr.appendChild(doc.createElementNS(W_NS, "w:bCs"));
  }

  const colorEl = doc.createElementNS(W_NS, "w:color");
  colorEl.setAttributeNS(W_NS, "w:val", color);
  rPr.appendChild(colorEl);

  const sz = doc.createElementNS(W_NS, "w:sz");
  sz.setAttributeNS(W_NS, "w:val", String(fontSizeHalfPt));
  rPr.appendChild(sz);

  const szCs = doc.createElementNS(W_NS, "w:szCs");
  szCs.setAttributeNS(W_NS, "w:val", String(fontSizeHalfPt));
  rPr.appendChild(szCs);

  const lang = doc.createElementNS(W_NS, "w:lang");
  lang.setAttributeNS(W_NS, "w:val", "es-CR");
  rPr.appendChild(lang);

  return rPr;
}

function createTextRun(
  doc: XmlDocument,
  text: string,
  opts: { bold?: boolean; fontSizeHalfPt?: number; color?: string } = {}
): XmlElement {
  const r = doc.createElementNS(W_NS, "w:r");
  r.appendChild(createCleanRunPr(doc, opts));

  const t = doc.createElementNS(W_NS, "w:t");
  t.setAttributeNS(XML_NS, "xml:space", "preserve");
  t.appendChild(doc.createTextNode(text));
  r.appendChild(t);
  return r;
}

function createStyledParagraph(
  doc: XmlDocument,
  opts: {
    align?: "left" | "center";
    spaceBefore?: number;
    spaceAfter?: number;
    lineSpacing?: number;
    keepNext?: boolean;
    bulletIndent?: boolean;
    runStyle?: { bold?: boolean; fontSizeHalfPt?: number; color?: string };
  } = {}
): XmlElement {
  const p = doc.createElementNS(W_NS, "w:p");
  const pPr = doc.createElementNS(W_NS, "w:pPr");

  if (opts.keepNext) {
    pPr.appendChild(doc.createElementNS(W_NS, "w:keepNext"));
  }

  const spacing = doc.createElementNS(W_NS, "w:spacing");
  spacing.setAttributeNS(W_NS, "w:before", String(opts.spaceBefore ?? 20));
  spacing.setAttributeNS(W_NS, "w:after", String(opts.spaceAfter ?? 40));
  spacing.setAttributeNS(W_NS, "w:line", String(opts.lineSpacing ?? 276));
  spacing.setAttributeNS(W_NS, "w:lineRule", "auto");
  pPr.appendChild(spacing);

  if (opts.bulletIndent) {
    const ind = doc.createElementNS(W_NS, "w:ind");
    ind.setAttributeNS(W_NS, "w:left", "220");
    ind.setAttributeNS(W_NS, "w:hanging", "160");
    pPr.appendChild(ind);
  }

  const jc = doc.createElementNS(W_NS, "w:jc");
  jc.setAttributeNS(W_NS, "w:val", opts.align ?? "left");
  pPr.appendChild(jc);

  pPr.appendChild(createCleanRunPr(doc, opts.runStyle));
  p.appendChild(pPr);
  return p;
}

function setCellVAlign(
  doc: XmlDocument,
  cell: XmlElement,
  val: "top" | "center"
): void {
  let tcPr = getFirstDirectChild(cell, "tcPr");
  if (!tcPr) {
    tcPr = doc.createElementNS(W_NS, "w:tcPr");
    cell.insertBefore(tcPr, cell.firstChild);
  }
  const vAlign = doc.createElementNS(W_NS, "w:vAlign");
  vAlign.setAttributeNS(W_NS, "w:val", val);
  upsertOrderedChild(tcPr, vAlign, TCPR_ORDER);
}

function setCellShadingFill(
  doc: XmlDocument,
  cell: XmlElement,
  fillHex: string | null
): void {
  let tcPr = getFirstDirectChild(cell, "tcPr");
  if (!tcPr) {
    tcPr = doc.createElementNS(W_NS, "w:tcPr");
    cell.insertBefore(tcPr, cell.firstChild);
  }
  if (!fillHex) {
    removeDirectChildrenByLocalName(tcPr, "shd");
    return;
  }

  const shd = doc.createElementNS(W_NS, "w:shd");
  shd.setAttributeNS(W_NS, "w:val", "clear");
  shd.setAttributeNS(W_NS, "w:color", "auto");
  shd.setAttributeNS(W_NS, "w:fill", fillHex);
  upsertOrderedChild(tcPr, shd, TCPR_ORDER);
}

function clearCellParagraphs(cell: XmlElement): void {
  const existingParagraphs = getDirectChildrenByLocalName(cell, "p");
  for (const p of existingParagraphs) {
    cell.removeChild(p);
  }
}

function formatBulletLine(raw: string): string {
  const stripped = raw.replace(/^[•\-*▪–—]\s*/, "").trim();
  return stripped ? `• ${stripped}` : "";
}

function setCellParagraphs(
  doc: XmlDocument,
  cell: XmlElement,
  lines: string[],
  opts: CellFormatOptions = {}
): void {
  clearCellParagraphs(cell);
  setCellVAlign(doc, cell, opts.vAlign ?? "center");

  const runStyle = {
    bold: opts.bold ?? false,
    fontSizeHalfPt: opts.fontSizeHalfPt ?? 20,
    color: opts.color ?? COLOR_BODY,
  };

  const cleanedLines = lines
    .map((line) => (opts.bulleted ? formatBulletLine(line) : line.trim()))
    .filter((line) => line.length > 0);

  if (cleanedLines.length === 0) {
    const emptyP = createStyledParagraph(doc, {
      align: opts.align ?? "left",
      spaceBefore: opts.spaceBefore ?? 20,
      spaceAfter: opts.spaceAfter ?? 20,
      lineSpacing: opts.lineSpacing ?? 260,
      runStyle,
    });
    cell.appendChild(emptyP);
    return;
  }

  cleanedLines.forEach((line, idx) => {
    const isLast = idx === cleanedLines.length - 1;
    const p = createStyledParagraph(doc, {
      align: opts.align ?? "left",
      spaceBefore: idx === 0 ? (opts.spaceBefore ?? 20) : 20,
      spaceAfter: isLast ? (opts.spaceAfter ?? 30) : 50,
      lineSpacing: opts.lineSpacing ?? 276,
      bulletIndent: opts.bulleted ?? false,
      runStyle,
    });
    p.appendChild(createTextRun(doc, line, runStyle));
    cell.appendChild(p);
  });
}

function setCellText(
  doc: XmlDocument,
  cell: XmlElement,
  value: string | null | undefined,
  opts: CellFormatOptions = {}
): void {
  const cleaned = cleanClinicalText(value);
  if (!cleaned) {
    setCellParagraphs(doc, cell, [], opts);
    return;
  }
  const lines = cleaned.split(/\r?\n/);
  setCellParagraphs(doc, cell, lines, opts);
}

function setQuestionAndAnswerCell(
  doc: XmlDocument,
  cell: XmlElement,
  question: string,
  answer: string | null | undefined
): void {
  clearCellParagraphs(cell);
  setCellVAlign(doc, cell, "top");

  const cleanedAnswer = cleanClinicalText(answer);
  const answerLines = cleanedAnswer
    ? cleanedAnswer
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.length > 0)
    : [];

  // Pregunta en negrita claramente diferenciada
  const questionP = createStyledParagraph(doc, {
    align: "left",
    spaceBefore: 30,
    spaceAfter: answerLines.length > 0 ? 50 : 80,
    lineSpacing: 260,
    keepNext: answerLines.length > 0,
    runStyle: { bold: true, fontSizeHalfPt: 20, color: COLOR_HEADING },
  });
  questionP.appendChild(
    createTextRun(doc, question, {
      bold: true,
      fontSizeHalfPt: 20,
      color: COLOR_HEADING,
    })
  );
  cell.appendChild(questionP);

  if (answerLines.length > 0) {
    answerLines.forEach((line, idx) => {
      const isLast = idx === answerLines.length - 1;
      const ansP = createStyledParagraph(doc, {
        align: "left",
        spaceBefore: 0,
        spaceAfter: isLast ? 40 : 50,
        lineSpacing: 276,
        runStyle: { bold: false, fontSizeHalfPt: 20, color: COLOR_BODY },
      });
      ansP.appendChild(
        createTextRun(doc, line, {
          bold: false,
          fontSizeHalfPt: 20,
          color: COLOR_BODY,
        })
      );
      cell.appendChild(ansP);
    });
  } else {
    // Espacio en blanco limpio para lectura/escritura humana si no fue respondida
    const blankP = createStyledParagraph(doc, {
      align: "left",
      spaceBefore: 0,
      spaceAfter: 60,
      lineSpacing: 240,
      runStyle: { bold: false, fontSizeHalfPt: 20, color: COLOR_BODY },
    });
    cell.appendChild(blankP);
  }
}

function setRowCantSplit(doc: XmlDocument, row: XmlElement): void {
  let trPr = getFirstDirectChild(row, "trPr");
  if (!trPr) {
    trPr = doc.createElementNS(W_NS, "w:trPr");
    row.insertBefore(trPr, row.firstChild);
  }
  const cantSplit = doc.createElementNS(W_NS, "w:cantSplit");
  upsertOrderedChild(trPr, cantSplit, TRPR_ORDER);
}

function setRowKeepNext(doc: XmlDocument, row: XmlElement): void {
  const cells = getDirectChildrenByLocalName(row, "tc");
  for (const cell of cells) {
    const paragraphs = getDirectChildrenByLocalName(cell, "p");
    for (const p of paragraphs) {
      let pPr = getFirstDirectChild(p, "pPr");
      if (!pPr) {
        pPr = doc.createElementNS(W_NS, "w:pPr");
        p.insertBefore(pPr, p.firstChild);
      }
      const keepNext = doc.createElementNS(W_NS, "w:keepNext");
      upsertOrderedChild(pPr, keepNext, PPR_ORDER);
    }
  }
}

/**
 * Normaliza propiedades globales de una tabla:
 * - Centrada horizontalmente en la página (elimina tblInd negativo desfasado)
 * - Márgenes internos cómodos en todas las celdas
 * - Bordes consistentes y limpios
 * - Elimina cualquier resaltado amarillo (<w:highlight>) heredado de la plantilla
 * - Unifica tipografía Arial en etiquetas existentes
 */
function normalizeTableStyling(doc: XmlDocument, table: XmlElement): void {
  let tblPr = getFirstDirectChild(table, "tblPr");
  if (!tblPr) {
    tblPr = doc.createElementNS(W_NS, "w:tblPr");
    table.insertBefore(tblPr, table.firstChild);
  }

  // Quitar indentación negativa hecha a mano y centrar la tabla limpiamente
  removeDirectChildrenByLocalName(tblPr, "tblInd");
  const jc = doc.createElementNS(W_NS, "w:jc");
  jc.setAttributeNS(W_NS, "w:val", "center");
  upsertOrderedChild(tblPr, jc, TBLPR_ORDER);

  // Bordes finos y uniformes
  const tblBorders = doc.createElementNS(W_NS, "w:tblBorders");
  for (const side of ["top", "left", "bottom", "right", "insideH", "insideV"]) {
    const edge = doc.createElementNS(W_NS, `w:${side}`);
    edge.setAttributeNS(W_NS, "w:val", "single");
    edge.setAttributeNS(W_NS, "w:sz", "4");
    edge.setAttributeNS(W_NS, "w:space", "0");
    edge.setAttributeNS(W_NS, "w:color", BORDER_COLOR);
    tblBorders.appendChild(edge);
  }
  upsertOrderedChild(tblPr, tblBorders, TBLPR_ORDER);

  // Padding cómodo en todas las celdas para que el texto no toque los bordes
  const tblCellMar = doc.createElementNS(W_NS, "w:tblCellMar");
  const margins: ReadonlyArray<[string, string]> = [
    ["top", "90"],
    ["left", "130"],
    ["bottom", "90"],
    ["right", "130"],
  ];
  for (const [side, width] of margins) {
    const m = doc.createElementNS(W_NS, `w:${side}`);
    m.setAttributeNS(W_NS, "w:w", width);
    m.setAttributeNS(W_NS, "w:type", "dxa");
    tblCellMar.appendChild(m);
  }
  upsertOrderedChild(tblPr, tblCellMar, TBLPR_ORDER);

  // Limpiar <w:highlight> y normalizar fuente/tamaño en todos los nodos existentes de la tabla
  const highlights = table.getElementsByTagNameNS(W_NS, "highlight");
  for (let i = highlights.length - 1; i >= 0; i -= 1) {
    const h = highlights.item(i);
    if (h && h.parentNode) {
      h.parentNode.removeChild(h);
    }
  }

  const rows = getDirectChildrenByLocalName(table, "tr");
  rows.forEach((row, rowIdx) => {
    const isMainTitle = rowIdx === 0;
    const cells = getDirectChildrenByLocalName(row, "tc");
    for (const cell of cells) {
      const paragraphs = getDirectChildrenByLocalName(cell, "p");
      for (const p of paragraphs) {
        let pPr = getFirstDirectChild(p, "pPr");
        if (!pPr) {
          pPr = doc.createElementNS(W_NS, "w:pPr");
          p.insertBefore(pPr, p.firstChild);
        }

        const spacing = doc.createElementNS(W_NS, "w:spacing");
        spacing.setAttributeNS(W_NS, "w:before", isMainTitle ? "40" : "20");
        spacing.setAttributeNS(W_NS, "w:after", isMainTitle ? "40" : "30");
        spacing.setAttributeNS(W_NS, "w:line", "260");
        spacing.setAttributeNS(W_NS, "w:lineRule", "auto");
        upsertOrderedChild(pPr, spacing, PPR_ORDER);

        const runs = getDirectChildrenByLocalName(p, "r");
        for (const r of runs) {
          const existingRPr = getFirstDirectChild(r, "rPr");
          const wasBold = Boolean(
            existingRPr && getFirstDirectChild(existingRPr, "b")
          );
          const nextRPr = createCleanRunPr(doc, {
            bold: isMainTitle ? true : wasBold,
            fontSizeHalfPt: isMainTitle ? 26 : 20,
            color: COLOR_HEADING,
          });
          if (existingRPr) {
            r.replaceChild(nextRPr, existingRPr);
          } else {
            r.insertBefore(nextRPr, r.firstChild);
          }
        }
      }
    }
  });
}

function styleHeaderRow(
  doc: XmlDocument,
  row: XmlElement,
  fillHex: string,
  options: { isTitle?: boolean; keepWithNext?: boolean } = {}
): void {
  setRowCantSplit(doc, row);
  const cells = getDirectChildrenByLocalName(row, "tc");
  for (const cell of cells) {
    setCellShadingFill(doc, cell, fillHex);
    setCellVAlign(doc, cell, "center");
  }
  if (options.keepWithNext !== false) {
    setRowKeepNext(doc, row);
  }
}

function formatSignatureCell(
  doc: XmlDocument,
  cell: XmlElement,
  lines: string[]
): void {
  clearCellParagraphs(cell);
  setCellVAlign(doc, cell, "center");

  lines.forEach((line, idx) => {
    const p = createStyledParagraph(doc, {
      align: "center",
      spaceBefore: idx === 0 ? 340 : 40,
      spaceAfter: idx === lines.length - 1 ? 80 : 20,
      lineSpacing: 240,
      runStyle: { bold: true, fontSizeHalfPt: 20, color: COLOR_HEADING },
    });
    p.appendChild(
      createTextRun(doc, line, {
        bold: true,
        fontSizeHalfPt: 20,
        color: COLOR_HEADING,
      })
    );
    cell.appendChild(p);
  });
}

function formatExplainForTable(item: ItemConExplicacion): string {
  return cleanClinicalText(item.explique);
}

/**
 * Ordena los nodos entre tablas en el w:body:
 * - Elimina párrafos vacíos innecesarios y el punto "." suelto de la plantilla
 * - Inserta saltos de página limpios para que cada sección institucional comience en una hoja nueva
 */
function normalizeBodyPageBreaks(doc: XmlDocument, body: XmlElement): void {
  const tables = getDirectChildrenByLocalName(body, "tbl");
  if (tables.length < 3) return;

  // Eliminar todos los <w:p> directos del body (preservando tablas y <w:sectPr>)
  const directParagraphs = getDirectChildrenByLocalName(body, "p");
  for (const p of directParagraphs) {
    body.removeChild(p);
  }

  const createPageBreakParagraph = (): XmlElement => {
    const p = doc.createElementNS(W_NS, "w:p");
    const pPr = doc.createElementNS(W_NS, "w:pPr");
    const spacing = doc.createElementNS(W_NS, "w:spacing");
    spacing.setAttributeNS(W_NS, "w:before", "0");
    spacing.setAttributeNS(W_NS, "w:after", "0");
    pPr.appendChild(spacing);
    p.appendChild(pPr);

    const r = doc.createElementNS(W_NS, "w:r");
    const br = doc.createElementNS(W_NS, "w:br");
    br.setAttributeNS(W_NS, "w:type", "page");
    r.appendChild(br);
    p.appendChild(r);
    return p;
  };

  // Salto de página limpio antes de Tabla 2 (Informe de Valoración) y Tabla 3 (Registro de Sesiones)
  body.insertBefore(createPageBreakParagraph(), tables[1]);
  body.insertBefore(createPageBreakParagraph(), tables[2]);
}

/**
 * Limpia absolutamente todas las celdas editables y resaltados de las 3 tablas,
 * garantizando que NUNCA se filtren datos de ejemplo previos de la plantilla.
 */
function clearAllClinicalCells(doc: XmlDocument, tables: XmlElement[]): void {
  const t0Rows = getDirectChildrenByLocalName(tables[0], "tr");
  for (const col of [1, 3, 5])
    setCellText(doc, getCell(t0Rows, 1, col), "", { align: "center" });
  for (const col of [1, 3])
    setCellText(doc, getCell(t0Rows, 3, col), "", { align: "left" });
  for (const col of [1, 3, 5, 7])
    setCellText(doc, getCell(t0Rows, 4, col), "", { align: "center" });
  for (const col of [1, 3, 5])
    setCellText(doc, getCell(t0Rows, 5, col), "", { align: "center" });
  setCellText(doc, getCell(t0Rows, 5, 7), "Otro:", { align: "left" });
  for (const row of [6, 7, 8]) {
    for (const col of [1, 3])
      setCellText(doc, getCell(t0Rows, row, col), "", { align: "left" });
  }
  for (const row of [11, 12, 13]) {
    setCellText(doc, getCell(t0Rows, row, 1), "", {
      align: "left",
      vAlign: "top",
    });
  }
  for (let row = 15; row <= 19; row += 1) {
    setCellText(doc, getCell(t0Rows, row, 1), "", { align: "center" });
    setCellText(doc, getCell(t0Rows, row, 3), "", { align: "center" });
    for (const col of [1, 2, 3, 4]) {
      setCellShadingFill(doc, getCell(t0Rows, row, col), null);
    }
  }
  setCellText(doc, getCell(t0Rows, 20, 1), "", { align: "center" });
  setCellText(doc, getCell(t0Rows, 20, 2), "Otros:", { align: "left" });
  setCellShadingFill(doc, getCell(t0Rows, 20, 1), null);
  setCellShadingFill(doc, getCell(t0Rows, 20, 2), null);

  for (const row of [22, 23, 24, 25]) {
    setCellText(doc, getCell(t0Rows, row, 1), "", {
      align: "left",
      vAlign: "top",
    });
  }
  for (const row of [27, 28, 29]) {
    for (const col of [1, 3, 6]) {
      setCellText(doc, getCell(t0Rows, row, col), "", { align: "center" });
    }
  }
  setCellText(doc, getCell(t0Rows, 30, 1), "", { align: "left" });

  for (const q of OPEN_QUESTIONS_PART_1) {
    setQuestionAndAnswerCell(doc, getCell(t0Rows, q.row, 0), q.question, "");
  }
  for (let row = 38; row <= 47; row += 1) {
    setCellText(doc, getCell(t0Rows, row, 0), "", { align: "center" });
    setCellText(doc, getCell(t0Rows, row, 2), "", {
      align: "left",
      vAlign: "top",
    });
  }
  for (let row = 50; row <= 57; row += 1) {
    setCellText(doc, getCell(t0Rows, row, 0), "", { align: "center" });
    setCellText(doc, getCell(t0Rows, row, 2), "", {
      align: "left",
      vAlign: "top",
    });
  }
  for (const q of OPEN_QUESTIONS_PART_2) {
    setQuestionAndAnswerCell(doc, getCell(t0Rows, q.row, 0), q.question, "");
  }

  // Firma Tabla 1
  formatSignatureCell(doc, getCell(t0Rows, 67, 0), [
    "________________________________________",
    "FIRMA DEL PROFESIONAL",
  ]);
  setRowCantSplit(doc, t0Rows[67]);

  // Tabla 2: Informe de Valoración
  const t1Rows = getDirectChildrenByLocalName(tables[1], "tr");
  for (const row of [2, 4, 9, 13, 15]) {
    setCellText(doc, getCell(t1Rows, row, 0), "", {
      align: "left",
      vAlign: "top",
    });
  }
  for (const col of [0, 1, 2]) {
    setCellText(doc, getCell(t1Rows, 7, col), "", {
      align: "left",
      vAlign: "top",
    });
  }
  for (const col of [0, 1]) {
    setCellText(doc, getCell(t1Rows, 11, col), "", {
      align: "left",
      vAlign: "top",
    });
  }

  // Tabla 3: Registro de Sesiones Individuales
  const t2Rows = getDirectChildrenByLocalName(tables[2], "tr");
  for (const baseRow of [1, 4]) {
    setCellText(doc, getCell(t2Rows, baseRow, 1), "", { align: "center" });
    setCellText(doc, getCell(t2Rows, baseRow, 3), "", { align: "center" });
    setCellText(doc, getCell(t2Rows, baseRow, 5), "", { align: "left" });
    setCellText(doc, getCell(t2Rows, baseRow + 1, 1), "", {
      align: "left",
      vAlign: "top",
    });
    setCellText(doc, getCell(t2Rows, baseRow + 2, 1), "", {
      align: "left",
      vAlign: "top",
    });
  }
  setCellText(doc, getCell(t2Rows, 8, 0), "", {
    align: "left",
    vAlign: "top",
  });
  setCellText(doc, getCell(t2Rows, 10, 0), "", {
    align: "left",
    vAlign: "top",
  });
  formatSignatureCell(doc, getCell(t2Rows, 11, 0), [
    "___________________________________            _________________________",
    "FIRMA DEL PROFESIONAL                                         SELLO",
  ]);
  setRowCantSplit(doc, t2Rows[11]);
}

function applySectionPaginationRules(
  doc: XmlDocument,
  tables: XmlElement[]
): void {
  // Tabla 1: Valoración Inicial
  const t0Rows = getDirectChildrenByLocalName(tables[0], "tr");
  styleHeaderRow(doc, t0Rows[0], TITLE_SHADING, { isTitle: true });
  for (const r of [2, 9, 10, 21, 26, 37, 49]) {
    if (t0Rows[r]) styleHeaderRow(doc, t0Rows[r], SUBHEADER_SHADING);
  }
  for (const r of [14, 36, 48]) {
    if (t0Rows[r]) {
      setRowCantSplit(doc, t0Rows[r]);
      setRowKeepNext(doc, t0Rows[r]);
    }
  }
  // Evitar partir filas cortas en medio de un salto de página
  for (const r of [
    1, 3, 4, 5, 6, 7, 8, 15, 16, 17, 18, 19, 20, 27, 28, 29, 30, 38, 39, 40,
    41, 42, 43, 44, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 67,
  ]) {
    if (t0Rows[r]) setRowCantSplit(doc, t0Rows[r]);
  }

  // Tabla 2: Informe de Valoración
  const t1Rows = getDirectChildrenByLocalName(tables[1], "tr");
  styleHeaderRow(doc, t1Rows[0], TITLE_SHADING, { isTitle: true });
  for (const r of [1, 3, 5, 6, 8, 10, 12, 14]) {
    if (t1Rows[r]) styleHeaderRow(doc, t1Rows[r], SUBHEADER_SHADING);
  }

  // Tabla 3: Registro de Sesiones
  const t2Rows = getDirectChildrenByLocalName(tables[2], "tr");
  styleHeaderRow(doc, t2Rows[0], TITLE_SHADING, { isTitle: true });
  // Encabezados dinámicos de Evolución y Recomendaciones generales (penúltimos bloques)
  const evolucionHeaderIdx = t2Rows.length - 5;
  const recGenHeaderIdx = t2Rows.length - 3;
  if (t2Rows[evolucionHeaderIdx]) {
    styleHeaderRow(doc, t2Rows[evolucionHeaderIdx], SUBHEADER_SHADING);
  }
  if (t2Rows[recGenHeaderIdx]) {
    styleHeaderRow(doc, t2Rows[recGenHeaderIdx], SUBHEADER_SHADING);
  }
}

function populateValoracionInicialTable(
  doc: XmlDocument,
  table: XmlElement,
  data: ValoracionInicial
): void {
  const rows = getDirectChildrenByLocalName(table, "tr");

  // Encabezado
  setCellText(doc, getCell(rows, 1, 1), data.encabezado.fechaIngreso, {
    align: "center",
  });
  setCellText(doc, getCell(rows, 1, 3), data.encabezado.fechaValoracion, {
    align: "center",
  });
  setCellText(doc, getCell(rows, 1, 5), data.encabezado.numeroExpediente, {
    align: "center",
  });

  // Ficha de identificación
  const ficha = data.fichaIdentificacion;
  setCellText(doc, getCell(rows, 3, 1), ficha.nombre, { align: "left" });
  setCellText(doc, getCell(rows, 3, 3), ficha.cedula, { align: "left" });
  setCellText(doc, getCell(rows, 4, 1), ficha.nacionalidad, {
    align: "center",
  });
  setCellText(doc, getCell(rows, 4, 3), ficha.edad, { align: "center" });
  setCellText(doc, getCell(rows, 4, 5), ficha.sexo, { align: "center" });
  setCellText(doc, getCell(rows, 4, 7), ficha.fechaNacimiento, {
    align: "center",
  });

  setCellText(
    doc,
    getCell(rows, 5, 1),
    ficha.estadoCivil === "soltero" ? "X" : "",
    { align: "center", bold: true }
  );
  setCellText(
    doc,
    getCell(rows, 5, 3),
    ficha.estadoCivil === "casado" ? "X" : "",
    { align: "center", bold: true }
  );
  setCellText(
    doc,
    getCell(rows, 5, 5),
    ficha.estadoCivil === "divorciado" ? "X" : "",
    { align: "center", bold: true }
  );
  const otroEstadoCivil = cleanClinicalText(ficha.estadoCivilOtro);
  setCellText(
    doc,
    getCell(rows, 5, 7),
    ficha.estadoCivil === "otro" && otroEstadoCivil
      ? `Otro: ${otroEstadoCivil}`
      : "Otro:",
    { align: "left" }
  );

  setCellText(doc, getCell(rows, 6, 1), ficha.escolaridad, { align: "left" });
  setCellText(doc, getCell(rows, 6, 3), ficha.ocupacion, { align: "left" });
  setCellText(doc, getCell(rows, 7, 1), ficha.domicilio, { align: "left" });
  setCellText(doc, getCell(rows, 7, 3), ficha.telefono, { align: "left" });
  setCellText(doc, getCell(rows, 8, 1), ficha.contactoEmergenciaNombre, {
    align: "left",
  });
  setCellText(doc, getCell(rows, 8, 3), ficha.contactoEmergenciaTelefono, {
    align: "left",
  });

  // Antecedentes patológicos personales
  const pers = data.antecedentesPatologicos.personales;
  setCellText(doc, getCell(rows, 11, 1), pers.medicos, {
    align: "left",
    vAlign: "top",
  });
  setCellText(doc, getCell(rows, 12, 1), pers.psiquiatricos, {
    align: "left",
    vAlign: "top",
  });
  setCellText(doc, getCell(rows, 13, 1), pers.sociales, {
    align: "left",
    vAlign: "top",
  });

  // Sustancias consumidas + resaltado de sustancia de mayor consumo
  const sust = pers.sustanciasConsumidas;
  (Object.keys(SUBSTANCE_CELL_MAP) as SustanciaClave[]).forEach((key) => {
    const pos = SUBSTANCE_CELL_MAP[key];
    const consumed = sust[key];
    setCellText(
      doc,
      getCell(rows, pos.row, pos.checkCol),
      consumed ? "X" : "",
      { align: "center", bold: true }
    );
    const isPrimary = sust.sustanciaMayorConsumo === key;
    const fill = isPrimary ? PRIMARY_SUBSTANCE_FILL : null;
    setCellShadingFill(doc, getCell(rows, pos.row, pos.checkCol), fill);
    setCellShadingFill(doc, getCell(rows, pos.row, pos.labelCol), fill);
  });

  const otrosClean = cleanClinicalText(sust.otrosDetalle);
  const otrosDetail =
    sust.otros && otrosClean ? `Otros: ${otrosClean}` : "Otros:";
  setCellText(doc, getCell(rows, 20, 2), otrosDetail, { align: "left" });

  // Antecedentes familiares
  const fam = data.antecedentesPatologicos.familiares;
  setCellText(doc, getCell(rows, 22, 1), fam.medicos, {
    align: "left",
    vAlign: "top",
  });
  setCellText(doc, getCell(rows, 23, 1), fam.psiquiatricos, {
    align: "left",
    vAlign: "top",
  });
  setCellText(doc, getCell(rows, 24, 1), fam.sociales, {
    align: "left",
    vAlign: "top",
  });

  // Motivo de consulta
  setCellText(doc, getCell(rows, 25, 1), data.motivoConsulta, {
    align: "left",
    vAlign: "top",
  });

  // Entrevista de valoración
  const ent = data.entrevistaValoracion;
  setCellText(
    doc,
    getCell(rows, 27, 1),
    ent.haEstadoInternadoOtrasVeces === true ? "X" : "",
    { align: "center", bold: true }
  );
  setCellText(
    doc,
    getCell(rows, 27, 3),
    ent.haEstadoInternadoOtrasVeces === false ? "X" : "",
    { align: "center", bold: true }
  );
  setCellText(doc, getCell(rows, 27, 6), ent.numeroInternamientosPrevios, {
    align: "center",
  });

  setCellText(
    doc,
    getCell(rows, 28, 1),
    ent.seInternoVoluntariamente === true ? "X" : "",
    { align: "center", bold: true }
  );
  setCellText(
    doc,
    getCell(rows, 28, 3),
    ent.seInternoVoluntariamente === false ? "X" : "",
    { align: "center", bold: true }
  );
  setCellText(doc, getCell(rows, 28, 6), ent.razonInternamiento, {
    align: "left",
  });

  setCellText(
    doc,
    getCell(rows, 29, 1),
    ent.haIdoAGrupos12Pasos === true ? "X" : "",
    { align: "center", bold: true }
  );
  setCellText(
    doc,
    getCell(rows, 29, 3),
    ent.haIdoAGrupos12Pasos === false ? "X" : "",
    { align: "center", bold: true }
  );
  setCellText(doc, getCell(rows, 29, 6), ent.tiempoAsistencia12Pasos, {
    align: "center",
  });
  setCellText(doc, getCell(rows, 30, 1), ent.cualesGrupos12Pasos, {
    align: "left",
  });

  // Preguntas abiertas 1..5 (filas 31..35)
  const answersPart1 = [
    ent.lapsoMasLargoSinConsumir,
    ent.queLlevoARecaer,
    ent.edadInicioConsumo,
    ent.razonPrincipalInicio,
    ent.edadConsumoProblemaYContexto,
  ];
  OPEN_QUESTIONS_PART_1.forEach((q, idx) => {
    setQuestionAndAnswerCell(
      doc,
      getCell(rows, q.row, 0),
      q.question,
      answersPart1[idx]
    );
  });

  // 10 Experiencias adversas en la infancia (filas 38..47)
  const eai = ent.experienciasAdversasInfancia;
  const eaiItems: ItemConExplicacion[] = [
    eai.agresionViolenciaIntrafamiliar,
    eai.carenciaAfectiva,
    eai.abusoSexualOViolacion,
    eai.carenciaEconomica,
    eai.ambienteConsumo,
    eai.abandono,
    eai.problemasJudiciales,
    eai.fallecimientos,
    eai.accidentes,
    eai.bullying,
  ];
  eaiItems.forEach((item, idx) => {
    const row = 38 + idx;
    setCellText(doc, getCell(rows, row, 0), item.presente ? "X" : "", {
      align: "center",
      bold: true,
    });
    setCellText(doc, getCell(rows, row, 2), formatExplainForTable(item), {
      align: "left",
      vAlign: "top",
    });
  });

  // 8 Estados de ánimo más frecuentes (filas 50..57)
  const mood = ent.estadosAnimoFrecuentes;
  const moodItems: ItemConExplicacion[] = [
    mood.ansiedadAtaquesPanico,
    mood.bienestar,
    mood.culpa,
    mood.depresion,
    mood.enojo,
    mood.estadosCambiantes,
    mood.resentimiento,
    mood.verguenza,
  ];
  moodItems.forEach((item, idx) => {
    const row = 50 + idx;
    setCellText(doc, getCell(rows, row, 0), item.presente ? "X" : "", {
      align: "center",
      bold: true,
    });
    setCellText(doc, getCell(rows, row, 2), formatExplainForTable(item), {
      align: "left",
      vAlign: "top",
    });
  });

  // Preguntas abiertas finales (filas 58..66)
  const answersPart2 = [
    ent.problemasPorConsumo,
    ent.dificultadDormir,
    ent.padecePesadillas,
    ent.dificultadSocializar,
    ent.redDeApoyo,
    ent.conflictoFamiliarOParejaActual,
    ent.funcionDelConsumo,
    ent.consideraNecesitaAyuda,
    ent.metaPrincipalActual,
  ];
  OPEN_QUESTIONS_PART_2.forEach((q, idx) => {
    setQuestionAndAnswerCell(
      doc,
      getCell(rows, q.row, 0),
      q.question,
      answersPart2[idx]
    );
  });
}

function populateInformeValoracionTable(
  doc: XmlDocument,
  table: XmlElement,
  data: InformeValoracion
): void {
  const rows = getDirectChildrenByLocalName(table, "tr");
  const narrativeOpts: CellFormatOptions = {
    align: "left",
    vAlign: "top",
    spaceBefore: 30,
    spaceAfter: 50,
    lineSpacing: 276,
  };

  setCellText(doc, getCell(rows, 2, 0), data.historiaVida, narrativeOpts);
  setCellText(doc, getCell(rows, 4, 0), data.historiaConsumo, narrativeOpts);
  setCellText(
    doc,
    getCell(rows, 7, 0),
    data.patronesConsumo.inicio,
    narrativeOpts
  );
  setCellText(
    doc,
    getCell(rows, 7, 1),
    data.patronesConsumo.actual,
    narrativeOpts
  );
  setCellText(
    doc,
    getCell(rows, 7, 2),
    data.patronesConsumo.reaccion,
    narrativeOpts
  );
  setCellText(
    doc,
    getCell(rows, 9, 0),
    data.actitudGeneralExamenMental,
    narrativeOpts
  );

  const riesgosClean = data.factoresRiesgo
    .map((x) => cleanClinicalText(x))
    .filter((x) => x.length > 0);
  const protectoresClean = data.factoresProtectores
    .map((x) => cleanClinicalText(x))
    .filter((x) => x.length > 0);

  setCellParagraphs(doc, getCell(rows, 11, 0), riesgosClean, {
    ...narrativeOpts,
    bulleted: true,
  });
  setCellParagraphs(doc, getCell(rows, 11, 1), protectoresClean, {
    ...narrativeOpts,
    bulleted: true,
  });

  setCellText(
    doc,
    getCell(rows, 13, 0),
    data.impresionDiagnostica,
    narrativeOpts
  );
  setCellText(
    doc,
    getCell(rows, 15, 0),
    data.impresionMotivacional,
    narrativeOpts
  );
}

function populateRegistroSesionesTable(
  doc: XmlDocument,
  table: XmlElement,
  data: RegistroSesionesIndividuales
): void {
  let rows = getDirectChildrenByLocalName(table, "tr");
  const evolucionHeaderRow = rows[7];
  if (!evolucionHeaderRow) {
    throw new DocxExportError(
      "La Tabla 3 de la plantilla .docx no tiene la estructura esperada."
    );
  }

  // Si hay más de 2 sesiones individuales, clonamos el bloque de 3 filas (filas 4, 5, 6) antes de la fila de Evolución
  const extraSessionsNeeded = Math.max(0, data.sesiones.length - 2);
  if (extraSessionsNeeded > 0) {
    const templateRowHeader = rows[4];
    const templateRowObs = rows[5];
    const templateRowRec = rows[6];
    for (let i = 0; i < extraSessionsNeeded; i += 1) {
      table.insertBefore(templateRowHeader.cloneNode(true), evolucionHeaderRow);
      table.insertBefore(templateRowObs.cloneNode(true), evolucionHeaderRow);
      table.insertBefore(templateRowRec.cloneNode(true), evolucionHeaderRow);
    }
    rows = getDirectChildrenByLocalName(table, "tr");
  }

  const narrativeOpts: CellFormatOptions = {
    align: "left",
    vAlign: "top",
    spaceBefore: 30,
    spaceAfter: 50,
    lineSpacing: 276,
  };

  data.sesiones.forEach((session, idx) => {
    const baseRow = 1 + idx * 3;
    setCellText(doc, getCell(rows, baseRow, 1), session.numeroSesion, {
      align: "center",
    });
    setCellText(doc, getCell(rows, baseRow, 3), session.fecha, {
      align: "center",
    });
    setCellText(doc, getCell(rows, baseRow, 5), session.temasTrabajados, {
      align: "left",
    });
    setCellText(
      doc,
      getCell(rows, baseRow + 1, 1),
      session.observaciones,
      narrativeOpts
    );
    setCellText(
      doc,
      getCell(rows, baseRow + 2, 1),
      session.recomendaciones,
      narrativeOpts
    );
  });

  const totalSessionBlocks = Math.max(2, data.sesiones.length);
  const evolucionValueRow = 1 + totalSessionBlocks * 3 + 1;
  const recomendacionesGeneralesValueRow = evolucionValueRow + 2;

  setCellText(
    doc,
    getCell(rows, evolucionValueRow, 0),
    data.evolucionProceso,
    narrativeOpts
  );

  const recsClean = data.recomendacionesGenerales
    .map((x) => cleanClinicalText(x))
    .filter((x) => x.length > 0);
  setCellParagraphs(
    doc,
    getCell(rows, recomendacionesGeneralesValueRow, 0),
    recsClean,
    {
      ...narrativeOpts,
      bulleted: true,
    }
  );
}

/**
 * Genera el archivo .docx institucional limpio, consistente en formato, sin "No refiere"
 * y amigable para lectura e impresión humana.
 */
export async function generateClinicalExpedienteDocx(
  data: ClinicalExpedienteData
): Promise<Buffer> {
  const customTemplatePath = getCustomDocxTemplatePath();

  let templateBuffer: Buffer;
  if (customTemplatePath) {
    try {
      templateBuffer = await readFile(customTemplatePath);
    } catch (error) {
      throw new DocxExportError(
        `No se pudo leer la plantilla .docx institucional en: ${customTemplatePath}`,
        error
      );
    }
  } else {
    templateBuffer = Buffer.from(EXPEDIENTE_TEMPLATE_BASE64, "base64");
  }

  try {
    const zip = await JSZip.loadAsync(templateBuffer);
    const documentXmlFile = zip.file("word/document.xml");
    if (!documentXmlFile) {
      throw new DocxExportError(
        "La plantilla .docx es inválida: no contiene word/document.xml."
      );
    }

    const xmlContent = await documentXmlFile.async("string");
    const doc = new DOMParser().parseFromString(xmlContent, "application/xml");

    const body = doc.getElementsByTagNameNS(W_NS, "body").item(0);
    if (!body) {
      throw new DocxExportError(
        "La plantilla .docx es inválida: no contiene elemento w:body."
      );
    }

    const tables = getDirectChildrenByLocalName(body, "tbl");
    if (tables.length < 3) {
      throw new DocxExportError(
        `La plantilla .docx debe contener 3 tablas institucionales, pero se encontraron ${tables.length}.`
      );
    }

    // Paso 1: Normalizar estilos, bordes, márgenes internos y eliminar resaltados amarillos
    for (const table of tables) {
      normalizeTableStyling(doc, table);
    }

    // Paso 2: Limpiar cualquier residuo de ejemplo previo y formatear celdas base
    clearAllClinicalCells(doc, tables);

    // Paso 3: Poblar únicamente las secciones presentes en el expediente revisado
    if (data.valoracionInicial) {
      populateValoracionInicialTable(doc, tables[0], data.valoracionInicial);
    }
    if (data.informeValoracion) {
      populateInformeValoracionTable(doc, tables[1], data.informeValoracion);
    }
    if (data.registroSesiones) {
      populateRegistroSesionesTable(doc, tables[2], data.registroSesiones);
    }

    // Paso 4: Aplicar reglas de paginación, encabezados pegados al contenido y saltos de página limpios
    applySectionPaginationRules(doc, tables);
    normalizeBodyPageBreaks(doc, body);

    const serializedXml = new XMLSerializer().serializeToString(doc);
    zip.file("word/document.xml", serializedXml);

    return await zip.generateAsync({
      type: "nodebuffer",
      compression: "DEFLATE",
      compressionOptions: { level: 6 },
    });
  } catch (error) {
    if (error instanceof DocxExportError) {
      throw error;
    }
    throw new DocxExportError(
      "Error al generar el documento .docx del expediente clínico.",
      error
    );
  }
}
