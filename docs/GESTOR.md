# GESTOR — P-16 MacroHard Todo

**Estado:** 2026-12-24 · app deste PC apontando para o WebDAV oficial HostGator e sincronizando (IF-20261224-005); antes: pareamento Microsoft To Do → MacroHard HostGator — a IF-20261223-004 foi **parcial** (leitura de 38 de 65 listas); a IF-20261223-005 enumerou por `/me/todo/lists/delta` (65 listas, 678 abertas, 319 concluídas), criou as listas e tarefas que faltavam no HostGator e provou faltantes = 0 e duplicadas criadas = 0; a IF-20261223-006 agrupou 31 listas em 4 grupos no HostGator (Idas e voltas, Tarefas Horários determinados, Projetos, Informativos) e explicou o 696 x 376 (o 376 é a foto do app local antes da IF-005); WebDAV local e autostart seguem pendências do DEV. **Atualização 2026-12-24 (IF-20261224-005):** o app deste PC aponta para o WebDAV oficial HostGator e sincroniza (69 listas/816 tarefas/4 grupos no app e no HostGator; `lastSyncAt` 2026-12-24 06:30:23Z; 18 tarefas de `🎒 Coisas pra o CTM` desmarcadas no PC subiram ao HostGator); credencial do app regravada com a senha do HostGator; autostart local (`MacroHard Todo - Sincronizacao.lnk`) removido; a cópia local duplicada de 12 tarefas + 1 lista saiu do DB do app com backup e não foi enviada ao HostGator; as 12 cópias oficiais duplicadas seguem no HostGator aguardando decisão do DEV. **Atualização 2026-12-24 (IF-20261224-006):** fork com o merge do upstream `v0.4.3-beta.2` no `master` (`7d25f1f`: atalhos globais opt-in, `AltGr+W` não é mais interceptado; `shortcuts.rs` + tela Settings → General → Global Shortcuts) e testado — npm 591/591, vitest shortcut 3/3, `cargo check` exit 0, cargo lib 30/30, `shortcuts::tests` 3/3; `verify.mjs` só parou no `cargo fmt --check` por versão do rustfmt (77 diffs em 10 arquivos: 7 intocados pelo merge + 3 tocados — `lib.rs`, `shortcuts.rs`, `storage.rs`; nada reformatado) **Atualização 2026-12-24 (IF-20261224-008):** lista `🎒 Coisas pra o CTM` conferida no WebDAV oficial com as **18 tarefas abertas** (`completed=false`, `updatedAt` 02:20:40–54Z, `updatedBy` `dev_846662bc…`) — estado pedido já subira no sync da IF-20261224-005; verificação idempotente pelo CLI oficial `todo` 0.4.2 (**0 ações**, 0 divergências), GET HTTPS 200/530.829 B/sha256 = ETag `e3090052…`, 69 listas/816 tarefas/4 grupos inalterados; espelho Microsoft To Do com as mesmas 18 abertas
**Perfil:** `macrohard-p16`

## Projeto

MacroHard Todo é a alternativa open-source (MIT) e local-first ao Microsoft To
Do, baseada no fork oficial `lei-ctyh/MacroHardTodo` (Tauri v2/React no
desktop, Expo/React Native no celular, CLI/MCP, sincronização WebDAV em
`MacroHardTodo/data.json` e anexos em `attachments/`). O objetivo do P-16 é a
instalação na máquina do Marlon (ligada 24 h como servidor local), o acesso
pelo celular via Tailscale e a documentação das features para enviar aos
autores oficiais. O repositório de trabalho é o `NMarlon/MacroHard-Todo`
(`origin`, branch `master`); `upstream` e `fork` não recebem push. O endpoint
WebDAV na HostGator foi implantado e testado na ordem IF-20261222-008; a
migração dos dados reais continua dependendo de aprovação nova do Marlon.

## Como rodar

- **Portátil:** gerar com
  `powershell -NoProfile -ExecutionPolicy Bypass -File local\windows\portable\build_portable.ps1`
  → `dist\portable\MacroHard-Todo-Portable-0.4.2.zip`; descompactar e executar
  `Iniciar MacroHard Todo.cmd` (inicia o servidor com `pythonw` e abre
  `macrohard-todo.exe`).
- **Instalador:** gerar com
  `powershell -NoProfile -ExecutionPolicy Bypass -File local\windows\installer\build_installer.ps1`
  → `dist\installer\MacroHard-Todo-Setup.exe`; instalar com duplo clique ou
  `/silent`. Instala por usuário em
  `%LOCALAPPDATA%\Programs\MacroHard-Todo-Local\`, cria atalhos (Área de
  Trabalho, Menu Iniciar, Startup), `webdav.env`, `sync-data`, scripts `.cmd`,
  `ACESSO-CELULAR.txt`, `LEIA-ME.txt` e `install.log`.
- **App:** atalho `MacroHard Todo` ou
  `%LOCALAPPDATA%\Programs\MacroHard-Todo-Local\macrohard-todo.exe`. Dados do
  app em `%APPDATA%\com.macrohardtodo.app\todo-data.json`.
- **Servidor manual:** `python local\webdav_server.py --env <webdav.env>
  [--auto-init]`. Bind padrão `127.0.0.1:8789` (nunca `0.0.0.0`).
- **Testes:** `python local\tests\test_webdav_server.py -v` e
  `python local\tests\e2e_installed_service.py --env <webdav.env> --url http://127.0.0.1:8789/mht-teste`
  (o e2e recusa o caminho de produção `/mht` e limpa o que cria).

## Servidor e sincronização

`local/webdav_server.py` usa apenas a biblioteca padrão do Python 3.11. Lê
`MHT_WEBDAV_USER`, `MHT_WEBDAV_PASS`, `MHT_WEBDAV_PORT` (padrão 8789) e
`MHT_WEBDAV_ROOT` (padrão `<pasta do env>\sync-data`) de um arquivo `KEY=VALUE`,
com overrides `--root --port --user --pass --host`. Exige HTTP Basic em todas
as requisições (`hmac.compare_digest`), nunca registra senha nem
`Authorization`, responde `Server: MacroHardTodoLocalWebDAV/1.0`, implementa
`OPTIONS`, `PROPFIND` (`207`, `Depth` 0/1), `MKCOL` (`201/405/409`),
`GET/HEAD` (`200/404`, `If-None-Match` → `304`), `PUT` (`201/204`, `If-Match`
forte → `412`, limite 64 MB → `413`), `DELETE` (`204/404/409`) e ETag forte
`"<sha256 hex>"`. Rejeita traversal (`..`, `%2e%2e`, barra invertida, NUL) e
suporta UTF-8. Em falha de bind (`OSError`/`EADDRINUSE`), registra linha
legível em `MHT_WEBDAV_LOG` ou `stderr` e sai com código `3`. O instalador
preserva `MHT_WEBDAV_USER/PASS/ROOT` em `webdav.env` existente, regrava
`MHT_WEBDAV_PORT=8789`, inicia o `pythonw` e sonda `http://127.0.0.1:<porta>/mht/`
por até ~5 s esperando `401`, gravando `server probe: 401` ou
`AVISO: servidor nao respondeu 401 (porta ocupada?)` no `install.log`.

O servidor instalado usa a raiz
`%LOCALAPPDATA%\Programs\MacroHard-Todo-Local\sync-data`; a URL
`https://SEU-PC.SEUTAILNET.ts.net:8445/mht` grava em
`sync-data\mht\MacroHardTodo\data.json` e anexos. O usuário padrão é `marlon`;
a senha fica somente na linha `MHT_WEBDAV_PASS` do `webdav.env` da instalação
(nunca versionar, nunca imprimir).

