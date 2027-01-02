export function extrasWarning(enabled: boolean, plan: boolean, pix: boolean, cents: number | null, limit: number) {
  if (!enabled) return null;
  if (!plan) return {reason:"A venda de fotos extras exige um plano ativo a partir do Essencial.", action:"Ver planos", href:"/configuracoes?aba=planos"};
  if (!pix) return {reason:"Falta configurar a chave PIX ou o nome do estúdio.", action:"Completar perfil", href:"/perfil#pix"};
  if (!limit || limit < 1) return {reason:"Defina o limite de fotos incluídas na seleção.", action:"Ajustar seleção", section:"selecao" as const};
  if (!cents || cents < 100) return {reason:"O preço por foto extra deve ser de pelo menos R$ 1,00.", action:"Ajustar preço", section:"vendas" as const};
  return null;
}
