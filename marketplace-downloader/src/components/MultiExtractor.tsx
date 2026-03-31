'use client';

import { useState, useEffect, useRef } from 'react';
import { fetchImageViaProxy } from '@/lib/proxyImage';
import { createIllusionRamp, zipStageProgress } from '@/lib/progressIllusion';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';

interface MultiExtractorProps {
  onBack: () => void;
}

interface Listing {
  id: string;
  url: string;
  carName: string;
  images: string[];
  status: 'pending' | 'loading' | 'success' | 'error';
  error?: string;
  downloaded?: boolean;
}

export default function MultiExtractor({ onBack }: MultiExtractorProps) {
  const [listings, setListings] = useState<Listing[]>([
    { id: Math.random().toString(36).substr(2, 9), url: '', carName: '', images: [], status: 'pending' }
  ]);
  const [downloading, setDownloading] = useState(false);
  const [zipProgress, setZipProgress] = useState(0);
  const [toast, setToast] = useState<{ message: string, type: 'info' | 'error' | 'success' } | null>(null);

  // Buffer to store IDs of listings that need extraction
  const extractionQueue = useRef<Set<string>>(new Set());
  const debounceTimer = useRef<NodeJS.Timeout | null>(null);

  const showToast = (message: string, type: 'info' | 'error' | 'success' = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const handleAddUrlField = () => {
    setListings([...listings, { 
      id: Math.random().toString(36).substr(2, 9), 
      url: '', 
      carName: '', 
      images: [], 
      status: 'pending' 
    }]);
  };

  const handleRemoveUrlField = (id: string) => {
    if (listings.length > 1) {
      setListings(listings.filter(l => l.id !== id));
    } else {
      setListings([{ id: Math.random().toString(36).substr(2, 9), url: '', carName: '', images: [], status: 'pending' }]);
    }
  };

  const handleClearAll = () => {
    setListings([{ id: Math.random().toString(36).substr(2, 9), url: '', carName: '', images: [], status: 'pending' }]);
    showToast('Lista limpiada', 'info');
  };

  const handleUrlChange = (id: string, value: string) => {
    const trimmedValue = value.trim();
    
    // Duplicate check
    if (trimmedValue && listings.some(l => l.id !== id && l.url === trimmedValue)) {
      showToast('Este enlace ya está en la lista', 'error');
      setListings(listings.map(l => l.id === id ? { ...l, url: '', carName: '', images: [], status: 'pending' } : l));
      return;
    }

    setListings(prev => {
      const newListings = prev.map(l => l.id === id ? { ...l, url: trimmedValue, status: 'pending' as const, error: undefined } : l);
      
      // Debounce extraction to avoid premature API calls
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
      debounceTimer.current = setTimeout(() => {
        if (trimmedValue.startsWith('http') && trimmedValue.length > 15) {
          extractionQueue.current.add(id);
          // Manually trigger effect by updating a dummy state or just rely on the next render
          setListings(curr => [...curr]); 
        }
      }, 800);
      
      return newListings;
    });
  };

  useEffect(() => {
    const processQueue = async () => {
      if (extractionQueue.current.size === 0) return;

      const ids = Array.from(extractionQueue.current);
      extractionQueue.current.clear();

      for (const id of ids) {
        const currentListing = listings.find(l => l.id === id);
        if (!currentListing || !currentListing.url || currentListing.status === 'loading' || currentListing.status === 'success') continue;

        await handleExtractSingle(id, currentListing.url);
      }
    };

    processQueue();
  }, [listings]);

  const handleExtractSingle = async (id: string, url: string) => {
    setListings(prev => prev.map(l => l.id === id ? { ...l, status: 'loading', error: undefined } : l));

    try {
      const res = await fetch('/api/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to extract');
      }

      setListings(prev => prev.map(l => l.id === id && l.url === url ? {
        ...l,
        carName: data.carName,
        images: data.images,
        status: 'success'
      } : l));
    } catch (err: any) {
      setListings(prev => prev.map(l => l.id === id && l.url === url ? { 
        ...l, 
        status: 'error', 
        error: err.message || 'Error al extraer' 
      } : l));
    }
  };

  const handleDownloadAll = async () => {
    const successful = listings.filter((l) => l.status === 'success');
    if (successful.length === 0) return;

    try {
      setDownloading(true);
      setZipProgress(0);
      await createIllusionRamp(setZipProgress);

      const zip = new JSZip();

      const totalImages = successful.reduce((acc, l) => acc + l.images.length, 0);
      if (totalImages === 0) {
        showToast('No hay imágenes para descargar.', 'error');
        setDownloading(false);
        setZipProgress(0);
        return;
      }

      const totalSteps = totalImages + 1;
      let completed = 0;

      const usedFolderNames = new Map<string, number>();

      for (const listing of successful) {
        const baseFolderName = listing.carName.replace(/[/\\?%*:|"<>]/g, '-') || 'listing';
        let folderName = baseFolderName;

        if (usedFolderNames.has(baseFolderName)) {
          const count = usedFolderNames.get(baseFolderName)! + 1;
          usedFolderNames.set(baseFolderName, count);
          folderName = `${baseFolderName}_${count}`;
        } else {
          usedFolderNames.set(baseFolderName, 1);
        }

        const folder = zip.folder(folderName);
        if (!folder) continue;

        for (let i = 0; i < listing.images.length; i++) {
          const imageUrl = listing.images[i];
          try {
            const blob = await fetchImageViaProxy(imageUrl);
            const arrayBuffer = await blob.arrayBuffer();
            if (arrayBuffer.byteLength === 0) throw new Error('Empty buffer');

            let ext = 'jpg';
            const match = imageUrl.match(/\.(jpg|jpeg|png|webp)/i);
            if (match) ext = match[1];

            const filename = `${String(i + 1).padStart(2, '0')}.${ext}`;
            folder.file(filename, arrayBuffer, { binary: true });

            completed++;
            setZipProgress(zipStageProgress(completed, totalSteps));
          } catch (err) {
            console.error(`Error with ${imageUrl}:`, err);
            completed++;
            setZipProgress(zipStageProgress(completed, totalSteps));
          }
        }
      }

      const content = await zip.generateAsync({
        type: 'blob',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });
      completed++;
      setZipProgress(zipStageProgress(completed, totalSteps));
      
      saveAs(content, `KordiMotors_Multi_${new Date().toISOString().slice(0, 10)}.zip`);
      showToast('¡Descarga completada!', 'success');

      // Soft reset: Mark as downloaded instead of wiping
      setListings(prev => prev.map(l => l.status === 'success' ? { ...l, downloaded: true } : l));

    } catch (err: any) {
      showToast('Error al generar ZIP: ' + err.message, 'error');
    } finally {
      setDownloading(false);
      setTimeout(() => setZipProgress(0), 3000);
    }
  };

  return (
    <div className="glass-panel fade-in">
      {toast && (
        <div className="toast-container">
          <div className="toast fade-in" style={{ 
            borderLeft: `4px solid ${toast.type === 'error' ? 'var(--error)' : toast.type === 'success' ? 'var(--success)' : 'var(--info)'}` 
          }}>
            {toast.type === 'error' ? '⚠️' : toast.type === 'success' ? '✅' : 'ℹ️'}
            {toast.message}
          </div>
        </div>
      )}

      <div style={{ 
        marginBottom: '2rem', 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '1rem' 
      }}>
        <button onClick={onBack} className="btn btn-outline" style={{ padding: '0.5rem 1rem' }}>
          ← Volver
        </button>
        
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {listings.length > 1 && (
            <button onClick={handleClearAll} className="btn btn-outline" style={{ padding: '0.5rem 1rem', fontSize: '0.8rem' }}>
              Limpiar Lista
            </button>
          )}
          {listings.some(l => l.status === 'success' && !l.downloaded) && (
            <button
              className="btn btn-success"
              onClick={handleDownloadAll}
              disabled={downloading}
              style={{ padding: '0.5rem 1.5rem', height: 'auto' }}
            >
              {downloading ? (
                <><span className="spinner"></span> {zipProgress}%</>
              ) : (
                'Descargar ZIP'
              )}
            </button>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <h3 style={{ fontSize: 'clamp(1rem, 4vw, 1.2rem)', fontWeight: 600, color: 'white', marginBottom: '0.5rem' }}>Listados a extraer</h3>
        
        {listings.map((item, idx) => (
          <div key={item.id} className="fade-in" style={{ 
            background: 'rgba(255, 255, 255, 0.03)', 
            borderRadius: 'var(--radius-md)', 
            padding: '1.25rem',
            border: '1px solid var(--border)',
            borderLeft: `4px solid ${
              item.status === 'success' ? 'var(--success)' : 
              item.status === 'error' ? 'var(--error)' : 
              item.status === 'loading' ? 'var(--info)' : 'transparent'
            }`,
            opacity: item.downloaded ? 0.7 : 1,
            animationDelay: `${idx * 0.05}s`
          }}>
            <div style={{ 
              display: 'flex', 
              gap: '0.75rem', 
              marginBottom: item.status !== 'pending' ? '1rem' : '0',
              flexWrap: 'nowrap',
              alignItems: 'center'
            }}>
              <input
                type="url"
                value={item.url}
                onChange={(e) => handleUrlChange(item.id, e.target.value)}
                placeholder="Enlace de inventario.kordimotors.com/unidad?u=..."
                className="url-input"
                style={{ flex: 1, padding: '0.75rem 1rem', minWidth: 0 }}
                disabled={downloading}
              />
              
              <button 
                className="btn btn-outline" 
                onClick={() => handleRemoveUrlField(item.id)}
                style={{ 
                  padding: '0.75rem', 
                  borderColor: 'transparent', 
                  color: 'var(--text-secondary)',
                  minWidth: '44px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
                title="Eliminar"
                disabled={downloading}
              >
                <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
              </button>
            </div>

            {item.status !== 'pending' && (
              <div className="fade-in" style={{ paddingLeft: '0.25rem' }}>
                {item.status === 'loading' && (
                  <div style={{ color: 'var(--info)', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span className="spinner" style={{ width: '14px', height: '14px' }}></span>
                    Extrayendo información...
                  </div>
                )}
                
                {item.status === 'success' && (
                  <div style={{ 
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.5rem'
                  }}>
                    <div style={{ fontWeight: 600, color: 'white', fontSize: '0.95rem', flex: '1 1 auto' }}>{item.carName}</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      {item.downloaded && <span style={{ fontSize: '0.75rem', color: 'var(--success)', fontWeight: 600 }}>Descargado</span>}
                      <span className="badge">{item.images.length} FOTOS</span>
                    </div>
                  </div>
                )}
                
                {item.status === 'error' && (
                  <div style={{ color: 'var(--error)', fontSize: '0.85rem', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span>⚠️</span> {item.error}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}

        <button 
          className="btn" 
          onClick={handleAddUrlField}
          disabled={downloading}
          style={{ 
            background: 'rgba(237, 33, 33, 0.06)', 
            border: '2px dashed var(--border)', 
            color: 'var(--text-secondary)',
            marginTop: '0.5rem',
            minHeight: '64px',
            height: 'auto',
            padding: '1rem',
            textTransform: 'none',
            fontSize: '1rem',
            width: '100%'
          }}
        >
          + Agregar otro listado
        </button>
      </div>

      {zipProgress > 0 && downloading && (
        <div className="progress-container" style={{ marginTop: '2.5rem' }}>
          <div className="progress-header">
            <span>Preparando descarga...</span>
            <span>{zipProgress}%</span>
          </div>
          <div className="progress-bar-bg" style={{ height: '8px' }}>
            <div
              className="progress-bar-fill"
              style={{ width: `${zipProgress}%`, transition: 'width 0.1s linear' }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
