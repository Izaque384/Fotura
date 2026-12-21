export function formatSize(bytes:number){
  if(!Number.isFinite(bytes)||bytes<0)return "Indisponível";
  const unit=bytes>=1024**3?3:bytes>=1024**2?2:bytes>=1024?1:0;
  return (bytes/1024**unit).toLocaleString("pt-BR",{maximumFractionDigits:unit===3?2:unit===2?1:0})+" "+["B","KB","MB","GB"][unit];
}
