# Gestão de Estoque UAN

Aplicativo web responsivo para organizar alimentos, lotes, validades e movimentações de uma Unidade de Alimentação e Nutrição. Inclui perfil pessoal com foto e anotações privadas. Os dados existentes do Firestore são mantidos quando a interface é atualizada. O projeto usa HTML, CSS e JavaScript ES Modules sem framework e sem etapa de build. O botão **Ativar avisos** envia notificações locais 7, 3 e 1 dia antes do vencimento dos lotes com saldo.

## 1. Estrutura

```text
/index.html
/firebase-config.js
/firestore.rules
/firebase.json
/manifest.webmanifest
/sw.js
/icons/icon-192.png
/icons/icon-512.png
/css/{base.css,layout.css,components.css,pages.css}
/js/main.js
/js/firebase.js
/js/config.js
/js/controllers/app.js
/js/models/{auth.js,alimentos.js,lotes.js,notasEntrada.js,funcionarios.js,catalogos.js,notificacoesValidade.js,anotacoes.js}
/js/views/{modal.js,toast.js,tabela.js,formularios.js,anotacoes.js}
/js/controllers/{login.js,visaoGeral.js,alimentos.js,estoquePorLote.js,importarEstoque.js,conferenciaRecebimento.js,movimentacoes.js,funcionarios.js,catalogos.js,relatorios.js,perfil.js}
/js/utils/{datas.js,formatacao.js,validacao.js,sanitizar.js,estoque.js,erros.js}
/js/utils/{conferencia.js,planilhaEstoque.js}
/js/vendor/xlsx.mjs
/js/utils/csv.js
/seed.js
```

## Arquitetura MVC

- **Models (`js/models/`)** concentram as operações de dados e regras de domínio, incluindo o acesso ao Firebase.
- **Controllers (`js/controllers/`)** controlam autenticação, navegação e ações das telas, chamando os models.
- **Views (`js/views/`)** reúnem componentes reutilizáveis de interface, como modais, tabelas, formulários, anotações e notificações visuais. Os controllers das telas montam o conteúdo específico de cada página e conectam seus eventos às ações.
- `js/main.js` é o ponto de entrada e carrega o controlador principal em `js/controllers/app.js`.

## 2. Conectar ao Firebase

Este app já está conectado ao projeto Firebase `banco-de-comodas-e-resistros` por `firebase-config.js`. O arquivo `.firebaserc` seleciona esse mesmo projeto para os comandos da CLI. O banco Firestore Standard `(default)` já existe na região `southamerica-east1`, então não é necessário criar outra instância.

No Firebase Console, confirme que **Authentication → Sign-in method** tem **E-mail/senha** e **Google** habilitados e que `localhost` e o domínio de produção estão em **Authorized domains**. A configuração Web e a API key do Firebase são identificadores públicos; a segurança dos dados é aplicada pelas regras do Firestore e pelas restrições do projeto. Publique `firestore.rules` antes de liberar o sistema aos usuários.

