import { NextResponse } from 'next/server';

const ALLOWED_HOSTS = new Set([
    'intelimotor.s3.amazonaws.com',
    'static.wixstatic.com',
    'kordimotors.com',
    'www.kordimotors.com',
    'inventario.kordimotors.com',
]);

function isAllowedImageUrl(url: string): boolean {
    try {
        const u = new URL(url);
        if (u.protocol !== 'https:') return false;
        return ALLOWED_HOSTS.has(u.hostname.toLowerCase());
    } catch {
        return false;
    }
}

export async function POST(request: Request) {
    try {
        const body = await request.json();
        const url = typeof body?.url === 'string' ? body.url.trim() : '';
        if (!url) {
            return NextResponse.json({ error: 'URL is required' }, { status: 400 });
        }
        if (!isAllowedImageUrl(url)) {
            return NextResponse.json({ error: 'URL de imagen no permitida.' }, { status: 403 });
        }

        const upstream = await fetch(url, {
            headers: {
                Accept: 'image/*,*/*;q=0.8',
                'User-Agent':
                    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            },
        });

        if (!upstream.ok) {
            return NextResponse.json(
                { error: `No se pudo descargar la imagen: ${upstream.status}` },
                { status: 502 }
            );
        }

        const buffer = await upstream.arrayBuffer();

        const ct =
            upstream.headers.get('content-type')?.split(';')[0]?.trim() || 'application/octet-stream';

        return new NextResponse(buffer, {
            status: 200,
            headers: {
                'Content-Type': ct,
                'Cache-Control': 'private, max-age=300',
            },
        });
    } catch (e) {
        console.error('proxy-image:', e);
        return NextResponse.json({ error: 'Error al obtener la imagen.' }, { status: 500 });
    }
}
