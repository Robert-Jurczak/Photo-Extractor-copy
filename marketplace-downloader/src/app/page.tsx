'use client';

import { useState, type CSSProperties } from 'react';
import Image from 'next/image';
import SingleExtractor from '@/components/SingleExtractor';
import MultiExtractor from '@/components/MultiExtractor';

type AppMode = 'landing' | 'single' | 'multi';

const INVENTARIO_URL = 'https://inventario.kordimotors.com/';

export default function Home() {
  const [mode, setMode] = useState<AppMode>('landing');

  return (
    <main>
      <div className="hero">
        <div style={{ marginBottom: '2rem', display: 'flex', justifyContent: 'center' }}>
          <a
            href={INVENTARIO_URL}
            target="_blank"
            rel="noopener noreferrer"
            style={{ display: 'inline-block', transition: 'transform 0.3s ease' }}
            onMouseOver={(e) => {
              e.currentTarget.style.transform = 'scale(1.05)';
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.transform = 'scale(1)';
            }}
          >
            <Image
              src="/kordi-logo.svg"
              alt="Kordi Motors"
              width={180}
              height={104}
              priority
              unoptimized
              style={{ filter: 'drop-shadow(0 0 20px rgba(237, 33, 33, 0.35))' }}
            />
          </a>
        </div>
        <h1 className="title">Kordi Motors</h1>
        <p className="subtitle">
          Extractor de fotos en alta resolución desde el inventario en línea. Tu auto ideal está aquí—agiliza tu flujo
          con Kordi Motors.
        </p>
      </div>

      {mode === 'landing' && (
        <div className="glass-panel fade-in">
          <h2 style={{ textAlign: 'center', marginBottom: '2.5rem', color: '#f4f4f5', fontWeight: 600 }}>
            Selecciona el modo de extracción
          </h2>

          <div className="choice-grid">
            <div
              className="choice-card scale-in"
              onClick={() => setMode('single')}
              style={{ animationDelay: '0.1s' } as CSSProperties}
            >
              <svg width="48" height="48" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                />
              </svg>
              <h3>Extractor Individual</h3>
              <p>Extrae fotos de una sola unidad de forma rápida y sencilla.</p>
              <button className="btn btn-primary" style={{ marginTop: 'auto', width: '100%' }}>
                Seleccionar
              </button>
            </div>

            <div
              className="choice-card scale-in"
              onClick={() => setMode('multi')}
              style={{ animationDelay: '0.2s' } as CSSProperties}
            >
              <svg width="48" height="48" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2m0 10V7a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2"
                />
              </svg>
              <h3>Multi-Extractor</h3>
              <p>Extrae fotos de varias unidades a la vez para máxima eficiencia.</p>
              <button
                className="btn btn-primary"
                style={{
                  marginTop: 'auto',
                  width: '100%',
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  boxShadow: '0 4px 14px 0 rgba(16, 185, 129, 0.39)',
                }}
              >
                Seleccionar
              </button>
            </div>
          </div>
        </div>
      )}

      {mode === 'single' && <SingleExtractor onBack={() => setMode('landing')} />}
      {mode === 'multi' && <MultiExtractor onBack={() => setMode('landing')} />}
    </main>
  );
}