**Correção e prova viva em 2026-12-22 (IF-20261222-004):** a porta padrão foi
trocada para `127.0.0.1:8789` (livre; o processo de outro projeto que ocupa a
porta antiga não foi tocado). Após reinstalar com `MacroHard-Todo-Setup.exe
/silent` (exit 0, senha preservada — hash SHA-256 pré/pós idêntico, sem
imprimir o valor — e `install.log` com `server probe: 401`), o `pythonw.exe`
com `webdav_server.py --env ...` ficou escutando em `127.0.0.1:8789`; o
`tailscale serve status` passou a mostrar `:8445 -> http://127.0.0.1:8789`
(demais mapeamentos 10000/443/8443/8444 inalterados). `curl.exe PROPFIND
Depth: 0` retornou `401` + `WWW-Authenticate` + `Server:
MacroHardTodoLocalWebDAV/1.0` tanto em `http://127.0.0.1:8789/mht/` quanto em
`https://SEU-PC.SEUTAILNET.ts.net:8445/mht/`. O
`e2e_installed_service.py` passou **28/28** nas duas URLs (`/mht-teste`);
`/mht-teste` foi removido e `/mht` de produção manteve somente as pastas
vazias `MacroHardTodo\attachments`. O app instalado abriu com título
`MacroHard Todo`, fechou, e o servidor `pythonw` continuou vivo. A sonda do
instalador e o código de saída `3` do servidor em bind ocupado foram testados
(`EXIT=3` e linha `bind failed: 127.0.0.1:<porta> already in use (EADDRINUSE)`).

## Celular

- APK oficial: asset `MacroHard-Todo_0.4.2_android-arm64-v8a.apk` da release
  `v0.4.2` do GitHub oficial (link e justificativa em
  `local/docs/FEATURE-2-CELULAR.md`).
- Tailscale no PC e no celular; publicar somente na tailnet com
  `tailscale serve --bg --https=8445 http://127.0.0.1:8789`.
- Script auxiliar: `local\windows\configurar-celular.ps1` garante o
  `tailscale serve`, descobre o DNS do tailnet por `tailscale status --json`
  (ou `-TailnetHost`) e imprime URL, usuário e caminho do `webdav.env` — sem
  imprimir a senha.
- Configuração no app (PC e celular): **Settings → WebDAV Sync** → URL
  `https://SEU-PC.SEUTAILNET.ts.net:8445/mht`, usuário `marlon` e senha do
  `webdav.env` → **Test connection** → **Save & Sync**.
- O celular precisa manter o Tailscale ativo; a porta 8789 fica só em
  loopback e não deve ser exposta publicamente.

## Estrutura de `local/`

- `local/README.md` — visão geral, mapa, quick start, proven × não testado,
  licença MIT e sugestão de envio ao upstream.
- `local/webdav_server.py` — servidor WebDAV stdlib (fallback local).
- `local/macrohard-dav/` — endpoint WebDAV PHP 8 + MySQL para a HostGator
  (`dav.php`, `install.php`, `config.php.example`, `schema.sql`, `.htaccess`,
  `status.php`, `README.md`), com config/dados fora do web root.
- `local/tests/test_webdav_server.py` — 19 testes unitários.
- `local/tests/e2e_installed_service.py` — 28 verificações E2E contra serviço
  real via `webdav.env`.
- `local/windows/portable/build_portable.ps1` — monta o portátil oficial +
  servidor; verifica SHA-256 contra `SHA256SUMS.txt` e hashes fixados.
- `local/windows/installer/MacroHardTodoSetup.cs` — instalador C# 5/.NET 4.x
  WinForms por usuário, com `/silent`.
- `local/windows/installer/build_installer.ps1` — compila com `csc.exe`
  embutindo `macrohard-todo.exe` e `webdav_server.py`.
- `local/windows/configurar-celular.ps1` — orientação de celular/Tailscale.
- `local/docs/FEATURE-1-ABRIR-E-RODAR.md`,
  `FEATURE-2-CELULAR.md`, `FEATURE-3-SERVIDOR-PAGO.md`,
  `GUIA-RAPIDO-PT-BR.md` — documentação das features (as três primeiras em
  inglês para o upstream; guia rápido em PT-BR).
- `docs/GESTOR.md` — este caderno.

## Ordem IF-20261222-003 — entregue e medido

- **Item A (SOUL fora do repo):** `...\hermes\profiles\macrohard-p16\SOUL.md`
  substituído por escrita única em UTF-8 sem BOM; 3.679 bytes, SHA-256
  `fa0f92d4c68eeeba9dcbf72aa254cd45314a5523bfa07c46ab406c4516eccfa4`
  (não commitado).
- **Item B:** `local/webdav_server.py` criado (25.547 bytes, SHA-256
  `40729ae4a17e9ee463404f8cdcf2503cab442e1c50acf66e98f4d1c1145603b4`).
- **Item C:** testes 19/19 PASS; `build_portable.ps1` gerou zip portátil de
  5.252.335 bytes (SHA-256
  `ab9a9cb8bd7a4983ce8e32d1fee9a91b69e3c3fbd6501a706deeec07be600ffa`);
  `build_installer.ps1` gerou `MacroHard-Todo-Setup.exe` de 15.627.264 bytes
  (SHA-256
  `3c83e016a8157818224b6fe4386ba727e5eea9c734fd9dfaca1d22618a0ccc90`);
  instalação `/silent` saiu 0 e criou arquivos/atalhos; app instalado e
  portátil abriram com processo e título `MacroHard Todo`; e2e 28/28 nas
  portas isoladas naquela rodada (resolvido na IF-20261222-004 abaixo).
- **Item D:** `local/windows/configurar-celular.ps1` e
  `local/docs/FEATURE-2-CELULAR.md`; script executado sem imprimir senha.
- **Item E:** `local/docs/FEATURE-3-SERVIDOR-PAGO.md` (somente plano; nada
  criado/enviado à HostGator).
- **Item F:** `local/README.md` e os 4 documentos em `local/docs/` + este
  caderno; hashes dos arquivos em `FEATURE-1-ABRIR-E-RODAR.md`.
- **Não feito por escopo/proibição:** nenhum arquivo do app upstream editado,
  nenhum push em `upstream`/`fork`, nenhuma release no GitHub, nenhum deploy
  ou conta na HostGator, nenhuma migração das tarefas reais do Microsoft To Do,
  nenhum segredo ou hostname real de tailnet nos arquivos commitados.

## Ordem IF-20261222-004 — correção da porta e prova viva

- **Código/build/docs:** porta padrão 8789 em `local/webdav_server.py`
  (`--auto-init`, `MHT_WEBDAV_PORT`, `ACESSO-CELULAR.txt`), instalador C#,
  `configurar-celular.ps1`, `build_portable.ps1`, `local/tests/` (ajuste de
  porta esperada e exemplo de URL) e docs; a porta antiga tem 0 ocorrências em
  `local` e `docs/GESTOR.md`.
- **Servidor:** bind ocupado agora registra
  `bind failed: 127.0.0.1:<porta> already in use (EADDRINUSE)` no
  `MHT_WEBDAV_LOG`/stderr e sai com código 3 (medido `EXIT=3`).
- **Instalador:** preserva `MHT_WEBDAV_USER/PASS/ROOT` e regrava
  `MHT_WEBDAV_PORT=8789`; sonda pós-start `http://127.0.0.1:<porta>/mht/` por
  até ~5 s esperando 401; loga `server probe: 401` (ou aviso no log e no
  status da GUI, sem falhar a instalação).
