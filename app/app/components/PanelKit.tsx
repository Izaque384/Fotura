import { Children, type ComponentProps, type ReactNode } from "react";
import { motion } from "motion/react";

export function PanelButton({primary=false, ...props}: ComponentProps<typeof motion.button> & {primary?: boolean}) {
  return <motion.button type="button" {...props} data-panel-action={primary ? "primary" : "secondary"}/>;
}

export function Metrics({loading=false, children}: {loading?: boolean; children: ReactNode}) {
  return <section className="panel-metrics" aria-label="Resumo em números" aria-busy={loading}>
    {loading ? Children.map(children, () => <div aria-hidden="true"><strong>&nbsp;</strong><span>&nbsp;</span></div>) : children}
  </section>;
}

export function Metric({label,value,onClick}: {label:string;value:ReactNode;onClick?:()=>void}) {
  const content = <><strong data-money={typeof value === "string" && /R\$\s/.test(value) ? "" : undefined}>{value}</strong><span>{label}</span></>;
  return onClick ? <button type="button" onClick={onClick}>{content}</button> : <div>{content}</div>;
}

export function StatusPill({children, className, status}: {children:string; className?:string; status?:string}) {
  const code = status || children;
  const tone = /^(entregue|com entrega|pago|finalizada|seleção finalizada|seleção concluída|ativa|ativo)/i.test(code) ? "ok"
    : /^(falhou|falha|cancelado|expirad|erro)/i.test(code) ? "error"
    : /^(aguardando|em seleção|pendente|preparando|seleção disponível|seleção aberta)/i.test(code) ? "waiting" : "active";
  return <span className={className} data-panel-pill={tone}>{children}</span>;
}

export function PanelLoading({label}:{label:string}){
  return <div role="status" aria-label={label} aria-busy="true" style={{padding:24,display:"grid",gap:16,width:"100%",boxSizing:"border-box"}}>
    {[55,95,82,90].map(width=><div aria-hidden="true" key={width} style={{width:width+"%",borderRadius:12,height:36,background:"var(--ft-border)"}}/>)}
  </div>;
}
