# SIGUAN· Sistema de Gestão da UAN

Aplicativo web responsivo para organizar alimentos, lotes, validades e movimentações de uma Unidade de Alimentação e Nutrição. Inclui perfil pessoal com foto e anotações privadas. Os dados existentes do Firestore são mantidos quando a interface é atualizada. O projeto usa HTML, CSS e JavaScript ES Modules sem framework e sem etapa de build. O botão **Ativar avisos** envia notificações locais 7, 3 e 1 dia antes do vencimento dos lotes com saldo.

## 1. Estrutura

```text
/index.html
/firebase.json
/firestore.rules
/manifest.webmanifest
/sw.js
/seed.js
/scripts/{check.js,serve-local.js,start-emulators.sh}
/css/{base.css,layout.css,components.css,pages.css}
/icons/{icon-192.png,icon-512.png}
/images/cetep-logo.jpeg
/js/main.js
/js/firebase.js
/js/config.js
/js/config/rotas.js
/js/controllers/{app,administracao,alimentos,catalogos,conferenciaRecebimento,desenvolvedores,estoquePorLote,fichasTecnicas,fluxograma,funcionarios,importarCatalogo,importarEstoque,login,modulos,movimentacoes,perfil,planejamentoCardapios,referenciasFTP,relatorios,tabelaTaco,visaoGeral}.js
/js/models/{administracao,alimentos,associacoesReferenciasFTP,auth,cardapios,catalogos,fichasTecnicas,funcionarios,lotes,notasEntrada,notificacoesValidade,perfil,referenciasFTP,tabelaTaco}.js
/js/views/{anotacoes,formularios,modal,toast}.js
/js/utils/{avatars,conferencia,csv,datas,erros,estoque,fichasTecnicas,formatacao,modeloPlanilha,ordenacao,ordenacaoLotes,ordenacaoMovimentacoes,permissoes,planilhaEstoque,referenciasBaseUAN,referenciasFTP,relatorioExcel,sanitizar,tabelaTaco,validacao}.js
``` 

## Arquitetura MVC

- **Models (`js/models/`)** concentram as operações de dados e regras de domínio, incluindo o acesso ao Firebase.
- **Controllers (`js/controllers/`)** controlam autenticação, navegação e ações das telas, chamando os models.
- **Views (`js/views/`)** reúnem componentes reutilizáveis de interface, como modais, tabelas, formulários, anotações e notificações visuais. Os controllers das telas montam o conteúdo específico de cada página e conectam seus eventos às ações.
- `js/main.js` é o ponto de entrada e carrega o controlador principal em `js/controllers/app.js`.

## Arquitetura modular do SIGUAN

O **SIGUAN· Sistema de Gestão da UAN** é organizado em módulos com telas, responsabilidades e permissões próprias. Após o login, o painel de módulos apresenta somente os módulos liberados para o perfil:

- **Controle de Estoque** administra alimentos, lotes, recebimentos, movimentações e relatórios.
- **Fichas Técnicas** padroniza preparações, calcula fator de correção e custos, e permite planejar consumo e registrar produção real.
- **Planejamento de Cardápios** organiza refeições e porções a partir das fichas técnicas autorizadas. Planejar não altera saldo; o estoque é atualizado apenas por operações reais registradas no módulo de estoque.

Os módulos reutilizam serviços e dados necessários com autorização explícita nas regras do Firestore. Cada módulo tem permissões de consulta e manutenção próprias; o acesso ao painel não concede acesso aos dados operacionais. A produção real continua sujeita às permissões de movimentação de estoque.

## 2. Conectar ao Firebase

Este app já está conectado ao projeto Firebase `banco-de-comodas-e-resistros` por `firebase-config.js`. O arquivo `.firebaserc` seleciona esse mesmo projeto para os comandos da CLI. O banco Firestore Standard `(default)` já existe na região `southamerica-east1`, então não é necessário criar outra instância.

No Firebase Console, confirme que **Authentication → Sign-in method** tem **E-mail/senha** e **Google** habilitados e que `localhost` e o domínio de produção estão em **Authorized domains**. A configuração Web e a API key do Firebase são identificadores públicos; a segurança dos dados é aplicada pelas regras do Firestore e pelas restrições do projeto. Publique `firestore.rules` antes de liberar o sistema aos usuários.