- **Testes:** `python local\tests\test_webdav_server.py -v` → **19/19 PASS**.
- **Artefatos:** zip portátil 5.252.365 bytes, SHA-256
  `f49093a9f3d0d66cc11b4b145e16710a6733d57470ebdc09e01030db5dbd3796`;
  instalador 15.629.312 bytes, SHA-256
  `10a3dd1d6ed47e6e2c1af1f24c3f4bfeb312e2ab39c2ba858efaec2b2f8d2dfc`.
- **Prova viva:** instalação `/silent` exit 0, senha preservada (hash SHA-256
  do valor idêntico antes/depois, sem imprimir), `install.log` com `server
  probe: 401`, `127.0.0.1:8789 LISTENING` em `pythonw.exe` com
  `webdav_server.py --env ...`, Tailscale `:8445 -> http://127.0.0.1:8789`,
  `curl` 401 nas URLs local e Tailscale, e2e **28/28** nas duas URLs,
  `/mht-teste` removido e `/mht` de produção intacto, app instalado abriu
  (`MainWindowTitle = MacroHard Todo`) e fechou com servidor ainda vivo.

## Ordem IF-20261222-008 — WebDAV na HostGator (servidor pago)

- **Endpoint final:** `https://techfinder.dev.br/macrohard-dav/mht` (HTTP
  Basic, usuário `marlon`). A senha fica somente em
  `C:\Users\Marlon\AppData\Local\hermes\cache\scratch\p16-hostgator-secrets.txt`
  (chave `MHT_WEBDAV_PASS`) e no `webdav.env` equivalente, fora do repo; nunca
  foi impressa.
- **Pacote:** `local/macrohard-dav/` com `dav.php`, `install.php`,
  `config.php.example`, `schema.sql`, `.htaccess`, `status.php` e `README.md`.
- **Servidor:** só `public_html/macrohard-dav/` foi criado; nada mais em
  `public_html` mudou (23 → 24 entradas, só `macrohard-dav` nova). Config em
  `macrohard-dav/config/` negada por `.htaccess`; bytes em
  `/home4/marlo470/macrohard-dav-data/` (fora do web root; HTTP 404).
- **Banco:** tabelas `mht_users`, `mht_files`, `mht_state` no banco MySQL já
  existente do Tech Finder (`TF_DB_*`), prefixo `mht_`, sem alterar tabelas do
  site.
- **Medido:** self-test do `install.php` **13/13 PASS**;
  `e2e_installed_service.py` **28/28 PASS** contra `.../mht-teste`; PROPFIND
  anônimo `401` e autenticado `207`; ciclo MKCOL/PUT/GET (ETag = SHA-256 do
  corpo)/`304`/If-Match `412` e `204`/DELETE; anexo binário idêntico; site
  principal `200` e PROPFIND fora do endpoint `405`. `install.php` foi apagado
  depois.
- **PC desligado:** o endpoint roda na HostGator; os testes foram HTTPS direto
  no servidor, sem depender do PC, do `webdav_server.py`, da porta 8789 ou do
  Tailscale. O servidor local continua como fallback.
- **Limitação:** o Cloudflare remove o cabeçalho `ETag` da resposta
  `201 Created` (a origem Apache/HostGator envia; medido direto no IP);
  `GET` 200, `304` e `204` mantêm, e o `PROPFIND` traz `getetag` no XML.
  O app usa o validador do GET; o primeiro upload de um arquivo novo vai
  sem `If-Match`.
- **Passo a passo do NMarlon (PC e celular):** Settings → WebDAV Sync → URL
  `https://techfinder.dev.br/macrohard-dav/mht` → usuário `marlon` → senha do
  arquivo `p16-hostgator-secrets.txt` → **Test connection** → **Save & Sync**.
  A URL local (`https://SEU-PC.SEUTAILNET.ts.net:8445/mht`) pode ficar salva
  como alternativa.

## Ordem IF-20261223-003 — sync pelo app no WebDAV local/Tailscale e tarefas via CLI oficial `todo`

- **Contexto medido antes (Gestor, 2026-12-23 ~01:55):** o app estava
  configurado com `settings.webdavUrl` = `https://techfinder.dev.br/macrohard-dav/mht`
  (configuração de 01:45, feita por caminho não registrado), `webdavUser` =
  `marlon`, `webdavAutoSyncOnChange` = true, `lastSyncAt` = 1798001154713
  (01:45:54), e falhava desde 01:52 (`error sending request` no `app.log`).
  Existe `data.json` na HostGator (492 tarefas, `deviceId`
  `dev_mxyr1bke-rdfv88vj`, `lastSyncAt` 1798001115136 = 01:45:15) — **não
  tocado** nesta ordem. O servidor local `127.0.0.1:8789` não tinha
  `mht/MacroHardTodo/data.json` (só `attachments/`).
- **Feito pelo OpenCode (brief `briefs/2026-12-23-p16-sync-webdav-e-tarefas.md`,
  ordem `IF-20261223-003`):** fechou o app (PID 21460, `taskkill` gracioso e
  depois `/F`), backup do `todo-data.json` em
  `...\hermes\profiles\macrohard-p16\cache\scratch\todo-data-pre-sync-20261223.json`
  (371.566 B, SHA-256 `2BB623E286C03D721985FC5816FA73413208A712BB688F7D10232BFCC0404045`),
  trocou **só** `settings.webdavUrl` para
  `https://marlon-dell-pc.tail6ded59.ts.net:8445/mht` (JSON compacto, UTF-8
  sem BOM, `lists` 39, `tasks` 492, `deviceId`
  `dev_846662bc-e625-4206-acee-49e6f50a2db0` inalterado), regravou a
  credencial do Windows Credential Manager no formato do keyring-rs 2.3.3
  (target `webdav-password.MacroHardTodo`, user `webdav-password`, blob
  UTF-16LE sem nulo, type 1, persist 3; leitura de volta `igual: True`) com a
  senha do `webdav.env` local (nunca impressa), reabriu o app (PID 20268).
  O primeiro poll falhou porque o servidor local `8789` e o `tailscale serve
  :8445` **estavam fora do ar** (o `pythonw` do servidor não estava rodando e
  o mapeamento 8445 tinha sumido); o Gestor reiniciou o servidor
  (`pythonw.exe webdav_server.py --env webdav.env`, PID 37336) e restaurou
  `tailscale serve --bg --https=8445 http://127.0.0.1:8789`. Em seguida o
  próprio app sincronizou: `lastSyncAt` local 1798003073189 (02:17:53),
  `GET http://127.0.0.1:8789/mht/MacroHardTodo/data.json` → `200` (378.446 B),
  `PROPFIND Depth: 1` lista `data.json`, `app.log` sem erro depois de
  02:17:24.
