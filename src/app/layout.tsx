import type { Metadata } from 'next';
import './globals.css';

// Nota: se usa el stack de fuentes del sistema (font-sans de Tailwind) en vez
// de next/font/google, para que el build no dependa de red/CDN.
export const metadata: Metadata = {
  title: 'TransportWeb - Portal de Gestión de Transporte',
  description:
    'Sistema de gestión de tickets de transporte con roles de usuario, aprobador y admin',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
