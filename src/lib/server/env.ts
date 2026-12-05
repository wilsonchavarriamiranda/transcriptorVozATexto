import "server-only";
import path from "node:path";

export class ServerConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ServerConfigError";
  }
}

export function getAssemblyAiApiKey(): string {
  const key = process.env.ASSEMBLYAI_API_KEY?.trim();
  if (!key) {
    throw new ServerConfigError(
      "ASSEMBLYAI_API_KEY no está configurada en las variables de entorno del servidor."
    );
  }
  return key;
}

export function getGeminiApiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    throw new ServerConfigError(
      "GEMINI_API_KEY no está configurada en las variables de entorno del servidor."
    );
  }
  return key;
}

export function getGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
}

export function getDocxTemplatePath(): string {
  const configured = process.env.DOCX_TEMPLATE_PATH?.trim();
  if (configured) {
    return path.isAbsolute(configured)
      ? configured
      : path.resolve(/*turbopackIgnore: true*/ process.cwd(), configured);
  }
  return path.join(
    process.cwd(),
    "templates",
    "expediente_clinico_base.docx"
  );
}
