# Fotura · Área do fotógrafo

A área do fotógrafo usa a marca e os componentes do Fotura. A barra superior compartilhada está em MenuFotografo e studio-navigation.css. O painel usa StudioDelivery e delivery-board.module.css.

## O que vem primeiro

Ao voltar ao estúdio, o fotógrafo deve reconhecer o trabalho pela capa, abri-lo ou iniciar um novo projeto. Em seguida, deve saber quais entregas, pagamentos e seleções exigem atenção. O panorama mensal serve para consulta.

O estúdio abre com até três capas de projetos recentes. A fila de entregas separa trabalhos em andamento e entregues. A atividade, as pendências, o armazenamento e o panorama continuam acessíveis na mesma página.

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
- No desktop, reservar quase metade da faixa de capas ao projeto mais recente. Alinhar a fila e a atividade abaixo dela. Usar fundo #FCFBFA, texto #242437 e destaque #5B41DD. Na opção escura do painel, usar fundo #121217 e texto #F7F6FC.
- Até 1000 px, distribuir o cabeçalho em duas linhas. Permitir rolagem horizontal na navegação. Até 760 px, posicionar a primeira capa acima das outras duas e empilhar as seções.
- O avatar abre Perfil, Configurações e Ajuda e feedback. Fechar com Escape ou ao sair da lista. Planos e Sair da conta ficam em Configurações. Portfólio tem página própria. Reservar o escudo ao lado da busca para o proprietário (owner). Mostrar um ponto vermelho apenas com avisos administrativos não lidos.
- Busca, tema e notificações permanecem na barra. A busca oferece atalhos e resultados da própria conta. O sino reúne ações e atividade em fundo sólido. Planos e assinatura é uma aba em Configurações.
- Usar o mesmo seletor segmentado na fila e no panorama. Mostrar o cursor de inserção apenas em controles de edição.
- Usar os mesmos SVGs lineares da navegação, traço de 1,5 a 1,8 e ícones de 20 a 24 px. Ícones decorativos ficam fora da árvore acessível.

## Componentes e estados

- **Cabeçalho** — um h1 e contexto curto. Uma ação primária de 47 px, demais ações em texto ou controle neutro. Alvos de toque de 44 px sempre que possível.
- **Capas do estúdio** — toda a foto abre o projeto. Usar Bodoni no nome sobre degradê de contraste e Sora nos metadados. Preservar URLs assinadas e reservar espaço para capas ausentes.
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
