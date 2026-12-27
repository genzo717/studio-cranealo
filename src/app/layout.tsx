import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "cranealo studio — Sistema de Contenidos y Revisión Creativa",
  description:
    "Plataforma creativa unificada de Cranealo: 10% interfaz invisible para clientes (WhatsApp y Email Zero-Login) + 90% flujo creativo operativo para el equipo.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@700;800&family=Geist+Mono:wght@400;500;600&family=Geist:wght@400;500;600;700&family=Instrument+Serif:ital@1&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen paper-lilac text-[#080E12] antialiased">
        {children}
      </body>
    </html>
  );
}
