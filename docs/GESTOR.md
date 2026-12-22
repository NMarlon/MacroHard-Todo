# GESTOR — P-16 MacroHard Todo

**Estado:** 2026-12-22 · ordens IF-20261222-004 e IF-20261222-008 executadas; WebDAV local em 8789 e endpoint WebDAV público na HostGator (`https://techfinder.dev.br/macrohard-dav/mht`) testado de ponta a ponta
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

## Decisões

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
   Sync na UI do celular (URL local ou HostGator); também não foi clicada a
   sincronização na UI do app desktop.