O código utiliza o Firebase JavaScript SDK **13.4.0** via CDN oficial. Consulte as [notas oficiais de versão](https://firebase.google.com/support/release-notes/js) para atualizar a versão, caso necessário.

## 3. Cadastro e aprovação de contas

Novas contas criadas por e-mail/senha ou Google recebem apenas um perfil de `funcionario`, com status `pendente` e sem permissões. Um Gestor já cadastrado precisa aprovar o usuário, escolher o cargo e revisar os acessos. O cadastro público não pode criar nem promover Gestores.

Perfis existentes mantêm papel, status e permissões. Os cargos disponíveis são Administrador, Nutricionista, Estoquista, Cozinheiro, Gestor e Fornecedor. Cargos anteriores equivalentes são apresentados com o nome consolidado: as duas funções de Nutricionista viram Nutricionista; Cozinheiros e auxiliares da cozinha viram Cozinheiro; Almoxarife vira Estoquista; auxiliares de serviços gerais são agrupados em Cozinheiro. Cargo e acesso são configurados separadamente: selecionar um cargo não concede permissões automaticamente. Todo funcionário com acesso à tela de conferência também pode conferir produtos; criar e encerrar notas continuam como permissões separadas. Administração da equipe e equipe de desenvolvedores continuam exclusivas do Gestor.

## 4. Rodar localmente

É necessário servir os arquivos por HTTP; não abra `index.html` diretamente com `file://`.

Na pasta do projeto, inicie o servidor do app:

```bash
npm run start:web
```

Acesse `http://localhost:5500`. O servidor entrega somente arquivos do app e não expõe dados/exportações do Firebase. Em `localhost`, Authentication e Firestore usam os emuladores do projeto de teste `demo-uan-test`; o site publicado continua usando o Firebase real. Em um segundo terminal, na raiz do projeto, inicie os emuladores:

```bash
npm run start:emulators
```

Mantenha os dois terminais abertos enquanto usa o sistema. O painel fica em `http://localhost:4000`. O comando de emuladores importa `.firebase/emulator-data` ao iniciar e exporta de volta para a mesma pasta quando você encerra com `Ctrl+C`. Aguarde `Export complete` antes de fechar o terminal ou desligar o computador. Não inicie outro processo Firebase com `--only auth` ou `--only firestore` usando a mesma pasta: o snapshot de um serviço pode substituir o conjunto.

Para uma cópia de segurança independente, copie `.firebase/emulator-data` depois de a exportação terminar. Não apague nem substitua essa pasta; ela é carregada na próxima inicialização.

## 5. Publicar no Firebase Hosting

Autentique a CLI e selecione o projeto já associado a este app:

```bash
npx -y firebase-tools@latest login
npx -y firebase-tools@latest use banco-de-comodas-e-resistros
```

O arquivo `firebase.json` aponta para a pasta atual como diretório público do Hosting.

Para publicar o Hosting (comando solicitado):

```bash
npx -y firebase-tools@latest deploy --only hosting
```

As regras do Firestore precisam ser publicadas separadamente, ou junto com o Hosting:

```bash
npx -y firebase-tools@latest deploy --only firestore:rules
# Alternativa: npx -y firebase-tools@latest deploy --only hosting,firestore:rules
```

O perfil oferece seis avatares predefinidos e anotações de texto. A escolha do avatar é guardada somente no navegador (localStorage), por conta, e não é enviada ao Firestore. O envio de fotos não está disponível.

## Fichas técnicas de preparação

O módulo **Fichas técnicas** guarda preparações com código automático, ingredientes ligados ao cadastro de alimentos, PB, PL, fator de correção, preço, custos, rendimento, modo de preparo e valores nutricionais informados manualmente com a origem. Fichas podem ser pesquisadas, editadas, duplicadas, inativadas e impressas em A4 ou salvas como PDF pelo navegador. Cada edição registra uma nova versão.

O planejamento escala os ingredientes para o número desejado de porções, consulta os saldos dos lotes e estima as quantidades a adquirir. Salvar uma previsão não altera o estoque. A baixa só ocorre em **Registrar produção real**, após informar consumo real, porções produzidas, perdas e sobras; a operação cria as movimentações de saída e atualiza os lotes numa transação do Firestore.

As permissões da equipe controlam consulta de fichas, manutenção de fichas e planejamento. A confirmação da produção usa a permissão existente de registrar movimentações. O custo usa o peso bruto de compra e o preço informado, convertendo unidades de massa e volume quando compatíveis. Unidades sem conversão conhecida só podem ser comparadas quando forem iguais. Informações nutricionais ficam vazias até serem fornecidas; o sistema não estima valores.

## Planejamento de cardápios

O módulo mantém planejamentos por data e refeição, com preparações vinculadas a fichas técnicas e suas porções. A consulta a fichas exige permissão explícita de leitura; criar, editar e ativar/inativar cardápios exige a permissão de manutenção. Os registros de cardápio não criam lotes nem movimentações e não alteram saldos.


## 6. Login e criação de contas

- No login, não é necessário escolher um cargo: o perfil e as permissões cadastradas determinam as telas liberadas após a autenticação.
- Qualquer pessoa pode solicitar uma conta por e-mail/senha ou Google; novos perfis começam como funcionários pendentes, sem permissões, e aguardam aprovação de um Gestor.
- Contas existentes mantêm papel, status e permissões salvos; os perfis legados continuam compatíveis.
- Gestores podem gerenciar usuários e permissões, administrar desenvolvedores e acessar todos os módulos operacionais.
- Em **Equipe**, o Gestor escolhe entre Administrador, Nutricionista, Estoquista, Cozinheiro, Gestor e Fornecedor e pode habilitar telas e ações individualmente. As ações dependem da permissão de consulta correspondente. Permissões do Estoquista incluem recebimento e conferência vinculados à criação atômica de lote/movimentação, sem liberar movimentações gerais.
- A lista da equipe sinaliza e-mails duplicados e identifica o perfil da sessão atual pelo UID; compare os IDs antes de excluir um cadastro repetido.
- Em **Categorias e unidades**, criação, edição e exclusão podem ser concedidas separadamente. Renomear atualiza os alimentos que usam a opção, e opções em uso não podem ser excluídas.
- Listas de registros e opções do aplicativo são exibidas em ordem alfabética pelo nome ou descrição principal, respeitando acentos e números em português. Etapas operacionais mantêm sua sequência de uso.
- Em **Estoque por lote**, o seletor **Ordenar por** permite escolher alimento/fornecedor, identificação do lote, validade mais distante, fabricação (antiga ou recente) e entrada mais recente. O cabeçalho **Alimento / fornecedor** também alterna entre A–Z e Z–A. A ordem padrão é fornecedor A–Z; datas não informadas ficam no final.
- Em **Estoque por lote**, **Importar planilha de estoque** aceita Excel (`.xlsx`/`.xls`) e CSV com Produto, Unidade, Lote, Fabricação, Validade e Estoque Inicial, e oferece um modelo Excel com instruções. A prévia mostra erros e lotes repetidos antes da gravação. Linhas sem dados de lote são ignoradas; produtos existentes são reutilizados sem sobrescrever seus dados, e cada saldo inicial cria lote e movimentação de entrada. Requer permissão para cadastrar alimentos e lotes.
- Em **Alimentos**, **Importar catálogo** aceita Excel (`.xlsx`/`.xls`) e CSV com Produto e Unidade, além de Categoria e Estoque Mínimo opcionais, e oferece um modelo Excel com instruções. Cadastra itens sem criar lotes ou saldos, preserva produtos já existentes e mostra uma prévia antes da gravação. Requer permissão para cadastrar alimentos.
- Em **Movimentações**, o seletor **Ordenar por** oferece data/hora, tipo, alimento, saldo posterior e responsável, com as direções disponíveis para cada critério. O cabeçalho **Tipo** alterna entre A–Z e Z–A; a exportação CSV segue a ordenação selecionada.
- Em **Conferência de recebimento**, registre o número da nota e seus itens previstos sem alterar o estoque. Os itens devem ser produtos ativos cadastrados em **Alimentos**; não precisam ter lote anterior. Cada alimento pode aparecer uma vez por nota, e notas sem itens não podem ser conferidas. Entregas podem ser conferidas em etapas; informe recebido e aceito, incluindo o motivo de faltas, excedentes ou rejeições. Cada quantidade aceita cria seu lote e movimentação de entrada numa única transação. Notas parciais podem ser encerradas com motivo; notas encerradas não aceitam novas conferências. A tela, registro de notas, conferência e encerramento têm permissões distintas.
- O e-mail de login é exibido como somente leitura; para alterá-lo, atualize a conta no Firebase Authentication.
- Perfis `pendente`, `recusado` ou `bloqueado` não acessam o app. Um Gestor pode aprovar ou desbloquear o usuário na tela Equipe.

## 7. Estoque, lotes e auditoria

- O saldo inicial é informado no cadastro do lote. O lote e a movimentação inicial são gravados em uma única transação do Firestore; não cadastre o mesmo saldo novamente como entrada.
- Entradas e saídas recebem quantidades positivas. Ajustes recebem o **novo saldo final** do lote (pode ser zero).
- A saída é recusada quando excede o saldo atual. A transação relê o lote antes de alterar o saldo, reduzindo risco de concorrência e duplicidade.
- O histórico registra responsável, data, quantidade movimentada, saldo anterior e posterior. As regras impedem edição de movimentações já gravadas.
- Para editar a quantidade de um alimento, use o ajuste opcional de lote na tela de edição. Isso cria um registro no histórico.
- Quantidades previstas em notas de entrada não compõem o saldo. Na conferência, somente a quantidade aceita gera lote e entrada no histórico; recebimentos parciais e divergências ficam no histórico da nota.

## 8. Dados de demonstração (opcional)

Depois de entrar como Gestor, acesse uma vez `https://SEU-DOMINIO/?seed=1` (ou `http://localhost:5500/?seed=1`). Serão inseridos cinco alimentos de exemplo, somente se ainda não houver alimentos. O parâmetro não cria lotes nem movimentações. Remova `?seed=1` depois do uso.

## 9. Verificação local

Com Node.js 18 ou superior:

```bash
npm run check
```

O script verifica a sintaxe JavaScript, os imports relativos, as referências de IDs estáticos/dinâmicos do HTML e a função pura de cálculo de saldo para entrada, saída, ajuste e bloqueio de saldo negativo. Também valida datas locais e rejeita datas impossíveis. Testes reais de Authentication/Firestore dependem de um projeto Firebase configurado ou do Firebase Emulator Suite.

## 10. Segurança e observações de implantação

- A configuração Web Firebase não é segredo. Não coloque chaves de service account no navegador.
- As regras exigem login, negam permissões a novos perfis até aprovação de um Gestor e reservam gestão de equipe e desenvolvedores ao Gestor. Os mapas legados de permissões continuam aceitos.
- As permissões de leitura e de cada ação são verificadas separadamente no cliente e nas regras do Firestore. Conferências autorizadas podem gravar apenas os lotes/movimentações vinculados à transação de recebimento; isso não concede permissão geral de movimentação.
- O app é PWA instalável, mas operações que dependem do Firebase precisam de conexão. O service worker mantém o shell estático disponível em cache; ele não simula gravações offline.
- O próprio usuário pode escolher um entre cinco avatares locais e editar anotações pessoais de texto no Perfil. A interface não oferece fotos ou notas anexadas a alimentos ou lotes. Registros preexistentes são mantidos; fotos antigas indisponíveis são indicadas na lista.
- Os lembretes de vencimento pedem permissão pelo botão no app e verificam os lotes enquanto a aplicação está aberta, ao voltar para a tela e a cada seis horas. Para receber avisos quando o app estiver fechado, é necessário configurar envio push no servidor.
- Antes de uso real, valide as regras no Firebase Emulator Suite, configure backups e revise as permissões dos usuários de acordo com os procedimentos internos da UAN.
