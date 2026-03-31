'use client';

import { useMemo, useState } from 'react';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { fetchImageViaProxy } from '@/lib/proxyImage';
import { createIllusionRamp, zipStageProgress } from '@/lib/progressIllusion';
import type { ListingPromoFields } from '@/types/extract';
import { fallbackPromoFromName, formatPromoClipboard } from '@/types/extract';

interface SingleExtractorProps {
  onBack: () => void;
}

export default function SingleExtractor({ onBack }: SingleExtractorProps) {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [carName, setCarName] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [listingPromo, setListingPromo] = useState<ListingPromoFields | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [copied, setCopied] = useState(false);

  const promoText = useMemo(() => {
    const fields = listingPromo ?? fallbackPromoFromName(carName);
    return formatPromoClipboard(fields);
  }, [listingPromo, carName]);

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(promoText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy text:', err);
      try {
        const textArea = document.createElement('textarea');
        textArea.value = promoText;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch {
        setError('Failed to copy text to clipboard.');
      }
    }
  };

  const handleExtract = async () => {
    if (!url) {
      setError('Por favor, ingresa un URL válido.');
      return;
    }

    try {
      setLoading(true);
      setError('');
      setImages([]);
      setCarName('');
      setListingPromo(null);
      setProgress(0);

      const ramp = createIllusionRamp(setProgress);
      const res = await fetch('/api/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to extract images');
      }

      await ramp;
      setCarName(data.carName);
      setImages(data.images);
      setListingPromo(data.listingPromo ?? null);
      setUrl('');
      setProgress(100);
      setTimeout(() => setProgress(0), 450);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Ocurrió un error inesperado.';
      setError(message);
      setProgress(0);
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadZip = async () => {
    if (images.length === 0) return;

    try {
      setDownloading(true);
      setProgress(0);
      await createIllusionRamp(setProgress);

      const zip = new JSZip();
      const folder = zip.folder(carName);
      if (!folder) throw new Error('Could not create ZIP folder');

      const totalSteps = images.length + 1;
      let completed = 0;

      for (let i = 0; i < images.length; i++) {
        const imageUrl = images[i];
        try {
          const blob = await fetchImageViaProxy(imageUrl);
          if (blob.size === 0) throw new Error(`Imagen vacía ${i + 1}`);
          let ext = 'jpg';
          const match = imageUrl.match(/\.(jpg|jpeg|png|webp)/i);
          if (match) ext = match[1];
          else if (blob.type) ext = blob.type.split('/')[1] || 'jpg';

          const filename = `${String(i + 1).padStart(2, '0')}.${ext}`;
          folder.file(filename, blob);
          completed++;
          setProgress(zipStageProgress(completed, totalSteps));
        } catch (err) {
          console.error(`Error downloading image ${imageUrl}:`, err);
        }
      }

      const content = await zip.generateAsync({ type: 'blob' });
      completed++;
      setProgress(zipStageProgress(completed, totalSteps));
      saveAs(content, `${carName}.zip`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to create ZIP file.';
      setError(message);
    } finally {
      setDownloading(false);
      setTimeout(() => setProgress(0), 3000);
    }
  };

  return (
    <div className="glass-panel fade-in">
      <div style={{ marginBottom: '1.5rem' }}>
        <button onClick={onBack} className="btn btn-outline" style={{ padding: '0.5rem 1rem' }}>
          ← Volver
        </button>
      </div>

      <div className="input-group">
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Pega aquí el enlace de la unidad (inventario.kordimotors.com/unidad?u=...)"
          className="url-input"
          onKeyDown={(e) => e.key === 'Enter' && handleExtract()}
        />
        <button
          className="btn btn-primary"
          onClick={handleExtract}
          disabled={loading || downloading}
        >
          {loading ? (
            <>
              <span className="spinner"></span> Extraer...
            </>
          ) : (
            'Extraer Fotos'
          )}
        </button>
      </div>

      {loading && (
        <div className="progress-container fade-in" style={{ marginTop: '1.25rem' }}>
          <div className="progress-header">
            <span>Extrayendo publicación...</span>
            <span>{progress}%</span>
          </div>
          <div className="progress-bar-bg" style={{ height: '6px' }}>
            <div
              className="progress-bar-fill"
              style={{ width: `${progress}%`, transition: 'width 0.08s linear' }}
            />
          </div>
        </div>
      )}

      {error && (
        <div className="status-message status-error fade-in">
          <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          {error}
        </div>
      )}

      {loading && images.length === 0 && (
        <div className="results-section fade-in" style={{ marginTop: '2rem' }}>
          <div className="image-grid">
            {[...Array(6)].map((_, idx) => (
              <div
                key={idx}
                className="image-card skeleton"
                style={{ animationDelay: `${idx * 0.1}s` }}
              />
            ))}
          </div>
        </div>
      )}

      {images.length > 0 && !loading && (
        <div className="results-section fade-in">
          <div
            className="results-header"
            style={{
              borderTop: '1px solid var(--border)',
              paddingTop: '1.5rem',
              marginTop: '2rem',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '1rem',
            }}
          >
            <h2 style={{ fontSize: 'clamp(1.2rem, 4vw, 1.5rem)', fontWeight: 700, margin: 0 }}>
              {carName}
            </h2>
            <span className="badge">{images.length} FOTOS</span>
          </div>

          <div
            style={{
              display: 'flex',
              gap: '1rem',
              margin: '2rem 0',
              flexWrap: 'wrap',
              flexDirection: 'row',
            }}
            className="action-buttons"
          >
            <button
              className="btn btn-success"
              onClick={handleDownloadZip}
              disabled={downloading}
              style={{ flex: '1 1 200px' }}
            >
              {downloading ? (
                <>
                  <span className="spinner"></span> Generando ZIP...
                </>
              ) : (
                <>
                  <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                    />
                  </svg>
                  Descargar ZIP
                </>
              )}
            </button>

            <button
              className="btn btn-primary"
              onClick={handleCopyText}
              style={{ flex: '1 1 200px', background: copied ? 'var(--success)' : 'var(--accent)' }}
            >
              {copied ? (
                <>
                  <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                  ¡Copiado!
                </>
              ) : (
                <>
                  <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3"
                    />
                  </svg>
                  Copiar texto promo
                </>
              )}
            </button>
          </div>

          {progress > 0 && (
            <div className="progress-container" style={{ marginBottom: '2rem' }}>
              <div className="progress-header">
                <span>Preparando archivo...</span>
                <span>{progress}%</span>
              </div>
              <div className="progress-bar-bg" style={{ height: '6px' }}>
                <div
                  className="progress-bar-fill"
                  style={{ width: `${progress}%`, transition: 'width 0.1s linear' }}
                />
              </div>
            </div>
          )}

          <div className="image-grid">
            {images.map((img, idx) => (
              <div
                key={idx}
                className="image-card scale-in"
                style={{ animationDelay: `${idx * 0.05}s` }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img} alt={`Car photo ${idx + 1}`} loading="lazy" />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
