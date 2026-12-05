import { NextResponse } from "next/server";
import {
  ExportDocxRequestSchema,
  type ClinicalExpedienteData,
} from "@/lib/schemas/clinical-record";
import {
  DocxExportError,
  generateClinicalExpedienteDocx,
} from "@/lib/server/docx-exporter";
import { clinicalSessionRepository } from "@/lib/server/session-repository";

function sanitizeFileName(rawName: string): string {
  const withoutExtension = rawName.replace(/\.docx$/i, "");
  const safeBase = withoutExtension
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80);

  return `${safeBase || "expediente_clinico"}.docx`;
}

function buildDefaultFileName(data: ClinicalExpedienteData): string {
  const expedienteNum = data.valoracionInicial?.encabezado.numeroExpediente
    ?.trim();
  const dateStamp = new Date().toISOString().slice(0, 10);
  if (expedienteNum) {
    return sanitizeFileName(`expediente_${expedienteNum}_${dateStamp}`);
  }
  return sanitizeFileName(`expediente_clinico_${dateStamp}`);
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "El cuerpo de la solicitud debe ser JSON válido." },
        { status: 400 }
      );
    }

    const parsed = ExportDocxRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            "Solicitud inválida para exportar .docx. Se requiere revisión humana obligatoria (humanReviewed: true) y datos del expediente o recordId confirmado.",
          details: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    let expedienteData: ClinicalExpedienteData | undefined = parsed.data.data;

    if (!expedienteData && parsed.data.recordId) {
      const storedRecord = await clinicalSessionRepository.findById(
        parsed.data.recordId
      );
      if (!storedRecord) {
        return NextResponse.json(
          {
            error: `No se encontró un expediente confirmado con recordId '${parsed.data.recordId}'.`,
          },
          { status: 404 }
        );
      }
      expedienteData = storedRecord.data;
    }

    if (!expedienteData) {
      return NextResponse.json(
        { error: "No hay datos de expediente clínico para exportar." },
        { status: 400 }
      );
    }

    const docxBuffer = await generateClinicalExpedienteDocx(expedienteData);
    const fileName = parsed.data.fileName
      ? sanitizeFileName(parsed.data.fileName)
      : buildDefaultFileName(expedienteData);

    return new NextResponse(new Uint8Array(docxBuffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Content-Length": String(docxBuffer.byteLength),
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof DocxExportError) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json(
      { error: "Error interno inesperado al generar el archivo .docx." },
      { status: 500 }
    );
  }
}
