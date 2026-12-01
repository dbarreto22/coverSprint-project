import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Cobertura de clases",
  description: "Gestión de ausencias y cobertura para gimnasios y clubes.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="es"><body>{children}</body></html>;
}
