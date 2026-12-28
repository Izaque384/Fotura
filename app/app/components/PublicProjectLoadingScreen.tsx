// Nenhuma mídia é solicitada antes da verificação de acesso.
export default function PublicProjectLoadingScreen(){
  return <main role="status" aria-label="Carregando fotografias" aria-busy="true">
    <div aria-hidden="true" style={{height:"36svh",background:"var(--ft-surface-muted)"}}/>
    <div aria-hidden="true" style={{height:16,width:"32%",margin:"24px 16px",borderRadius:8,background:"var(--ft-surface-muted)"}}/>
    <div aria-hidden="true" style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(180px,45%),1fr))",gap:2}}>
      {[1,2,3,4].map(n=><div key={n} style={{aspectRatio:"4 / 3",background:"var(--ft-surface-muted)"}}/>)}
    </div>
  </main>;
}
