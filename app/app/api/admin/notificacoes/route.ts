import {NextRequest,NextResponse} from "next/server";
import {validarAdmin} from "../../../../lib/admin-server";
import {listarUsuariosAuthBasicos} from "../../../../lib/admin-auth-users";
import {registrarErro} from "../../../../lib/observability";
import {requisicaoMesmoOrigin} from "../../../../lib/request-security";
import {planoFotura} from "../../../../lib/billing-plans";
import {ordenarNotificacoes,type AdminNotification,type AdminNotificationsResponse} from "../../../../lib/admin-notifications";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store, private"};
const labels:Record<string,string>={active:"Ativa",trialing:"Em teste",past_due:"Pagamento pendente",canceled:"Cancelada",incomplete:"Incompleta",unpaid:"Não paga",paused:"Pausada",incomplete_expired:"Expirada"};
export async function GET(req:NextRequest){
 const auth=await validarAdmin(req,"admin.notifications.auth");if("error" in auth)return auth.error;
 const {supabase:db,adminUserId}=auth;
 try{
 const snapshot=new Date().toISOString(),desde=new Date(Date.parse(snapshot)-30*86400000).toISOString();
 const somenteContador=req.nextUrl.searchParams.get("modo")==="contador";
 const [seen,users]=await Promise.all([
 db.from("admin_notification_seen").select("seen_at").eq("admin_id",adminUserId).maybeSingle(),listarUsuariosAuthBasicos(db)]);
 if(seen.error)throw seen.error;
 const seenAt=seen.data?.seen_at||"1970-01-01T00:00:00Z",cutoff=new Date(Math.max(Date.parse(seenAt),Date.parse(desde))).toISOString();
 const [fc,pc]=await Promise.all([db.from("feedbacks").select("id",{count:"exact",head:true}).gt("criado_em",cutoff).lte("criado_em",snapshot),db.from("admin_plan_events").select("id",{count:"exact",head:true}).gt("created_at",cutoff).lte("created_at",snapshot)]);
 if(fc.error)throw fc.error;if(pc.error)throw pc.error;
 const authUnread=users.reduce((total,u)=>total+[u.created_at,u.last_sign_in_at].filter(at=>at&&Date.parse(at)>Date.parse(cutoff)&&Date.parse(at)<=Date.parse(snapshot)).length,0);
 const unread=(fc.count??0)+(pc.count??0)+authUnread;
 if(somenteContador)return NextResponse.json({unread},{headers});
 const [feedback,plan]=await Promise.all([
 db.from("feedbacks").select("id,user_id,assunto,criado_em").gte("criado_em",desde).lte("criado_em",snapshot).order("criado_em",{ascending:false}).limit(50),
 db.from("admin_plan_events").select("id,user_id,old_plan,new_plan,old_status,new_status,new_cancel_at_end,created_at").gte("created_at",desde).lte("created_at",snapshot).order("created_at",{ascending:false}).limit(50)]);
 if(feedback.error)throw feedback.error;if(plan.error)throw plan.error;
 const items:AdminNotification[]=[];const add=(n:Omit<AdminNotification,"account">)=>items.push({...n,account:""});
 for(const f of feedback.data??[])add({id:"feedback:"+f.id,kind:"feedback",title:"Novo feedback",detail:f.assunto||"Feedback recebido",userId:f.user_id,at:f.criado_em,href:"/admin/feedback"});
 for(const p of plan.data??[]){const detail=p.old_plan!==p.new_plan?planoFotura(p.old_plan).nome+" → "+planoFotura(p.new_plan).nome:p.old_status!==p.new_status?(labels[p.old_status]||p.old_status)+" → "+(labels[p.new_status]||p.new_status):p.new_cancel_at_end?"Cancelamento programado":"Cancelamento desprogramado";add({id:"plan:"+p.id,kind:"plan",title:p.old_plan!==p.new_plan?"Plano alterado":"Assinatura atualizada",detail,userId:p.user_id,at:p.created_at,href:"/admin#contas"})}
 for(const u of users){for(const [kind,at,title,detail] of [["signup",u.created_at,"Nova conta","Cadastro realizado"],["login",u.last_sign_in_at,"Login realizado","Último acesso autenticado"]] as const){if(!at||Date.parse(at)<Date.parse(desde)||Date.parse(at)>Date.parse(snapshot))continue;add({id:kind+":"+u.id+":"+at,kind,title,detail,userId:u.id,at,href:"/admin#contas"})}}
 const ordered=ordenarNotificacoes(items),ids=[...new Set(ordered.map(x=>x.userId))];
 const perfis=ids.length?await db.from("perfis").select("id,nome_estudio").in("id",ids):{data:[],error:null};
 if(perfis.error)throw perfis.error;
 const nomes=new Map((perfis.data??[]).map(p=>[p.id,p.nome_estudio])),emails=new Map(users.map(u=>[u.id,u.email]));
 const result:AdminNotificationsResponse={items:ordered.map(x=>({...x,account:nomes.get(x.userId)||emails.get(x.userId)||"Conta Fotura"})),unread,seenAt,snapshot};
 return NextResponse.json(result,{headers});
 }catch(error){registrarErro("admin.notifications.list",req,error,{userId:adminUserId});return NextResponse.json({error:"Não foi possível carregar as notificações."},{status:500,headers})}
}
export async function POST(req:NextRequest){
 if(!requisicaoMesmoOrigin(req))return NextResponse.json({error:"Origem não permitida."},{status:403,headers});
 const auth=await validarAdmin(req,"admin.notifications.read.auth");if("error" in auth)return auth.error;
 const body=await req.json().catch(()=>null) as {snapshot?:unknown}|null;const time=typeof body?.snapshot==="string"?Date.parse(body.snapshot):NaN;
 if(!Number.isFinite(time)||time>Date.now()||time<Date.now()-86400000)return NextResponse.json({error:"Atualize as notificações."},{status:400,headers});
 try{const seenAt=new Date(time).toISOString();const {error:insertError}=await auth.supabase.from("admin_notification_seen").upsert({admin_id:auth.adminUserId,seen_at:seenAt},{onConflict:"admin_id",ignoreDuplicates:true});if(insertError)throw insertError;const {error}=await auth.supabase.from("admin_notification_seen").update({seen_at:seenAt}).eq("admin_id",auth.adminUserId).lt("seen_at",seenAt);if(error)throw error;return NextResponse.json({ok:true},{headers})}
 catch(error){registrarErro("admin.notifications.read",req,error,{userId:auth.adminUserId});return NextResponse.json({error:"Não foi possível marcar como lidas."},{status:500,headers})}
}
