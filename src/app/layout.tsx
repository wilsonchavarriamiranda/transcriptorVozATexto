import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Expediente Clínico Psicológico — Asistente de Sesiones",
  description:
    "Plataforma clínica para transcripción diarizada y borrador de expediente psicológico con revisión humana obligatoria.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900">
        {children}
      </body>
    </html>
  );
}