- **Tarefas (Gestor, CLI oficial `todo` 0.4.2, `TODO_WEBDAV_URL=http://127.0.0.1:8789/mht`,
  `TODO_AGENT_ID=agent:p16-gestor`):**
  - **Decisão da lista:** `📆 Planejamento Semanal` **não** é a mesma que
    `📆 Planejamento Semanal (AGENDAR)` (`list_4e6bf149-2c9d-4e91-8f38-0169f67d696f`,
    mantida intacta) — o nome exato pedido é diferente. Criada a lista nova
    `📆 Planejamento Semanal` = `list_c5c20e0e-00a1-45e5-a178-dc510ca53f7b`.
  - `👞 Engraxar o sapato` → `task_32a254a3-cec6-4d86-a6e3-84a77ea5d051` na lista
    nova.
  - Lista `👨‍🏫 Distrito 48B POR6` (`list_3233e4c8-90ce-49d7-83e5-234864bf7344`):
    conferido antes (19 ativas, nenhuma com os títulos pedidos) e criadas 11
    tarefas via `todo batch` com os títulos exatos: `⛪ Avisar o distrito sobre
    o Templo de amanhã cedo (cafeteria 07:00)` (`task_af07185e-…`), `⏰ Tempo
    de companheiro é pra modelos de Experiência, SOMENTE nisso`
    (`task_bd94d0ca-…`), `📵 Facebook está proibido, somente Experiencia e
    família` (`task_6c69b182-…`), `🙏 Oração com tu, teu tua!!`
    (`task_c7de8574-…`), `🙏 Oração é nós em grupo` (`task_c0e26d5b-…`),
    `📢 INFORMAR:` (`task_c8a5e0ee-…`), `✝️ em nome de Jesus Crsito, amém,
    tornar mais sagrado. não usar, à não ser se for oficial`
    (`task_6e122732-…`), `💍 Não mais que um brinco` (`task_54261211-…`),
    `🎯 Prática SOMENTE do respectivo necessário na hora` (`task_5fc02d90-…`),
    `✏️ Corrija durante a prática` (`task_1fddfdc5-…`), `⏱️ Defina começo e
    fim da prática` (`task_4b776c45-…`).
  - **Leitura de volta (`todo tasks --list ... --json`):** 1 tarefa na lista
    nova; 29 na Distrito 48B (18 antigas + 11 novas, 1 por título); o app
    local puxou no poll seguinte (`lastSyncAt` 1798003343116, 40 listas, 504
    tarefas).
- **Não tocados:** HostGator/`techfinder.dev.br`, site Tech Finder, servidor
  local (`webdav_server.py`, `webdav.env`, `sync-data` exceto o `data.json`
  criado pelo app), demais tarefas/listas, segredos.
- **Nota de execução (OpenCode):** com o serviço de fundo do OpenCode o shell
  falhava (`failed to spawn ...\WindowsApps\...\tools\git-...\usr\bin\bash.exe:
  Acesso negado (os error 5)` e `rg.exe EPERM`); a sessão que funcionou
  (`ses_d5eb07805ffeKNYuj8pey1tMg7`, log
  `logs/oc-20261223-p16-sync-webdav-e-tarefas-3.log`, exit 0) rodou com
  `oc-brief.ps1 -Standalone` e PATH com o Git for Windows
  (`C:\Program Files\Git\usr\bin;...\Git\cmd;...`) na frente. As duas
  tentativas anteriores (`-2.log` e o log inicial) ficaram bloqueadas sem
  alterar nada.
- **Execução paralela (medida 2026-12-23 02:29):** outra sessão do GESTOR-P16
  (perfil `macrohard-p16`, relato
  `briefs/2026-12-23-p16-hostgator-12-tarefas-relatorio.md`, 02:26) executou a
  mesma ordem com rumo para o HostGator: criou `📆 Planejamento Semanal` =
  `list_4b98f475-71cf-4097-8fe4-8e466cc4ca8d` e as 12 tarefas no `data.json`
  da HostGator (`GET` 02:29: 40 listas, 504 tarefas, `deviceId`
  `dev_mxyr1bke-rdfv88vj`; a lista `list_c5c20e0e…` deste trabalho não está
  lá). Os dois remotos têm as 12 tarefas com IDs diferentes (local:
  `list_c5c20e0e…`/`task_32a254a3…` etc.; HostGator: `list_4b98f475…`/
  `task_7b6940fd…` etc.). O app deste PC está apontado para o local
  (Tailscale). Decisão de rumo (local × HostGator; o que fazer com a
  duplicata) é do DEV via MegaMan; nada foi apagado.

## Ordem IF-20261223-003 (mudança de rumo, 2026-12-23 01:46) — HostGator oficializado e 12 tarefas pelo CLI `todo`

- **Mudança do DEV (repasse do MegaMan):** não usar mais o WebDAV local; oficializar
  somente `https://techfinder.dev.br/macrohard-dav/mht` (usuário `marlon`). O
  registro anterior desta ordem (sync no WebDAV local/Tailscale) fica como histórico
  e NÃO é o vigente. Este PC tinha voltado para a URL Tailscale
  (`settings.webdavUrl` = `https://marlon-dell-pc.tail6ded59.ts.net:8445/mht`,
  `lastSyncAt` 1798003343116) e o app sincronizou com o servidor LOCAL em 02:17.
- **12 tarefas no HostGator (feito e medido pelo Gestor, CLI oficial `todo` 0.4.2
  com `TODO_WEBDAV_URL=https://techfinder.dev.br/macrohard-dav/mht`,
  `TODO_WEBDAV_USER=marlon`, senha lida em runtime do
  `p16-hostgator-secrets.txt`, `TODO_AGENT_ID=hermes-gestor-p16`; o OpenCode está
  bloqueado nesta máquina por EPERM ao spawnar processo externo e nada foi
  delegado):**
  - Lista nova `📆 Planejamento Semanal` = `list_4b98f475-71cf-4097-8fe4-8e466cc4ca8d`
    (título exato pedido; a `📆 Planejamento Semanal (AGENDAR)` continua intacta
    com 16 tarefas — divergência registrada como pergunta ao DEV).
  - 11 tarefas na `👨‍🏫 Distrito 48B POR6` (`list_3233e4c8-…`), 19 → 30.
  - Contagens: 492 → 504 tarefas; 492/492 preexistentes presentes; no CLI 0
    alteradas. O CLI regrava o documento inteiro e materializou `kind: "todo"`
    em 491 preexistentes (único campo que mudou).
  - `data.json` do HostGator: GET autenticado 200, 370.942 → 382.380 bytes,
    `deviceId` `dev_mxyr1bke-rdfv88vj` e `settings.webdavUrl` preservados, 504
    tarefas, 40 listas (39 vivas + 1 deletada).
- **WebDAV local NÃO está encerrado (pendência, não revertido):** `127.0.0.1:8789`
  escuta (PID 37336, `pythonw webdav_server.py --env ...\webdav.env`, criado
  02:16) e `tailscale serve` mantém `:8445 -> 127.0.0.1:8789`. O servidor volta
  no boot (atalho `MacroHard Todo - Sincronizacao.lnk` no Startup e entrada
  `MacroHard Todo` em `HKCU\...\Run`). O `sync-data` local só tem
  `mht\MacroHardTodo\attachments\` vazia, sem `data.json` (nada escrito
  localmente). Não desliguei o processo, o mapping nem o autostart sem ordem do
  DEV.
- **Risco:** o app deste PC não baixa do HostGator (`app.log` com
  `error sending request` para a URL configurada); enquanto houver dois
  servidores, o app pode escrever no local e o celular ler do local.

## Ordem IF-20261223-004 (pareamento Microsoft To Do -> MacroHard, 2026-12-23) — PARCIAL, corrigida pela IF-20261223-005

- **CORRECAO (IF-20261223-005):** esta ordem pareou a partir de leitura PARCIAL. O paragrafo abaixo
  afirmava pareamento completo com 38 listas; o endpoint simples `/me/todo/lists` devolve so 38 das
  65 listas. Pela leitura completa (`/me/todo/lists/delta`, 65 listas, 678 abertas, 319 concluidas)
  havia 28 listas sem par no MacroHard com 309 tarefas abertas fora do pareamento. Ver a secao
  "Ordem IF-20261223-005" abaixo. O aprendizado esta em 2-Gestor/DOCS/03-ERROS-E-APRENDIZADOS.md (E-072).
- **Fonte Microsoft:** conta `marlonrviana@gmail.com` (com "r"), token DPAPI do Agendador To Do
  (P-08). Inventario desta ordem: **38 listas, 369 abertas, 133 concluidas** (Graph `/me/todo/lists`
  paginado, `truncated=False`; `/me/outlook/taskFolders|taskGroups` = 400 nesta conta). Este numero
  NAO e a leitura completa: e o subconjunto do endpoint simples (ver correcao acima). O
  `todo-data.json` do app (40 listas) e 38 do Graph + `任务` + `📆 Planejamento Semanal`
  (criadas pelo CLI). `$select` e recusado pelo Graph nesta conta (400); paginou-se sem ele.
- **Fonte MacroHard:** WebDAV HostGator `https://techfinder.dev.br/macrohard-dav/mht`, CLI
  oficial `todo` 0.4.2. Antes: **39 listas, 376 tarefas**. Depois: **39 listas, 376 tarefas**.
