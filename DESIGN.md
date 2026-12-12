# Fotura · Área do fotógrafo

O painel aprovado orienta as telas internas do fotógrafo. A implementação em revisão na branch redesign-interno usa a marca atual e os componentes do Fotura. O site público, as galerias de clientes e as telas administrativas da plataforma ficam fora deste padrão.

## O que vem primeiro

Ao voltar ao estúdio, o fotógrafo deve reconhecer o trabalho pela capa, abri-lo ou iniciar um novo projeto. Em seguida, deve saber quais entregas, pagamentos e seleções exigem atenção. O panorama mensal serve para consulta.

O painel anterior usava capas de 48 × 40 px após quatro blocos de indicadores e listas. As ações tinham até três níveis de contorno. O piloto traz os dois projetos recentes para a primeira linha, deixa as pendências em lista e agrupa os dois gráficos sob um único seletor. Uma capa isolada ocupa a largura disponível. Não preencher lacunas com fotografias de demonstração.

## Fundação visual

A fonte de verdade é `app/app/globals.css`. Consultar também `internal-visual-system.css` e `internal-sidebar-premium.css`. Restringir o estilo do painel a `.ft-overview-premium`, `.ft-studio` e seus componentes. Evitar seletores genéricos como `.card`, `.top` e `.body` em novas regras globais.

| Uso | Referência |
| --- | --- |
| Fundo da área interna e superfícies | #F8F7F7 e branco. Lavanda #F3EFF9 para controles e capas ausentes |
| Texto e apoio | #272637 e #596079. Ações secundárias em #514780 |
| Navegação | #17171D, marca original, texto claro e indicador de página ativa |
| Destaque | Azul #1196FC e violeta #5D0DFA no botão principal e nas barras |
| Separação | Linha de 1 px com --ft-internal-stroke. Sombra reservada para superfícies elevadas |
| Estado | Sucesso #3F7C5B, atenção #7D6537, erro #B95C66 como acento com mensagem textual. Manter as cores de etapas de dashboard-chart-data.ts |

Sora em toda a interface. Título de página de 28 a 38 px, peso 640. Seções de 17 a 21 px, peso 630. Títulos de registros de 14 a 16 px. Texto de apoio de 12 a 14 px, entrelinha de 1,5 a 1,6. Legendas compactas de gráficos em 11 px. Usar algarismos tabulares para valores comparáveis.

## Estrutura e adaptação

- Limitar a área útil a 1440 px. Alinhar título, seções e listas pelo mesmo eixo. Usar intervalos de 4, 8, 12, 16, 24 e 32 px conforme a relação entre itens.
- Acima de 1260 px, manter projetos e gráficos à esquerda e rotina à direita. De 741 a 1260 px, mover a rotina para baixo das capas e manter ações e seleções lado a lado.
- Até 980 px, preservar a gaveta do MenuFotografo, a margem superior segura e o acesso ao perfil. Até 740 px, empilhar seções e manter as duas capas lado a lado. Até 365 px, reservar uma linha para criar projeto.
- Manter a barra lateral de 236 px no desktop, agrupamento principal e secundário, permissões, avisos e contadores. O avatar abre o perfil. O sino fecha com clique externo ou Escape.
- Usar os mesmos SVGs lineares da navegação, traço de 1,5 a 1,8 e ícones de 20 a 24 px. Ícones decorativos ficam fora da árvore acessível.

## Componentes e estados

