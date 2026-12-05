import "server-only";
import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import type { Document as XmlDocument, Element as XmlElement } from "@xmldom/xmldom";
import {
  NO_REFIERE,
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
const PRIMARY_SUBSTANCE_FILL = "F4B083";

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
      "¿A qué edad inicio la ingestión de alcohol u otro tipo de drogas?",
  },
  {
    row: 34,
    question:
      "¿Cuál fue la razón principal de su inicio en el consumo de alcohol u otro tipo de drogas?",
  },
  {
    row: 35,
    question:
      "¿A qué edad, el consumo se convirtió en un problema? ¿Qué estaba sucediendo en ese momento?",
  },
];

const OPEN_QUESTIONS_PART_2: ReadonlyArray<{ row: number; question: string }> = [
  {
    row: 58,
    question:
      "¿Cuáles problemas ha tenido por su forma de consumir, a nivel familiar, de pareja, laboral, social, judicial u económica?",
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

function getCell(rows: XmlElement[], rowIndex: number, colIndex: number): XmlElement {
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

function extractRunPropertiesTemplate(
  paragraph: XmlElement
): XmlElement | null {
  const firstRun = getFirstDirectChild(paragraph, "r");
  if (firstRun) {
    const runPr = getFirstDirectChild(firstRun, "rPr");
    if (runPr) {
      return runPr.cloneNode(true) as XmlElement;
    }
  }
  const pPr = getFirstDirectChild(paragraph, "pPr");
  if (pPr) {
    const pRunPr = getFirstDirectChild(pPr, "rPr");
    if (pRunPr) {
      return pRunPr.cloneNode(true) as XmlElement;
    }
  }
  return null;
}

function createTextRun(
  doc: XmlDocument,
  text: string,
  rPrTemplate: XmlElement | null,
  forceNormalWeight = false
): XmlElement {
  const r = doc.createElementNS(W_NS, "w:r");
  if (rPrTemplate) {
    const clonedRPr = rPrTemplate.cloneNode(true) as XmlElement;
    if (forceNormalWeight) {
      const boldNodes = getDirectChildrenByLocalName(clonedRPr, "b");
      for (const b of boldNodes) {
        clonedRPr.removeChild(b);
      }
    }
    r.appendChild(clonedRPr);
  }
  const t = doc.createElementNS(W_NS, "w:t");
  t.setAttributeNS(XML_NS, "xml:space", "preserve");
  t.appendChild(doc.createTextNode(text));
  r.appendChild(t);
  return r;
}

function clearParagraphContent(paragraph: XmlElement): void {
  for (let i = paragraph.childNodes.length - 1; i >= 0; i -= 1) {
    const child = paragraph.childNodes.item(i);
    if (!child) continue;
    if (child.nodeType === 1 && (child as XmlElement).localName === "pPr") {
      continue;
    }
    paragraph.removeChild(child);
  }
}

function setCellParagraphs(
  doc: XmlDocument,
  cell: XmlElement,
  lines: string[]
): void {
  const existingParagraphs = getDirectChildrenByLocalName(cell, "p");
  const baseParagraph =
    existingParagraphs[0] ?? cell.appendChild(doc.createElementNS(W_NS, "w:p"));
  const pPrTemplate = getFirstDirectChild(baseParagraph, "pPr");
  const rPrTemplate = extractRunPropertiesTemplate(baseParagraph);

  for (let i = existingParagraphs.length - 1; i >= 1; i -= 1) {
    cell.removeChild(existingParagraphs[i]);
  }
  clearParagraphContent(baseParagraph);

  const normalizedLines = lines.length > 0 ? lines : [""];
  normalizedLines.forEach((line, index) => {
    const targetParagraph =
      index === 0
        ? baseParagraph
        : (() => {
            const p = doc.createElementNS(W_NS, "w:p");
            if (pPrTemplate) {
              p.appendChild(pPrTemplate.cloneNode(true));
            }
            cell.appendChild(p);
            return p;
          })();

    if (line.length > 0) {
      targetParagraph.appendChild(createTextRun(doc, line, rPrTemplate));
    }
  });
}

function setCellText(
  doc: XmlDocument,
  cell: XmlElement,
  value: string | null | undefined
): void {
  const cleaned = (value ?? "").trim();
  if (!cleaned) {
    setCellParagraphs(doc, cell, [""]);
    return;
  }
  const lines = cleaned.split(/\r?\n/);
  setCellParagraphs(doc, cell, lines);
}

function setQuestionAndAnswerCell(
  doc: XmlDocument,
  cell: XmlElement,
  question: string,
  answer: string | null | undefined
): void {
  const existingParagraphs = getDirectChildrenByLocalName(cell, "p");
  const baseParagraph =
    existingParagraphs[0] ?? cell.appendChild(doc.createElementNS(W_NS, "w:p"));
  const rPrTemplate = extractRunPropertiesTemplate(baseParagraph);

  for (let i = existingParagraphs.length - 1; i >= 1; i -= 1) {
    cell.removeChild(existingParagraphs[i]);
  }
  clearParagraphContent(baseParagraph);

  // Pregunta institucional original
  baseParagraph.appendChild(createTextRun(doc, question, rPrTemplate));

  const cleanedAnswer = (answer ?? "").trim();
  if (cleanedAnswer) {
    const answerLines = cleanedAnswer.split(/\r?\n/);
    for (const line of answerLines) {
      const brRun = doc.createElementNS(W_NS, "w:r");
      if (rPrTemplate) {
        brRun.appendChild(rPrTemplate.cloneNode(true));
      }
      brRun.appendChild(doc.createElementNS(W_NS, "w:br"));
      baseParagraph.appendChild(brRun);

      if (line.length > 0) {
        baseParagraph.appendChild(createTextRun(doc, line, rPrTemplate, true));
      }
    }
  }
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
  let shd = getFirstDirectChild(tcPr, "shd");
  if (!fillHex) {
    if (shd) {
      shd.setAttributeNS(W_NS, "w:val", "clear");
      shd.setAttributeNS(W_NS, "w:color", "auto");
      shd.setAttributeNS(W_NS, "w:fill", "auto");
      shd.removeAttributeNS(W_NS, "themeFill");
      shd.removeAttributeNS(W_NS, "themeFillTint");
      shd.removeAttributeNS(W_NS, "themeFillShade");
    }
    return;
  }

  if (!shd) {
    shd = doc.createElementNS(W_NS, "w:shd");
    tcPr.appendChild(shd);
  }
  shd.setAttributeNS(W_NS, "w:val", "clear");
  shd.setAttributeNS(W_NS, "w:color", "auto");
  shd.setAttributeNS(W_NS, "w:fill", fillHex);
  shd.removeAttributeNS(W_NS, "themeFill");
  shd.removeAttributeNS(W_NS, "themeFillTint");
  shd.removeAttributeNS(W_NS, "themeFillShade");
}

function formatExplainForTable(item: ItemConExplicacion): string {
  const cleaned = item.explique.trim();
  if (!item.presente && (!cleaned || cleaned === NO_REFIERE)) {
    return "";
  }
  return cleaned;
}

/**
 * Limpia absolutamente todas las celdas editables y resaltados de las 3 tablas,
 * garantizando que NUNCA se filtren datos de ejemplo previos de la plantilla.
 */
function clearAllClinicalCells(doc: XmlDocument, tables: XmlElement[]): void {
  const t0Rows = getDirectChildrenByLocalName(tables[0], "tr");
  for (const col of [1, 3, 5]) setCellText(doc, getCell(t0Rows, 1, col), "");
  for (const col of [1, 3]) setCellText(doc, getCell(t0Rows, 3, col), "");
  for (const col of [1, 3, 5, 7]) setCellText(doc, getCell(t0Rows, 4, col), "");
  for (const col of [1, 3, 5]) setCellText(doc, getCell(t0Rows, 5, col), "");
  setCellText(doc, getCell(t0Rows, 5, 7), "Otro: ");
  for (const row of [6, 7, 8]) {
    for (const col of [1, 3]) setCellText(doc, getCell(t0Rows, row, col), "");
  }
  for (const row of [11, 12, 13]) {
    setCellText(doc, getCell(t0Rows, row, 1), "");
  }
  for (let row = 15; row <= 19; row += 1) {
    setCellText(doc, getCell(t0Rows, row, 1), "");
    setCellText(doc, getCell(t0Rows, row, 3), "");
    for (const col of [1, 2, 3, 4]) {
      setCellShadingFill(doc, getCell(t0Rows, row, col), null);
    }
  }
  setCellText(doc, getCell(t0Rows, 20, 1), "");
  setCellText(doc, getCell(t0Rows, 20, 2), "Otros: ");
  setCellShadingFill(doc, getCell(t0Rows, 20, 1), null);
  setCellShadingFill(doc, getCell(t0Rows, 20, 2), null);

  for (const row of [22, 23, 24]) {
    setCellText(doc, getCell(t0Rows, row, 1), "");
  }
  setCellText(doc, getCell(t0Rows, 25, 1), "");
  for (const row of [27, 28, 29]) {
    for (const col of [1, 3, 6]) {
      setCellText(doc, getCell(t0Rows, row, col), "");
    }
  }
  setCellText(doc, getCell(t0Rows, 30, 1), "");

  for (const q of OPEN_QUESTIONS_PART_1) {
    setQuestionAndAnswerCell(doc, getCell(t0Rows, q.row, 0), q.question, "");
  }
  for (let row = 38; row <= 47; row += 1) {
    setCellText(doc, getCell(t0Rows, row, 0), "");
    setCellText(doc, getCell(t0Rows, row, 2), "");
  }
  for (let row = 50; row <= 57; row += 1) {
    setCellText(doc, getCell(t0Rows, row, 0), "");
    setCellText(doc, getCell(t0Rows, row, 2), "");
  }
  for (const q of OPEN_QUESTIONS_PART_2) {
    setQuestionAndAnswerCell(doc, getCell(t0Rows, q.row, 0), q.question, "");
  }

  // Tabla 1: Informe de Valoración
  const t1Rows = getDirectChildrenByLocalName(tables[1], "tr");
  for (const row of [2, 4, 9, 13, 15]) {
    setCellText(doc, getCell(t1Rows, row, 0), "");
  }
  for (const col of [0, 1, 2]) setCellText(doc, getCell(t1Rows, 7, col), "");
  for (const col of [0, 1]) setCellText(doc, getCell(t1Rows, 11, col), "");

  // Tabla 2: Registro de Sesiones Individuales
  const t2Rows = getDirectChildrenByLocalName(tables[2], "tr");
  for (const baseRow of [1, 4]) {
    for (const col of [1, 3, 5]) {
      setCellText(doc, getCell(t2Rows, baseRow, col), "");
    }
    setCellText(doc, getCell(t2Rows, baseRow + 1, 1), "");
    setCellText(doc, getCell(t2Rows, baseRow + 2, 1), "");
  }
  setCellText(doc, getCell(t2Rows, 8, 0), "");
  setCellText(doc, getCell(t2Rows, 10, 0), "");
}

function populateValoracionInicialTable(
  doc: XmlDocument,
  table: XmlElement,
  data: ValoracionInicial
): void {
  const rows = getDirectChildrenByLocalName(table, "tr");

  // Encabezado
  setCellText(doc, getCell(rows, 1, 1), data.encabezado.fechaIngreso);
  setCellText(doc, getCell(rows, 1, 3), data.encabezado.fechaValoracion);
  setCellText(doc, getCell(rows, 1, 5), data.encabezado.numeroExpediente);

  // Ficha de identificación
  const ficha = data.fichaIdentificacion;
  setCellText(doc, getCell(rows, 3, 1), ficha.nombre);
  setCellText(doc, getCell(rows, 3, 3), ficha.cedula);
  setCellText(doc, getCell(rows, 4, 1), ficha.nacionalidad);
  setCellText(doc, getCell(rows, 4, 3), ficha.edad);
  setCellText(doc, getCell(rows, 4, 5), ficha.sexo);
  setCellText(doc, getCell(rows, 4, 7), ficha.fechaNacimiento);

  setCellText(
    doc,
    getCell(rows, 5, 1),
    ficha.estadoCivil === "soltero" ? "X" : ""
  );
  setCellText(
    doc,
    getCell(rows, 5, 3),
    ficha.estadoCivil === "casado" ? "X" : ""
  );
  setCellText(
    doc,
    getCell(rows, 5, 5),
    ficha.estadoCivil === "divorciado" ? "X" : ""
  );
  setCellText(
    doc,
    getCell(rows, 5, 7),
    ficha.estadoCivil === "otro" && ficha.estadoCivilOtro?.trim()
      ? `Otro: ${ficha.estadoCivilOtro.trim()}`
      : "Otro: "
  );

  setCellText(doc, getCell(rows, 6, 1), ficha.escolaridad);
  setCellText(doc, getCell(rows, 6, 3), ficha.ocupacion);
  setCellText(doc, getCell(rows, 7, 1), ficha.domicilio);
  setCellText(doc, getCell(rows, 7, 3), ficha.telefono);
  setCellText(doc, getCell(rows, 8, 1), ficha.contactoEmergenciaNombre);
  setCellText(doc, getCell(rows, 8, 3), ficha.contactoEmergenciaTelefono);

  // Antecedentes patológicos personales
  const pers = data.antecedentesPatologicos.personales;
  setCellText(doc, getCell(rows, 11, 1), pers.medicos);
  setCellText(doc, getCell(rows, 12, 1), pers.psiquiatricos);
  setCellText(doc, getCell(rows, 13, 1), pers.sociales);

  // Sustancias consumidas + resaltado de sustancia de mayor consumo
  const sust = pers.sustanciasConsumidas;
  (Object.keys(SUBSTANCE_CELL_MAP) as SustanciaClave[]).forEach((key) => {
    const pos = SUBSTANCE_CELL_MAP[key];
    const consumed = sust[key];
    setCellText(doc, getCell(rows, pos.row, pos.checkCol), consumed ? "X" : "");
    const isPrimary = sust.sustanciaMayorConsumo === key;
    const fill = isPrimary ? PRIMARY_SUBSTANCE_FILL : null;
    setCellShadingFill(doc, getCell(rows, pos.row, pos.checkCol), fill);
    setCellShadingFill(doc, getCell(rows, pos.row, pos.labelCol), fill);
  });

  const otrosDetail =
    sust.otros &&
    sust.otrosDetalle.trim() &&
    sust.otrosDetalle.trim() !== NO_REFIERE
      ? `Otros: ${sust.otrosDetalle.trim()}`
      : "Otros: ";
  setCellText(doc, getCell(rows, 20, 2), otrosDetail);

  // Antecedentes familiares
  const fam = data.antecedentesPatologicos.familiares;
  setCellText(doc, getCell(rows, 22, 1), fam.medicos);
  setCellText(doc, getCell(rows, 23, 1), fam.psiquiatricos);
  setCellText(doc, getCell(rows, 24, 1), fam.sociales);

  // Motivo de consulta
  setCellText(doc, getCell(rows, 25, 1), data.motivoConsulta);

  // Entrevista de valoración
  const ent = data.entrevistaValoracion;
  setCellText(
    doc,
    getCell(rows, 27, 1),
    ent.haEstadoInternadoOtrasVeces === true ? "X" : ""
  );
  setCellText(
    doc,
    getCell(rows, 27, 3),
    ent.haEstadoInternadoOtrasVeces === false ? "X" : ""
  );
  setCellText(doc, getCell(rows, 27, 6), ent.numeroInternamientosPrevios);

  setCellText(
    doc,
    getCell(rows, 28, 1),
    ent.seInternoVoluntariamente === true ? "X" : ""
  );
  setCellText(
    doc,
    getCell(rows, 28, 3),
    ent.seInternoVoluntariamente === false ? "X" : ""
  );
  setCellText(
    doc,
    getCell(rows, 28, 6),
    ent.razonInternamiento === NO_REFIERE ? "" : ent.razonInternamiento
  );

  setCellText(
    doc,
    getCell(rows, 29, 1),
    ent.haIdoAGrupos12Pasos === true ? "X" : ""
  );
  setCellText(
    doc,
    getCell(rows, 29, 3),
    ent.haIdoAGrupos12Pasos === false ? "X" : ""
  );
  setCellText(doc, getCell(rows, 29, 6), ent.tiempoAsistencia12Pasos);
  setCellText(doc, getCell(rows, 30, 1), ent.cualesGrupos12Pasos);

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
    setCellText(doc, getCell(rows, row, 0), item.presente ? "X" : "");
    setCellText(doc, getCell(rows, row, 2), formatExplainForTable(item));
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
    setCellText(doc, getCell(rows, row, 0), item.presente ? "X" : "");
    setCellText(doc, getCell(rows, row, 2), formatExplainForTable(item));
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

  setCellText(doc, getCell(rows, 2, 0), data.historiaVida);
  setCellText(doc, getCell(rows, 4, 0), data.historiaConsumo);
  setCellText(doc, getCell(rows, 7, 0), data.patronesConsumo.inicio);
  setCellText(doc, getCell(rows, 7, 1), data.patronesConsumo.actual);
  setCellText(doc, getCell(rows, 7, 2), data.patronesConsumo.reaccion);
  setCellText(doc, getCell(rows, 9, 0), data.actitudGeneralExamenMental);

  setCellParagraphs(
    doc,
    getCell(rows, 11, 0),
    data.factoresRiesgo.length > 0 ? data.factoresRiesgo : [NO_REFIERE]
  );
  setCellParagraphs(
    doc,
    getCell(rows, 11, 1),
    data.factoresProtectores.length > 0 ? data.factoresProtectores : [NO_REFIERE]
  );

  setCellText(doc, getCell(rows, 13, 0), data.impresionDiagnostica);
  setCellText(doc, getCell(rows, 15, 0), data.impresionMotivacional);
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

  data.sesiones.forEach((session, idx) => {
    const baseRow = 1 + idx * 3;
    setCellText(doc, getCell(rows, baseRow, 1), session.numeroSesion);
    setCellText(doc, getCell(rows, baseRow, 3), session.fecha);
    setCellText(doc, getCell(rows, baseRow, 5), session.temasTrabajados);
    setCellText(doc, getCell(rows, baseRow + 1, 1), session.observaciones);
    setCellText(doc, getCell(rows, baseRow + 2, 1), session.recomendaciones);
  });

  const totalSessionBlocks = Math.max(2, data.sesiones.length);
  const evolucionValueRow = 1 + totalSessionBlocks * 3 + 1;
  const recomendacionesGeneralesValueRow = evolucionValueRow + 2;

  setCellText(doc, getCell(rows, evolucionValueRow, 0), data.evolucionProceso);
  setCellParagraphs(
    doc,
    getCell(rows, recomendacionesGeneralesValueRow, 0),
    data.recomendacionesGenerales.length > 0
      ? data.recomendacionesGenerales
      : [NO_REFIERE]
  );
}

/**
 * Genera el archivo .docx institucional limpio y rellenado únicamente con los datos
 * clínicos revisados/confirmados por la profesional en psicología.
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

    // Paso 1 obligatorio: limpiar siempre cualquier residuo o dato de ejemplo previo
    clearAllClinicalCells(doc, tables);

    // Paso 2: poblar únicamente las secciones presentes en el expediente revisado
    if (data.valoracionInicial) {
      populateValoracionInicialTable(doc, tables[0], data.valoracionInicial);
    }
    if (data.informeValoracion) {
      populateInformeValoracionTable(doc, tables[1], data.informeValoracion);
    }
    if (data.registroSesiones) {
      populateRegistroSesionesTable(doc, tables[2], data.registroSesiones);
    }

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