- **Criterio de identidade:** lista por nome normalizado (NFC, casefold, espacos) + titulo
  normalizado, com fallback do titulo sem prefixo emoji; concluidas conferidas antes de criar.
- **Faltantes:** 0. O criterio estrito acusou 5 na `Distrito 48B POR6`, todas ja existentes no
  MacroHard com emoji a mais (criadas na IF-20261223-003). Retituladas 5 (CLI `todo update
  --title`, titulo original guardado em nota): `Defina comeco e fim da pratica`, `Corrija
  durante a pratica`, `Pratica SOMENTE do respectivo necessario na hora`, `em nome de Jesus
  Crsito...`, `INFORMAR:`. Releitura: 369/369 abertas do Microsoft presentes, 0 duplicadas.
- **Divergencias (nao resolvidas):** 6 tarefas abertas no MacroHard que estao concluidas no
  Microsoft (`Nao mais que um brinco`, `Oracao e nos em grupo`, `Oracao com tu, teu tua!!`,
  `Facebook esta proibido...`, `Tempo de companheiro...`, `Avisar sobre o P-Day...`); 1 titulo
  aberto E concluido na mesma lista do Microsoft (`Tentar arranjar espaco pra Templo`); listas
  sem correspondente: Microsoft `Tarefas` (0 tarefas) / MacroHard `任务` e `📆 Planejamento
  Semanal` (sem equivalente no Microsoft; `(AGENDAR)` mantida separada).
- **Campos:** vencimento, importancia, notas e recorrencia existem no MacroHard (dueDate 4,
  reminderAt 7, recurrence 2, notes 58 medidos). Nao pareado por falta de fonte: 133 tarefas do
  Microsoft com notas e sem a mesma nota no MacroHard (186 com notas no total). Nada foi
  criado, entao nao houve perda por criacao.
- **Delegacao:** nenhuma nesta ordem. O unico trabalho delegavel (scripts de inventario e
  reconciliacao) foi escrito e rodado pelo Gestor por duas causas medidas: `execute_code`
  bloqueado nesta sessao (plataforma api_server sem aprovacao) e o OpenCode bloqueado nesta
  maquina por EPERM ao spawnar processo externo (mesma causa da IF-20261223-003).

## Ordem IF-20261223-005 (correcao do pareamento parcial, 2026-12-23)

- **Motivo:** a IF-20261223-004 pareou a partir de 38 listas (leitura parcial do endpoint simples).
- **Leitura completa:** `/me/todo/lists/delta` paginado = **65 listas** (2 paginas, `truncated=False`);
  simples = 38. Conta `marlonrviana@gmail.com`. **678 abertas, 319 concluidas.**
- **MacroHard antes:** 39 listas, 376 abertas, 128 concluidas.
- **Faltantes reais:** 28 listas do Microsoft sem par no MacroHard, com **309 tarefas abertas**
  (159 com nota, 1 vencimento, 1 recorrencia, 84 steps em 17 tarefas, 0 importancia alta, 0 lembrete).
- **Aplicado (CLI oficial `todo`, agente `agent:hermes-p16`):** 28 listas criadas e **309 tarefas**
  (307 no apply + 2 no retry porque a nota comeca com '-' e o CLI exige `--notes=<valor>`).
  Titulos literais do Microsoft, sem emoji novo.
- **MacroHard depois:** **67 listas, 685 abertas, 128 concluidas** (813 tarefas no total).
- **Prova:** reconciliacao completa = **678/678 abertas do Microsoft presentes, faltantes = 0,
  listas sem par = 0**; segunda rodada de dry-run = **0 a criar, 309 ja presentes** (idempotente);
  **duplicadas: 38 tarefas em 8 grupos, todas pre-existentes** (nenhum grupo novo).
- **Divergencias para o DEV (nao resolvidas):** 4 tarefas abertas no MacroHard e concluidas no
  Microsoft (`Carne` e `Não Prioridade:` em Compras da Família, `Avisar sobre o P-Day...`,
  `Tentar arranjar espaco pra Templo`); 186 concluidas do Microsoft nao migradas (a ordem so pediu
  as abertas); 7 tarefas so no MacroHard (1 em `📆 Planejamento Semanal`, 6 no Distrito 48B);
  8 grupos de duplicadas pre-existentes.
- **Campos nao preservados:** 2 recorrencias (`monthly` com dia do mes absoluto e fuso UTC) e 4
  steps em tarefas com titulo de step ambiguo; o resto foi preservado (notas, vencimento convertido
  UTC -> America/Sao_Paulo, steps).
- **Delegacao:** OpenCode executou o script de pareamento (`apply_pairing_full.py`, brief
  `briefs/2026-12-23-p16-pareamento-completo-fantasmas.md`, `oc-brief.ps1` exit 0, modelo
  `opencode-go/subq-savant-1.4-free`); o Gestor mediu os dois lados, conferiu o dry-run, aplicou,
  corrigiu as 2 falhas e releu. `execute_code` segue bloqueado nesta sessao api_server.

## Ordem IF-20261223-006 (agrupamentos das listas + explicacao 696 x 376, 2026-12-23)

- **Contexto medido antes:** Microsoft (`/me/todo/lists/delta`, completo) 65 listas, **696 abertas**, 301 concluidas; MacroHard HostGator 67 listas, **685 abertas**, 128 concluidas, **0 grupos**; app deste PC (`todo-data.json`) 40 listas, **376 abertas**, 128 concluidas, apontando para o WebDAV local (Tailscale `:8445`).
- **Grupos no Microsoft: nao existem na API.** O delta so devolve `@odata.etag, displayName, id, isOwner, isShared, wellknownListName`; `/me/outlook/taskGroups` e `/me/outlook/taskFolders` dao 400. A estrutura de grupos veio das capturas de 2026-12-23 + nomes completos das listas.
- **O MacroHard suporta grupos** (`TaskGroup` + `TaskList.groupId`); o CLI oficial tem `todo groups`, `todo group add`, `todo list add --group`, mas **nao tem** comando para atribuir lista existente a grupo (lacuna medida; so o MCP `todo_create_group`/`todo_list_groups`).
- **Grupos criados pelo CLI oficial no HostGator (`agent:hermes-p16`):** `Idas e voltas` (`group_16498964-...`), `Tarefas Horários determinados` (`group_dec1904a-...`), `Projetos` (`group_dc194610-...`), `Informativos` (`group_1cf93578-...`).
- **Atribuicao das listas:** script `apply_groups.py` (delegado ao OpenCode) escreveu o `groupId` no `data.json` do HostGator com GET+ETag e PUT `If-Match`: **31 listas alteradas, 0 erros, 0 retry 412**. Releitura: 685 abertas e 128 concluidas iguais antes/depois (nenhuma tarefa tocada), segunda rodada mudaria 0. 36 listas ficaram sem grupo (as que as capturas nao mostram em grupo).
- **Numeros do 696 x 376:** `696 = 678 (abertas do MS presentes no MH) + 18 (abertas no MS e CONCLUIDAS no MH, todas na lista 🎒 Coisas pra o CTM) + 0 faltantes`; `685 = 678 + 7 (só no MH: 6 no Distrito 48B criadas pela IF-003 + 👞 Engraxar o sapato)`; `376 + 309 (criadas pela IF-20261223-005) = 685`. Os 376 que o DEV viu sao a foto do app local ANTES da IF-005.
- **Divergencias para o DEV decidir (nao resolvidas):** 18 abertas no Microsoft e concluidas no MacroHard; 192 concluidas do Microsoft sem par no MacroHard (109 pareadas exatas; as 186 da decisao anterior continuam fora); 7 só no MacroHard; 8 grupos de duplicadas pre-existentes (38 tarefas).