- **Cabeçalho** — um h1 e contexto curto. Uma ação primária de 47 px, demais ações em texto ou controle neutro. Alvos de toque de 44 px sempre que possível.
- **Capas** — botão inteiro acionável, nome e data fora da foto. Usar object-fit cover apenas em miniaturas. Reservar proporção antes da carga, aceitar nomes extensos e mostrar ícone em falha. Preservar URLs assinadas.
- **Indicadores** — manter valor e legenda visíveis. Usar aria-pressed no seletor e descrever mês, unidade e quantidade. Não criar barras mínimas para zero.
- **Formulários** — agrupar campos por tarefa. Rótulos persistentes, instrução antes do campo, erro associado por aria-describedby e valor preservado em falhas. Manter ações de salvar e cancelar acessíveis com teclado virtual aberto.
- **Tabelas e filtros** — busca e filtros junto da lista. Mostrar filtros ativos e ação de limpar. Cabeçalhos semânticos, números alinhados à direita, status por texto e cor. No celular manter a identificação e a ação principal visíveis e levar dados auxiliares para detalhes.
- **Modais e gavetas** — reutilizar ConfirmDialog e a gaveta existente. Nome acessível, foco inicial dentro do diálogo, tabulação contida, Escape quando permitido e retorno ao acionador. Manter ações destrutivas separadas.
- **Carregamento e falha** — anunciar andamento com role=status. Distinguir lista vazia, erro de leitura e falha de capa. Preservar os dados disponíveis e oferecer nova tentativa. Anunciar erros com role=alert.
- **Acessibilidade** — verificar contraste de 4,5:1 no texto normal e 3:1 em controles e texto grande. Usar foco visível, navegação por teclado, ordem de leitura coerente e texto além das cores. Testar zoom de 200%. Respeitar prefers-reduced-motion. Restringir a ampliação discreta de capa a dispositivos com hover.

## Aplicação nas páginas internas

O cabeçalho compartilhado fica em `app/app/components/StudioHeader.tsx`. Usar um título curto, uma linha de contexto, informação opcional e uma ação de criação. As páginas internas migradas declaram `data-studio` na raiz junto de `mf-shift`. O arquivo `app/app/studio.css` usa esse limite para evitar que nomes de classes comuns afetem o restante do site. O painel inicial mantém a folha própria.

| Área | Padrão |
| --- | --- |
| Projetos | Grade com três capas acima de 1230 px, duas até 1230 px e uma até 640 px. Manter o cartão inteiro clicável. Galerias e Seleções continuam a direcionar para Projetos |
| Projeto | Abas e resumo numérico antes das galerias. As ações de compartilhar ficam no topo. Próximo passo, link e informações detalhadas vêm após as galerias |
| Organização de fotos | Seleção com marca, contagem e aria-pressed. Ações no rodapé do diálogo. Em telas estreitas, duas colunas e rodapé no fluxo para não cobrir as fotos |
| Envio e entrega | Área de seleção de arquivos com instrução de arraste no desktop. Ações de cada etapa podem mudar de linha sem invadir a etapa vizinha |
| Clientes | Diretório com linhas separadas, contato e contagem de trabalhos. A ficha mantém as ações de edição e histórico |
| Vendas | Cabeçalho e registros com a mesma grade. Até 1230 px, cada venda reúne identificação, valor, status, data e ações em bloco próprio |
| Atividade | Busca, filtros com estado selecionado e acesso por teclado aos eventos navegáveis |
| Perfil e configurações | Marca e aparência com prévia ao lado no desktop. Nas preferências, atalhos por seção e separação das ações de conta |
| Planos | Assinatura e consumo antes da comparação entre planos. Preservar valores, disponibilidade e estados de cobrança |
| Primeiros passos e ajuda | Progresso e próximas tarefas no onboarding. Perguntas frequentes e formulário de contato na ajuda |

Em Projetos, Clientes, Vendas e Atividade, mostrar contagem de resultados e a opção de limpar a consulta quando houver termo ou filtro ativo. No diálogo de criação de projeto e no gerenciador de fotos, usar `useStudioDialog` para conter a tabulação e devolver o foco quando o elemento de origem continuar montado.

## Verificação

Revisar em 320, 390, 768, 1024, 1280 e 1440 px. Conferir controles dentro das listas, além da largura do documento. Validar que uma linha de venda não esconde as ações e que as etapas de entrega não se sobrepõem. O teste `app/tests/e2e/studio-layout.spec.ts` cobre a grade de projetos, a venda em tela estreita e o isolamento dos estilos. Antes de publicar, repetir os fluxos autenticados com dados de teste, inclusive as integrações externas.
