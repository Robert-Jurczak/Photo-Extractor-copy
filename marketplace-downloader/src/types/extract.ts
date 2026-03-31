export interface ListingPromoFields {
  headline: string;
  precio: string;
  kilometraje: string;
  transmision: string;
  version: string;
  anio: string;
}

export function formatPromoClipboard(p: ListingPromoFields): string {
  return `${p.headline}
Precio: ${p.precio}

Kilometraje: ${p.kilometraje}
Transmisión: ${p.transmision}
Versión: ${p.version}
Año: ${p.anio}

📍 Disponible en 𝗞𝗢𝗥𝗗𝗜 𝗠𝗼𝘁𝗼𝗿𝘀 – Garza Sada 1945, Col. Roma, Monterrey, N.L.`;
}

/** When inventario specs are not in HTML (e.g. other hosts). */
export function fallbackPromoFromName(carName: string): ListingPromoFields {
  const name = carName.trim() || 'Vehículo';
  return {
    headline: name.toUpperCase(),
    precio: '—',
    kilometraje: '—',
    transmision: '—',
    version: '—',
    anio: '—',
  };
}
