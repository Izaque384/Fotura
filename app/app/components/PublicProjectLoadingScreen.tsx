/**
 * Estado de espera da página pública do projeto.
 * CSS puro: nenhuma espera artificial, nenhuma foto é carregada antes de verificar o acesso.
 */
export default function PublicProjectLoadingScreen() {
  return (
    <main className="fpl-screen" role="status" aria-live="polite" aria-label="Carregando projeto fotográfico">
      <div className="fpl-content">
        <span className="fpl-symbol" aria-hidden="true" />
        <div className="fpl-brand">FOTURA</div>
        <p className="fpl-description">Preparando suas fotos…</p>
        <div className="fpl-progress" aria-hidden="true"><span /></div>
      </div>

      <style>{`
        .fpl-screen {
          position: fixed;
          inset: 0;
          isolation: isolate;
          box-sizing: border-box;
          width: 100%;
          min-height: 100vh;
          min-height: 100dvh;
          z-index: 1000;
          display: grid;
          place-items: center;
          overflow: hidden;
          padding: 24px;
          background: #f6f7fb;
          color: #30354c;
          font-family: var(--font-sora), Sora, system-ui, sans-serif;
        }
        .fpl-content {
          width: min(320px, 100%);
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
        }
        .fpl-symbol {
          display: block;
          width: 54px;
          height: 54px;
          background: url("/favicon.svg") center / contain no-repeat;
        }
        .fpl-brand {
          margin-top: 10px;
          padding-left: .24em;
          color: #30354c;
          font-size: 12px;
          font-weight: 600;
          letter-spacing: .24em;
        }
        .fpl-description {
          margin: 20px 0 0;
          color: #626980;
          font-size: 13px;
          font-weight: 400;
          line-height: 1.6;
        }
        .fpl-progress {
          width: 104px;
          max-width: 100%;
          height: 2px;
          border-radius: 99px;
          overflow: hidden;
          margin-top: 18px;
          background: #e0e3ef;
        }
        .fpl-progress span {
          display: block;
          width: 40%;
          height: 100%;
          border-radius: inherit;
          background: linear-gradient(90deg, #5c9be6, #8471dc);
          animation: fpl-travel 2.4s ease-in-out infinite;
        }
        @keyframes fpl-travel {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(250%); }
        }
        @media (max-width: 640px) {
          .fpl-symbol { width: 48px; height: 48px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .fpl-progress span {
            animation: none;
            transform: translateX(75%);
          }
        }
      `}</style>
    </main>
  );
}