## Ordem IF-20261223-012 (lista "⏳ Tempo livre do CTM" + 2 tarefas no HostGator, 2026-12-23)

- **Pedido (NMarlon via MegaMan, 18:15):** criar a lista `⏳ Tempo livre do CTM` e nela 2 tarefas literais: `🎁 Fazer presentinho para a supervisora (juntar: José R. Oliveira, ... Yasmin Messias)` e `📧 Mandar e-mail para os missionários do Distrito 44A POR3 (agendado p/ segunda 28/12 às 8h)`. Só no HostGator oficial; nada de WebDAV local.
- **Credencial:** o `p16-hostgator-secrets.txt` do scratch tinha sido apagado pela limpeza automática; foi restaurado no caminho documentado a partir do histórico local do Hermes (senha validada com HTTP 200 no HostGator, nunca impressa).
- **Executor:** OpenCode (`opencode-go/subq-savant-1.4-free`, `oc-brief.ps1` exit 0, log `2-Gestor\logs\oc-20261223-p16-tempo-livre-ctm.log`), brief `briefs/2026-12-23-p16-tempo-livre-ctm.md`.
- **Criado:** lista `list_6926092f-32fc-42eb-bbbb-1b79b0072e7a` (22 bytes, sha256 `aeef071b...`); `task_3c0c1fbe-287f-4b75-8598-0ccdf07d7205` (🎁 presentinho, 235 bytes) e `task_337cb590-a6e6-4a69-a55c-bd8ad723b251` (📧 e-mail, 96 bytes).
- **Releitura independente do gestor:** nome e títulos batem byte a byte com a ordem; listas 67 -> 68 no CLI (69 no `data.json`: a lista `Tarefas` é ocultada pelo CLI), tarefas 813 -> 815 (685 -> 687 abertas, 128 concluídas); 0 removidas, 0 campos de conteúdo alterados em preexistentes; nada tocado fora da lista nova.
- **Idempotência:** antes 0 lista/tarefa com nome exato; rodar de novo não criaria nada.
- **Divergência de contagem (não resolvida):** o app deste PC continua apontando para o WebDAV local (pendência 5 abaixo).

## Ordem IF-20261223-018 (1 tarefa nova na lista "💹 🧑🏻‍💻 Tech Finder" no HostGator, 2026-12-23)

- **Pedido (NMarlon via MegaMan, 21:59):** adicionar 1 tarefa na lista existente de nome exato `💹 🧑🏻‍💻 Tech Finder` com o titulo exato `🎬 Vídeo de plano de fundo para o site Tech Finder: transições mostrando a IA trabalhando, meu trabalho e os projetos; saturação baixa, algumas cores, efeitos interessantes, transição suave; clipes de 5s, transição a cada 3s`. So no HostGator oficial; nada de WebDAV local. Sem tocar em outra lista/tarefa.
- **Lista (existente, nao tocada):** `list_10223478-4cda-4383-8447-9fc7d68c5700` — nome byte a byte igual ao pedido (18 caracteres, 32 bytes UTF-8, NFC; sha256 do nome `5ae7f75bdc3823e06161357b1e18837fba5a4d11f152cf86ed82e1bf85ea1d11`). Listas parecidas fora do alvo: `🌱🎨 💹 Hobbies` (`list_321ca2e8-…`) e `💹Ideias para Ganhar Pão` (`list_76962238-…`).
- **Executor:** OpenCode (`oc-brief.ps1` exit 0; tentativa 1 `opencode-go/subq-savant-1.4-free` indisponivel exit 1; tentativa 2 `opencode/deepseek-v4.1-flash-free` exit 0; log `2-Gestor\logs\oc-20261223-p16-techfinder-video-fundo.log`), brief `briefs/2026-12-23-p16-techfinder-video-fundo.md`.
- **Criado:** `task_c8076bcf-1ff9-4580-bc15-9813d63953b4` na `list_10223478-…`, aberta (`completed=false`), `updatedBy=hermes-gestor-p16`, titulo identico ao alvo (235 bytes, sha256 `a0f55c4a9790e9560ff16ee2a55585be7ba43eb3f3d3431cad5296e919ec8f54`); 0 duplicadas (1 ocorrencia do titulo na lista e no arquivo).
- **Releitura independente do gestor:** CLI `todo` 0.4.2 → listas 68 -> 68 (identicas), tarefas da lista 44 -> 45 (abertas 44 -> 45, concluidas 0), globais abertas 687 -> 688, concluidas 128 -> 128, total 815 -> 816; 0 preexistentes removidas/alteradas; GET HTTPS autenticado no `data.json` do HostGator (HTTP 200, 530.576 bytes, `deviceId` `dev_mxyr1bke-rdfv88vj`, schema 1, 69 listas no arquivo = 68 vivas + 1 deletada, 816 tarefas) confirma a lista e a tarefa aberta com o titulo exato.
- **Credencial:** lida em runtime do `p16-hostgator-secrets.txt` (arquivo em CRLF; sem remover o `\r` o login da `AUTH_FAILED`); senha nunca impressa (0 ocorrencias no log do OpenCode).
- **Idempotencia:** antes da criacao nao havia tarefa com o titulo exato na lista; rodar de novo nao criaria nada.

## Ordem IF-20261224-005 (app do PC no WebDAV oficial HostGator + sync + remover autostart local, 2026-12-24)

