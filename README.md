# Expediente Clínico Psicológico — Asistente de Sesiones

Aplicación web clínica en **Next.js (App Router) + TypeScript + Tailwind CSS** para grabar sesiones psicológicas desde el navegador (con respaldo automático en IndexedDB), transcribirlas con separación de hablantes mediante **AssemblyAI (`universal-2`, español)** y prellenar un **borrador estructurado** del expediente institucional con **Gemini 2.5 Flash-Lite**, siempre sujeto a **revisión humana obligatoria** antes de confirmar o exportar a `.docx`.

## Reglas de seguridad clínica y privacidad
- Las claves `ASSEMBLYAI_API_KEY` y `GEMINI_API_KEY` viven **exclusivamente en el servidor** (`server-only` + Route Handlers en `/api/sessions/*`). Nunca se exponen al frontend.
- Ningún borrador generado por IA se guarda ni exporta automáticamente: `POST /api/sessions/process` siempre devuelve `status: "draft_pending_review"`.
- `POST /api/sessions/confirm` y `POST /api/sessions/export-docx` rechazan cualquier solicitud sin `humanReviewed: true`.
- `.env.local` y archivos clínicos `*.docx` están excluidos en `.gitignore` (solo se versiona `.env.example` y la plantilla institucional vacía `templates/expediente_clinico_base.docx`).

## Configuración local

1. Instalar dependencias:
   ```bash
   npm install
   ```
2. Copiar variables de entorno y completar las claves reales en `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
   ```env
   ASSEMBLYAI_API_KEY=...
   GEMINI_API_KEY=...
   ```
3. Ejecutar en desarrollo:
   ```bash
   npm run dev
   ```
4. Verificación de calidad:
   ```bash
   npx tsc --noEmit
   npm run lint
   npm run build
   ```

## Endpoints Backend
- `POST /api/sessions/process`: recibe `FormData` (`audio` + `sessionType: "valoracion_inicial" | "sesion_individual"`), transcribe con AssemblyAI, extrae JSON estructurado con Gemini 2.5 Flash-Lite y valida con Zod devolviendo `draft_pending_review`.
- `POST / GET /api/sessions/confirm`: exige `humanReviewed: true`, valida con Zod y guarda/consulta registros en el repositorio en memoria (con interfaz lista para BD en Fase 2).
- `POST /api/sessions/export-docx`: exige `humanReviewed: true`, limpia todas las celdas editables de la plantilla base, rellena las tablas institucionales preservando encabezado/logos/formato y devuelve el `.docx` descargable.
