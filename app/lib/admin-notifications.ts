export type AdminNotificationKind="feedback"|"login"|"plan"|"signup";
export type AdminNotification={id:string;kind:AdminNotificationKind;title:string;detail:string;userId:string;account:string;at:string;href:string};
export type AdminNotificationsResponse={items:AdminNotification[];unread:number;seenAt:string;snapshot:string};
export function ordenarNotificacoes(items:AdminNotification[],limit=50){return [...items].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)||b.id.localeCompare(a.id)).slice(0,limit)}
