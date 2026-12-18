# Galerias grandes no Fotura

Branch de validação `fix-large-gallery-support`, base `8fc8f5669a5cdebbe08ee92d48a4e9b2d72240e1`. A [lista de arquivos e alterações](https://github.com/Izaque384/Fotura/pull/183/files) é a referência para revisão. A prévia não implica aprovação da migração ou de produção.

## Diagnóstico e implementação

- Em `app/lib/billing-plans.ts` e `billing-usage.ts`, planos utilizáveis já têm quantidade nula (sem teto). O estado sem plano continua bloqueado. O teto de 500 vinha da validação do seletor e das rotas de seleção, listas e leitura do proprietário. O tamanho individual continua em 50 MiB. Preços, armazenamento, franquia, limites voluntários, autenticação, senha, PIN e extras continuam valendo.
- Upload e entrega usam a mesma fila de descritores. Lotes de 100, até três originais simultâneos ou dois em telas pequenas. O original vai direto ao provedor. O indicador soma deltas. A validação mensal falha de forma fechada. Em 429 explícito de upload o cliente aguarda e tenta novamente, sem remover os controles do servidor. Para 5.000 arquivos pequenos o orçamento de 750 preparações por dez minutos pode causar várias pausas.
- A deduplicação do seletor usa nome, tipo, tamanho e data. Não é hash de conteúdo. Para o mesmo File, uma confirmação perdida reutiliza o ticket. Reabrir o navegador não restaura a fila inteira. Multipart tem recuperação na sessão, sujeita a validade do ticket e disponibilidade do arquivo.
- A leitura do catálogo combina páginas determinísticas do RPC legado e do registro R2 até página vazia, mesmo com respostas menores que o solicitado. A grade obtém dimensões e miniaturas. A assinatura progressiva de 200 itens limita o trabalho transitório e mantém o formato JSON. Ainda existe custo linear no catálogo e no JSON final do navegador. A tela de gestão pagina 120 imagens e descarta respostas antigas ao trocar de pasta. A consulta de capas guarda uma candidata e uma contagem por galeria R2.
- As seleções são instantâneos. A grade agrupa gravações por até quatro segundos em galerias extensas e tenta salvá-las ao sair. A finalização não pode ser desfeita por um rascunho atrasado. A partir de 500 referências mais uma, o rascunho também passa pela verificação do catálogo. O fechamento sempre verifica. O corpo suporta JSON e gzip, com orçamento de 4 MiB no transporte e até 16 MiB após expansão de gzip. Um instantâneo extremo pode precisar de persistência incremental. A API de listas valida referências. As listas auxiliares não substituem o fechamento comercial.
- O ZIP64 usa fluxo de bytes e URLs assinadas conforme o consumo. Uma URL recusada por expiração pode ser renovada. A alternativa em partes independentes usa até 200 arquivos ou aproximadamente 256 MiB de originais por parte. O conjunto precisa continuar igual entre preparação e download. Uma parte precisa ser baixada novamente se interrompida. A função continua sujeita a 300 segundos. O pacote único pode exceder esse tempo.
- Foram mantidos bloqueios de movimentação após seleções ou vendas e para mídia R2 verificada. A movimentação legada em grupos de 25 pode ter resultado parcial entre lotes. Mover no R2 requer cópia, verificação, troca transacional das referências e limpeza posterior. Não há nova exclusão destrutiva. Os testes de limpeza não equivalem a excluir uma galeria real.
- Mais páginas, verificação de referências, assinaturas, HEADs e releituras por parte consomem operações. A fila reduz picos, mas não reduz os bytes dos originais. Imagens sintéticas não permitem estimar preço por evento, vazão de rede ou memória de decodificação de fotos reais.

## Banco e implantação

Os scripts em `app/sql` estão fora da pasta de migrações automáticas. Não executar em produção sem autorização. Para homologação, criar projeto descartável com esquema equivalente, conferir via pg_get_functiondef as versões atuais das duas funções contra `large_gallery_rollback.sql` e preservar as definições e concessões reais antes da troca. Se houver divergência, reconciliar antes de prosseguir.

`large_gallery_migration.sql` altera apenas as funções de registro R2 e admissão do Storage legado. O bloqueio transacional por conta protege a leitura da ocupação combinada e o débito mensal. O original e a miniatura consomem armazenamento. A cobrança mensal segue a regra dos originais. A garantia de concorrência depende de instalar essa revisão. A prévia sozinha não a ativa. A reversão restaura as funções de referência e não desfaz registros nem débitos legítimos. Revalidar o mapeamento de planos ao alterar franquias futuras.

## Reprodução controlada

Na pasta app, com as dependências do lockfile, use:

```sh
node --test tests/large-gallery-api.cjs
npx playwright test tests/e2e/large-gallery.spec.ts tests/e2e/large-gallery-ui.spec.ts
npx next typegen
npx tsc --noEmit --incremental false
```

O teste de API substitui o transporte externo, usa os manipuladores das rotas, simula páginas de 317, assina chaves R2 sintéticas e testa 500, 501, 1.000, 3.000 e 5.000 fotos. As cinco matrizes passaram, incluindo duas pastas, capas, grade, listas, comentários, isolamento, provas, extras, entrega, PIN e partes ZIP. O sexto caso simula 5.000 pares de PUT com falhas de confirmação. Os seis passaram localmente. O teste de carga Playwright escreve ZIPs sintéticos completos e verifica as entradas. O teste visual usa respostas simuladas em 390 e 1.440 px.

O trabalho r2-local-integration do GitHub Actions carrega a fixture e as migrações de referência em PostgreSQL 17 descartável. O contrato inclui `tests/sql/large_gallery_quota.sql`. Duas conexões disputam o último espaço. Só uma confirma. O teste valida repetição, franquia, ausência de registro parcial e executa rollback. Esse cenário passou no CI. Não executar a fixture em bancos compartilhados.

Antes de promover, revisar a suíte completa, medir consumo com JPGs representativos em dispositivos físicos, testar várias sessões e redes lentas em R2 e Supabase de homologação, validar publicação, checkout em sandbox, limpeza e retomada após expiração. Para volumes maiores, priorizar um manifesto paginado estável, gravações incrementais versionadas e geração assíncrona de pacotes com validade e limpeza.
