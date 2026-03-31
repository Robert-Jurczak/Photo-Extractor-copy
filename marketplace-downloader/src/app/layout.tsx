import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Kordi Motors — Extractor de fotos',
  description:
    'Descarga fotos en alta resolución desde el inventario en línea de Kordi Motors (seminuevos en Monterrey).',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es">
      <body style={{ margin: 0, padding: 0 }}>
        <div className="bg-glow-container">
          <div className="bg-glow glow-1"></div>
          <div className="bg-glow glow-2"></div>
        </div>
        <div style={{ position: 'relative', zIndex: 1 }}>{children}</div>
      </body>
    </html>
  );
}