- **Pedido (DEV via MegaMan, decisão 2026-12-23 11:53; fila aprovada pos. 24.5):** "App MacroHard do PC apontar para o WebDAV oficial HostGator e resolver sync; remover autostart local". Brief `briefs/2026-12-24-p16-hostgator-app-sync-autostart.md` (sha256 `6889153901f2…`), registrado no despachante antes de qualquer commit.
- **Contexto medido antes (GESTOR-P16, 03:00–03:35 BRT):** app em `https://marlon-dell-pc.tail6ded59.ts.net:8445/mht` (servidor local morto; `app.log` com 1068+ falhas `error sending request` a cada 60 s desde 21:31 de 23/12), `lastSyncAt` 1798003343116, 40 listas/504 tarefas; HostGator com 69 listas/816 tarefas/4 grupos (sha256/ETag `ef4a0d42…`), `deviceId` `dev_mxyr1bke-rdfv88vj`; 12 tarefas + 1 lista só no local (cópia duplicada da IF-20261223-003) e 18 tarefas da lista `🎒 Coisas pra o CTM` desmarcadas no PC (23:20 local 23/12) que no HostGator estavam concluídas; Startup `MacroHard Todo - Sincronizacao.lnk` (sha256 `13070cc2…`) e `HKCU\Run\MacroHard Todo`.
- **Executor:** OpenCode (`opencode/deepseek-v4.1-flash-free`, `oc-brief.ps1` exit 0; tentativa 1 `subq-savant-1.4-free` indisponível; log `2-Gestor\logs\oc-20261224-p16-hostgator-app-sync-autostart.log`). Fechou o app (PID 20268; `/F` após ~11 s), backup `todo-data-antes.json` (383.017 B, sha256 `41157750…`), trocou só `settings.webdavUrl` para `https://techfinder.dev.br/macrohard-dav/mht`, retirou do DB local (guardadas em `removidos-duplicados-locais.json`, 6.128 B) as 11 tarefas duplicadas de `👨‍🏫 Distrito 48B POR6`, a `task_32a254a3…` (`👞`) e a lista `list_c5c20e0e…`, regravou a credencial do Windows Credential Manager (target `webdav-password.MacroHardTodo`, user `webdav-password`, blob UTF-16LE 56 B, tipo 1, persist 3; senha do HostGator lida do `p16-hostgator-secrets.txt`, nunca impressa) e reabriu o app (PID 37292, 03:29:18).
- **Sync (03:30:23 local = 06:30:23Z):** `settings.lastSyncAt` 1798093823408; local 69 listas/816 tarefas/4 grupos; `app.log` sem nenhuma linha nova de falha depois do restart (742 linhas). O PUT do documento inteiro subiu ao HostGator as 18 tarefas desmarcadas de `🎒 Coisas pra o CTM` (completed true→false) e 4 listas com `updatedAt`/`updatedBy` mais novos — mesmos 816 IDs (0 criadas, 0 removidas), sem título duplicado novo, 4 grupos, `deviceId` do documento passou a `dev_846662bc-e625-4206-acee-49e6f50a2db0`; ETag/sha256 `9ce3f78d…` (530.812 B). A falha histórica `error sending request` (23/12 01:52–01:54) **não se reproduziu** no primeiro ciclo com a URL HostGator; causa raiz segue não identificada.
- **Autostart local removido:** `MacroHard Todo - Sincronizacao.lnk` saiu da pasta Startup (copiado para a evidência; sha256 `13070cc2…`); `HKCU\Run\MacroHard Todo` (app) preservado; sem tarefa agendada; 0 processos `webdav_server.py`; portas 8789/8445 sem LISTEN; `tailscale serve status` sem `:8445`. Arquivos do servidor local (`webdav_server.py`, `webdav.env`, `sync-data\`, `.cmd`) ficaram onde estavam.
- **Medição independente do gestor (03:42):** GET HTTPS autenticado próprio → HTTP 200, 530.812 B, sha256 = ETag `9ce3f78d631e1529ed720b1d207dead727739e6fa6024cc6a7d5518cad80a9a7`, 69 listas/816 tarefas/4 grupos, 816 IDs idênticos ao snapshot `ef4a0d42…`, 18 flips `true→false` só em `🎒 Coisas pra o CTM`, 0 listas criadas/removidas, 4 listas só com `updatedAt`; `todo-data.json` local difere do documento remoto apenas em `settings.lastSyncAt`; `app.log` termina em 03:27:12 (pré-restart); Startup sem o `.lnk`; `Run\MacroHard Todo` intacto; `cmdkey` com o target `webdav-password.MacroHardTodo`; 0 ocorrências da senha na evidência, no log do OpenCode e no brief.
- **Evidência (fora de repo):** `C:\Users\Marlon\AppData\Local\hermes\profiles\macrohard-p16\cache\scratch\p16-ev-hostgator-sync-20261224\` (`todo-data-antes.json`, `removidos-duplicados-locais.json`, `hostgator-antes.json`, `hostgator-depois.json`, `check-de-aceite.json`, `app.log-antes/depois.txt`, `startup-lnk.sha256.txt`, `.lnk`); cópias do gestor `...\scratch\p16-hostgator-data-20261224-antes.json` e `...-depois-gestor.json`.
- **Relato:** `2-Gestor\briefs\2026-12-24-p16-hostgator-app-sync-autostart-relatorio.md`. **Não tocado:** HostGator não recebeu nenhuma escrita fora do PUT do sync do app; as 12 cópias oficiais duplicadas continuam lá (decisão do DEV); `sync-data`/`webdav.env`/`.cmd` locais intactos; sem código alterado.

## Ordem IF-20261224-006 (trazer a correção AltGr+W — issue #37, v0.4.3-beta.2 — para o fork e testar, 2026-12-24)

- **Pedido (DEV via MegaMan, decisão NMarlon 2026-12-23 11:58; fila aprovada pos. 28):** trazer a correção do issue #37 (v0.4.3-beta.2: atalhos globais opt-in, sem `Ctrl+Alt+W` fixo no startup) para o `master` do repo de trabalho por merge do upstream e testar de verdade. Brief `briefs/2026-12-24-p16-altgr-w-shortcuts-fix.md` (sha256 `9ad82d04…`), registrado no despachante às 07:13:46Z (seq 328) antes de qualquer commit da ordem.
- **Executor:** OpenCode (`opencode/deepseek-v4.1-flash-free`; tentativa 1 `opencode-go/subq-savant-1.4-free` indisponível exit 1; `oc-brief.ps1` exit 124 — timeout de 2397 s encerrou a árvore do `opencode-cli` às 07:54Z enquanto o `cargo test --lib shortcuts` compilava em background; o teste terminou depois e o resultado foi lido pelo gestor; log `2-Gestor\logs\oc-20261224-p16-altgr-w-shortcuts-fix.log`).
- **Merge (07:14:39Z):** `git fetch upstream --tags` (upstream/master = `v0.4.3-beta.2` = `3a90cc98a21e0190bc737c931878bbca5aa20fdd`); `git merge --no-ff upstream/master` limpo (estratégia ort), commit `7d25f1f1bca003e26dbbce967ebe62ac25fd5842` de `OPENCODE-WORKSPACE <opencode-workspace@2gestor.local>` com trailer `Ordem: IF-20261224-006`, pais `05eb650` e `3a90cc98`; 26 arquivos do upstream (553 inserções, 55 remoções; novos `apps/desktop/src-tauri/src/shortcuts.rs` 216 linhas, `taskEmptyState.ts`, `shortcutRecording.ts`, `shortcut-recording.test.ts` 3 it, `task-empty-state.test.ts` 2 it); versões `0.4.3-beta.2` nos 7 manifests (`package.json` root/desktop/agent-bridge/core/mobile, `Cargo.toml`, `tauri.conf.json`) + `Cargo.lock`; `package-lock.json` segue `0.4.2` (não editado, como o upstream lançou). Push `origin master` `05eb650..7d25f1f` exit 0; `origin/master` = `HEAD` = `7d25f1f`; `git status --short` vazio.
- **Preservação:** `git diff 05eb650..HEAD -- local/ docs/GESTOR.md` = vazio (0 linhas); `git diff 3a90cc98..HEAD --stat` = só `docs/GESTOR.md` + `local/**` (22 arquivos, 5361 inserções); os 12 commits locais antigos intactos (`git log --oneline 3a90cc98..HEAD`).
- **Testes (evidência em `C:\Users\Marlon\AppData\Local\hermes\profiles\macrohard-p16\cache\scratch\p16-ev-altgr-20261224\`):** `npm ci` exit 0 (lock `0.4.2`; 8 vulnerabilidades no audit e 1 postinstall `esbuild` bloqueado pelo npm — avisos, não erro); `npm test` tentativa 1 exit 1 (1 falha por timeout de 5000 ms no teste pré-existente `tests/mobile-text-input.test.ts`, flake), tentativa 2 **67 arquivos / 591 testes passed, exit 0** (inclui `apps/desktop/tests/shortcut-recording.test.ts` 3 testes e `task-empty-state.test.ts` 2); isolado `npx vitest run apps/desktop/tests/shortcut-recording.test.ts` = 3/3 PASS exit 0; `node scripts/verify.mjs --skip-mobile` passou release consistency (`v0.4.3-beta.2`, 9 manifests + Cargo.lock + CHANGELOG), tsc core/desktop/agent-bridge, vitest 591/591, build do frontend e build do agent-bridge, e **parou no `cargo fmt --check` (exit 1): 77 diffs de formatação em 10 arquivos Rust — 7 que o merge nem tocou (`crypto.rs` 2, `graph.rs` 7, `logging.rs` 5, `secret.rs` 5, `sync.rs` 8, `updater.rs` 16, `widget_frame.rs` 4) e 3 que o merge tocou (`lib.rs` 12, `shortcuts.rs` 3, `storage.rs` 15) — diferença da versão do rustfmt instalado (1.11.0-stable) contra o código do upstream; nada foi reformatado (o diff segue exatamente o do upstream)**. Contagem conferida pelo gestor em `gestor-cargo-fmt-check.txt` (10 arquivos; o brief/relato citaram 9 por engano). Depois: `cargo check` exit 0 (13m10s, crates baixados); `cargo test --lib shortcuts` exit 0 — 3 `shortcuts::tests::*` PASS (0 failed, 27 filtrados); medição do gestor: `cargo test --lib` exit 0, 30 passed / 0 failed.
- **Prova do fix (gestor):** `git grep -n "KeyW" -- apps/desktop/src-tauri/src/` = 0; `lib.rs:1302` `shortcuts::init(app.handle())`; `shortcuts.rs` `Bindings` (`#[derive(Clone, Default, …)]`, `quick`/`widget` vazios por padrão, `register()` retorna `Ok(())` com `key` vazia); `docs/shortcuts.md:7` "Global shortcuts are off by default".
- **Não tocado:** `upstream`/`fork` só leitura (pushurl `no_push`); `package-lock.json` não editado; app instalado no PC (0.4.2), `todo-data.json`, HostGator, credenciais, autostart e gerar instalador/portátil fora do escopo; `local/**` e `docs/GESTOR.md` intocados pelo executor.
- **Relato:** `2-Gestor\briefs\2026-12-24-p16-altgr-w-shortcuts-fix-relatorio.md`.

## Ordem IF-20261224-008 (lista `🎒 Coisas pra o CTM` com as 18 tarefas abertas no HostGator oficial, 2026-12-24)

- **Pedido (DEV via MegaMan, decisão NMarlon 2026-12-23; fila aprovada pos. 33; prazo sábado 2026-12-26 de manhã):** "Atualizar lista Coisas pra o CTM (18 tarefas)" — a lista oficial `🎒 Coisas pra o CTM` precisa ficar com as 18 tarefas abertas para o CTM de sábado. Brief `briefs/2026-12-24-p16-coisas-ctm.md` (sha256 `0e321569…`), registrado no despachante antes de qualquer commit (seq 353, 10:41:57Z).
- **Contexto medido antes:** edição do NMarlon no app do PC em 23/12 23:20 BRT (18 tarefas `completed` true→false, `updatedAt` 02:20:40–54Z, `updatedBy` `dev_846662bc…`) subiu ao HostGator no sync da IF-20261224-005 (06:30Z). Lista `list_56c3f2b3-7316-47fe-809a-0bbc6c396c9e`, grupo `Idas e voltas` (`group_16498964-…`), 18 tarefas, 18 abertas; espelho Microsoft To Do com 18 abertas (mesmos títulos e `sourceId`); app PC 69 listas/816 tarefas/4 grupos, `lastSyncAt` 10:18:27Z.
- **Executor:** OpenCode (`opencode/deepseek-v4.1-flash-free`, `oc-brief.ps1 -Detach`, exit 0, log `2-Gestor\logs\oc-20261224-p16-coisas-ctm.log`): script `verificar_coisas_ctm.py` em `...\profiles\macrohard-p16\cache\scratch\p16-ev-coisas-ctm-20261224\` (29.409 B) via CLI oficial `todo` 0.4.2; `--dry-run` e normal exit 0 com **0 ações** (18/18 abertas, 0 divergências; idempotente na 2ª execução); `check.json` (25.619 B) com antes/depois.
- **Medição independente do gestor (10:52Z):** GET HTTPS autenticado → HTTP 200, 530.829 B, sha256 = ETag `e309005284c414254bf2e24e512af6e1a03232f99589799b70613539b8e03c51`; 69/816/4; lista com **18 tarefas, 18 abertas, 0 concluídas**, `updatedAt` 1798078840164–1798078854292 inalterados, `updatedBy` `dev_846662bc…`; `todo tasks --list ... --json` = 18/18 abertas; diff com o snapshot de 10:30Z = 0 tarefas. Nada escrito: sha256 do documento idêntico antes e depois.
- **Não tocado:** outras listas/tarefas, Microsoft To Do (só leitura), `data.json`/`todo-data.json` editados à mão, WebDAV local, app instalado, autostart, código; nenhum segredo impresso. **Relato:** `2-Gestor\briefs\2026-12-24-p16-coisas-ctm-relatorio.md`.

## Decisoes

- Servidor em Python stdlib, loopback only, ETag SHA-256 forte e senha apenas
  em `webdav.env`; log sem credenciais e compatível com `pythonw`.
- Instalador por usuário em `%LOCALAPPDATA%`, sem admin, usando `csc.exe` do
  .NET Framework 4.x e recursos embutidos; modo silencioso com as mesmas ações.
- Portátil preserva o `macrohard-todo.exe` oficial byte a byte e reutiliza o
  cache `%TEMP%\macrohard-todo\` com verificação de hash dupla.
- Documentos para upstream em inglês, sem dados reais da máquina; guias
  operacionais do DEV em PT-BR.
- Não interromper nem alterar o processo de outro projeto que ocupa a porta
  antiga; a porta padrão do P-16 passou a ser 8789, com saída 3 em bind
  ocupado e sonda pós-start no instalador para detectar conflito.

## Pendências

1. **HostGator:** o endpoint WebDAV foi implantado e testado
   (IF-20261222-008). Migrar os dados reais para ele, testar backup/rollback e
   qualquer mudança de plano continuam exigindo aprovação nova do Marlon.
2. **Migração das tarefas reais do Microsoft To Do:** exige aprovação própria;
   nesta ordem só foram usados dados de exemplo.
3. **Release no GitHub:** não publicado nesta ordem; envio ao upstream é
   sugestão pendente de decisão do Marlon.
4. **Teste físico no Android:** instalar o APK e clicar Test connection/Save &
   Sync na UI do celular (URL local ou HostGator). No desktop o sync foi
   exercitado pelo próprio app na IF-20261223-003 (configuração de
   `settings.webdavUrl`/`webdavUser` + credencial no Windows Credential Manager;
   sync automático criou o `data.json` local), **sem** clique na UI de Sync.
5. **HostGator × WebDAV local (2026-12-24):** resolvida na IF-20261224-005 — o app
   deste PC aponta para `https://techfinder.dev.br/macrohard-dav/mht` e sincroniza
   (69 listas/816 tarefas/4 grupos; `lastSyncAt` 06:30:23Z de 24/12); o autostart
   local (`MacroHard Todo - Sincronizacao.lnk`) foi removido; `Run\MacroHard Todo`
   (app) permanece. A cópia duplicada local (12 tarefas + 1 lista) foi retirada do
   DB do app com backup e NÃO foi enviada ao HostGator; as 12 cópias oficiais
   duplicadas seguem no HostGator aguardando decisão do DEV (lista `list_4b98f475…`
   + 11 tarefas no Distrito 48B). A causa raiz da falha histórica `error sending
   request` (23/12 01:52–01:54) não se reproduziu no primeiro sync de 24/12 e segue
   não identificada.
