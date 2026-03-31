import { NextResponse } from 'next/server';
import type { ListingPromoFields } from '@/types/extract';

const ALLOWED_HOSTNAMES = new Set([
    'kordimotors.com',
    'www.kordimotors.com',
    'inventario.kordimotors.com',
]);

function typeIncludesProduct(type: unknown): boolean {
    if (type === 'Product') return true;
    if (Array.isArray(type)) return type.includes('Product');
    return false;
}

function findProductInJsonValue(data: unknown): Record<string, unknown> | null {
    if (!data || typeof data !== 'object') return null;
    const obj = data as Record<string, unknown>;
    if (typeIncludesProduct(obj['@type'])) return obj;
    if (Array.isArray(obj['@graph'])) {
        for (const node of obj['@graph']) {
            const found = findProductInJsonValue(node);
            if (found) return found;
        }
    }
    return null;
}

function collectImageUrlsFromProduct(productData: Record<string, unknown>): string[] {
    const images = productData.image;
    const imageUrls: string[] = [];
    const imageList = Array.isArray(images) ? images : images != null ? [images] : [];

    for (const img of imageList) {
        if (typeof img === 'object' && img !== null) {
            const o = img as Record<string, unknown>;
            const url = o.contentUrl ?? o.url;
            if (typeof url === 'string') imageUrls.push(url);
        } else if (typeof img === 'string') {
            imageUrls.push(img);
        }
    }
    return imageUrls;
}

function extractWixMediaUrls(html: string): string[] {
    const re = /https:\/\/static\.wixstatic\.com\/media\/[a-zA-Z0-9_~.-]+(?:\.(?:png|jpe?g|webp|gif|avif))?/gi;
    return dedupeUrlMatches(html, re);
}

/** Kordi inventario pages embed Syncfusion carousel items with intelimotor S3 image URLs. */
function extractIntelimotorImageUrls(html: string): string[] {
    const re =
        /https:\/\/intelimotor\.s3\.amazonaws\.com\/[a-f0-9-]+\.(?:jpe?g|png|webp)/gi;
    return dedupeUrlMatches(html, re);
}

function dedupeUrlMatches(html: string, re: RegExp): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) !== null) {
        const u = m[0];
        if (!seen.has(u)) {
            seen.add(u);
            out.push(u);
        }
    }
    return out;
}

function extractTitleOrH1(html: string): string {
    const og = html.match(/<meta\s+property="og:title"\s+content="([^"]*)"/i);
    if (og?.[1]) return og[1].trim();
    const title = html.match(/<title[^>]*>([^<]*)<\/title>/i);
    if (title?.[1]) return title[1].trim();
    const h1 = html.match(/<h1[^>]*>([^<]*)<\/h1>/i);
    if (h1?.[1]) return h1[1].trim();
    return 'Unknown Car';
}

function decodeHtmlEntities(raw: string): string {
    return raw
        .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
        .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'");
}

function escapeRegExp(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeKilometraje(raw: string): string {
    const t = raw.trim().replace(/\s*kms?\s*$/i, '').trim();
    return t ? `${t} KM` : '—';
}

/** Text after "Marca Model" in the listing title = trim / versión line. */
function deriveVersionSuffix(h1: string, marca: string, model: string): string {
    const full = h1.trim();
    if (!marca || !model) return full;
    const prefix = new RegExp(`^\\s*${escapeRegExp(marca)}\\s+${escapeRegExp(model)}\\s+`, 'i');
    const rest = full.replace(prefix, '').trim();
    return rest || model;
}

/** Kordi inventario HTML: specs table + price + h1. */
function parseKordiListingPage(html: string): ListingPromoFields | null {
    const h1m = html.match(/<h1[^>]*>([^<]*)<\/h1>/i);
    if (!h1m?.[1]) return null;

    const h1 = decodeHtmlEntities(h1m[1].trim());
    const specMap = new Map<string, string>();
    const rowRe = /<th\s+scope="row">([^<]*)<\/th>\s*<td>([^<]*)<\/td>/gi;
    let rm: RegExpExecArray | null;
    while ((rm = rowRe.exec(html)) !== null) {
        specMap.set(decodeHtmlEntities(rm[1].trim()), decodeHtmlEntities(rm[2].trim()));
    }
    if (specMap.size === 0) return null;

    const precioM = html.match(/\$[\d,]+/);
    const precio = precioM ? precioM[0] : '—';

    const marca = specMap.get('Marca') || '';
    const model = specMap.get('Model') || '';
    const version = deriveVersionSuffix(h1, marca, model);
    const kmsRaw = specMap.get('Kms') || '—';
    const transmision = specMap.get('Transmisión') || specMap.get('Transmision') || '—';
    const anio = specMap.get('Año') || specMap.get('Ano') || '—';

    return {
        headline: h1.toUpperCase(),
        precio,
        kilometraje: normalizeKilometraje(kmsRaw),
        transmision,
        version,
        anio,
    };
}

export async function POST(request: Request) {
    try {
        const { url } = await request.json();

        if (!url) {
            return NextResponse.json({ error: 'URL is required' }, { status: 400 });
        }

        let parsedListing: URL | null;
        try {
            parsedListing = new URL(url);
        } catch {
            return NextResponse.json({ error: 'URL inválida.' }, { status: 400 });
        }
        if (!ALLOWED_HOSTNAMES.has(parsedListing.hostname.toLowerCase())) {
            return NextResponse.json(
                { error: 'Solo se permiten enlaces de Kordi Motors.' },
                { status: 403 }
            );
        }

        const response = await fetch(url, {
            headers: {
                'User-Agent':
                    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
            },
        });

        if (!response.ok) {
            return NextResponse.json(
                { error: `Failed to fetch page: ${response.statusText}` },
                { status: response.status }
            );
        }

        const html = await response.text();

        const jsonLdRegex = /<script type="application\/ld\+json">(.*?)<\/script>/gs;
        let match;
        let productData: Record<string, unknown> | null = null;

        while ((match = jsonLdRegex.exec(html)) !== null) {
            try {
                const data = JSON.parse(match[1]);
                productData = findProductInJsonValue(data);
                if (productData) break;
            } catch {
                continue;
            }
        }

        let carName = '';
        let imageUrls: string[] = [];

        if (productData) {
            carName = (typeof productData.name === 'string' ? productData.name : '').trim();
            imageUrls = collectImageUrlsFromProduct(productData);
        }

        if (imageUrls.length === 0) {
            imageUrls = extractWixMediaUrls(html);
        }
        if (imageUrls.length === 0) {
            imageUrls = extractIntelimotorImageUrls(html);
        }

        if (imageUrls.length === 0) {
            return NextResponse.json(
                { error: 'Could not find product data on the page.' },
                { status: 404 }
            );
        }

        if (!carName) {
            carName = extractTitleOrH1(html);
        }

        const originalUrls = imageUrls.map((u) => u.split('/v1/')[0]);
        const listingPromo = parseKordiListingPage(html);

        return NextResponse.json({
            success: true,
            carName,
            images: originalUrls,
            listingPromo,
        });
    } catch (error: unknown) {
        console.error('Extraction error:', error);
        const message = error instanceof Error ? error.message : 'An error occurred during extraction.';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