O código utiliza o Firebase JavaScript SDK **13.4.0** via CDN oficial. Consulte as [notas oficiais de versão](https://firebase.google.com/support/release-notes/js) para atualizar a versão, caso necessário.

## 3. Cadastro e aprovação de contas

Novas contas criadas por e-mail/senha ou Google recebem apenas um perfil de `funcionario`, com status `pendente` e sem permissões. Um Gestor já cadastrado precisa aprovar o usuário, escolher o cargo e revisar os acessos. O cadastro público não pode criar nem promover Gestores.

Perfis existentes mantêm papel, status e permissões. O Gestor pode atribuir os cargos Gestor, Nutricionista, Estoquista ou Personalizado. Nutricionista recebe todas as permissões operacionais; Estoquista recebe consulta ao estoque e criação/conferência/encerramento de recebimentos. Todo funcionário com acesso à tela de conferência também pode conferir produtos; criar e encerrar notas continuam como permissões separadas. Administração da equipe e equipe de desenvolvedores continuam exclusivas do Gestor.

## 4. Rodar localmente

É necessário servir os arquivos por HTTP; não abra `index.html` diretamente com `file://`.

Com Python instalado, na pasta do projeto:

```bash
python -m http.server 5500
```

Acesse `http://localhost:5500`. Também é possível usar a extensão Live Server do VS Code. Em `localhost`, Authentication e Firestore usam os emuladores vazios do projeto de teste `demo-uan-test`; o site publicado continua usando o Firebase real. Inicie os emuladores em um segundo terminal, na raiz do projeto:

```bash
npm exec --yes --package=node@22 --package=firebase-tools@14.12.0 -- firebase emulators:start --only auth,firestore --project demo-uan-test --import=.firebase/emulator-data --export-on-exit
```

O runtime Java 25 fica em `.tools/java-25` neste projeto. O terminal integrado do VS Code seleciona esse Java automaticamente. Em outro terminal, inicie os emuladores com:

```bash
JAVA_HOME="$PWD/.tools/java-25" PATH="$PWD/.tools/java-25/bin:$PATH" npm exec --yes --package=node@22 --package=firebase-tools@14.12.0 -- firebase emulators:start --only auth,firestore --project demo-uan-test --import=.firebase/emulator-data --export-on-exit
```

Deixe os emuladores e o servidor HTTP ativos enquanto testa. O painel fica em `http://localhost:4000`. Na primeira inicialização, o emulador começa sem usuários e dados de negócio; depois, os dados são salvos e restaurados automaticamente.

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

O perfil oferece cinco avatares predefinidos e anotações de texto. A escolha do avatar é guardada somente no navegador (localStorage), por conta, e não é enviada ao Firestore. O envio de fotos não está disponível.


## 6. Login e criação de contas

- No login, não é necessário escolher um cargo: o perfil e as permissões cadastradas determinam as telas liberadas após a autenticação.
- Qualquer pessoa pode solicitar uma conta por e-mail/senha ou Google; novos perfis começam como funcionários pendentes, sem permissões, e aguardam aprovação de um Gestor.
- Contas existentes mantêm papel, status e permissões salvos; os perfis legados continuam compatíveis.
- Gestores podem gerenciar usuários e permissões, administrar desenvolvedores e acessar todos os módulos operacionais.
- Em **Equipe**, o Gestor escolhe um cargo predefinido ou Personalizado e pode habilitar telas e ações individualmente. As ações dependem da permissão de consulta correspondente. Permissões do Estoquista incluem recebimento e conferência vinculados à criação atômica de lote/movimentação, sem liberar movimentações gerais.
- A lista da equipe sinaliza e-mails duplicados e identifica o perfil da sessão atual pelo UID; compare os IDs antes de excluir um cadastro repetido.
- Em **Categorias e unidades**, criação, edição e exclusão podem ser concedidas separadamente. Renomear atualiza os alimentos que usam a opção, e opções em uso não podem ser excluídas.
- Listas de registros e opções do aplicativo são exibidas em ordem alfabética pelo nome ou descrição principal, respeitando acentos e números em português. Etapas operacionais mantêm sua sequência de uso.
- Em **Estoque por lote**, o seletor **Ordenar por** permite escolher alimento/fornecedor, identificação do lote, validade mais distante, fabricação (antiga ou recente) e entrada mais recente. O cabeçalho **Alimento / fornecedor** também alterna entre A–Z e Z–A. A ordem padrão é fornecedor A–Z; datas não informadas ficam no final.
- Em **Estoque por lote**, **Importar planilha** aceita Excel (`.xlsx`/`.xls`) e CSV com Produto, Unidade, Lote, Fabricação, Validade e Estoque Inicial. A prévia mostra erros e lotes repetidos antes da gravação. Produtos existentes são reutilizados sem sobrescrever seus dados; produtos novos recebem a categoria escolhida, e cada saldo inicial cria lote e movimentação de entrada. Requer permissão para cadastrar alimentos e lotes.
- Em **Movimentações**, o seletor **Ordenar por** oferece data/hora, tipo, alimento, saldo posterior e responsável, com as direções disponíveis para cada critério. O cabeçalho **Tipo** alterna entre A–Z e Z–A; a exportação CSV segue a ordenação selecionada.
- Em **Conferência de recebimento**, registre a nota e seus itens previstos sem alterar o estoque. Os dados da nota e os itens são opcionais; cada alimento pode aparecer uma vez por nota, e notas sem itens não podem ser conferidas. Entregas podem ser conferidas em etapas; informe recebido e aceito, incluindo o motivo de faltas, excedentes ou rejeições. Cada quantidade aceita cria seu lote e movimentação de entrada numa única transação. Notas parciais podem ser encerradas com motivo; notas encerradas não aceitam novas conferências. A tela, registro de notas, conferência e encerramento têm permissões distintas.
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
