# GESTOR — P-16 MacroHard Todo

**Estado:** 2026-12-22 · ordem IF-20261222-003 executada; instalação e testes entregues, com bloqueio externo da porta 8787 na máquina
**Perfil:** `macrohard-p16`

## Projeto

MacroHard Todo é a alternativa open-source (MIT) e local-first ao Microsoft To
Do, baseada no fork oficial `lei-ctyh/MacroHardTodo` (Tauri v2/React no
desktop, Expo/React Native no celular, CLI/MCP, sincronização WebDAV em
`MacroHardTodo/data.json` e anexos em `attachments/`). O objetivo do P-16 é a
instalação na máquina do Marlon (ligada 24 h como servidor local), o acesso
pelo celular via Tailscale e a documentação das features para enviar aos
autores oficiais. O repositório de trabalho é o `NMarlon/MacroHard-Todo`
(`origin`, branch `master`); `upstream` e `fork` não recebem push. O plano da
HostGator é registro/plano e nada migra para lá sem aprovação nova do Marlon.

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
  [--auto-init]`. Bind padrão `127.0.0.1:8787` (nunca `0.0.0.0`).
- **Testes:** `python local\tests\test_webdav_server.py -v` e
  `python local\tests\e2e_installed_service.py --env <webdav.env> --url http://127.0.0.1:8787/mht-teste`
  (o e2e recusa o caminho de produção `/mht` e limpa o que cria).

## Servidor e sincronização

`local/webdav_server.py` usa apenas a biblioteca padrão do Python 3.11. Lê
`MHT_WEBDAV_USER`, `MHT_WEBDAV_PASS`, `MHT_WEBDAV_PORT` (padrão 8787) e
`MHT_WEBDAV_ROOT` (padrão `<pasta do env>\sync-data`) de um arquivo `KEY=VALUE`,
com overrides `--root --port --user --pass --host`. Exige HTTP Basic em todas
as requisições (`hmac.compare_digest`), nunca registra senha nem
`Authorization`, responde `Server: MacroHardTodoLocalWebDAV/1.0`, implementa
`OPTIONS`, `PROPFIND` (`207`, `Depth` 0/1), `MKCOL` (`201/405/409`),
`GET/HEAD` (`200/404`, `If-None-Match` → `304`), `PUT` (`201/204`, `If-Match`
forte → `412`, limite 64 MB → `413`), `DELETE` (`204/404/409`) e ETag forte
`"<sha256 hex>"`. Rejeita traversal (`..`, `%2e%2e`, barra invertida, NUL) e
suporta UTF-8.

O servidor instalado usa a raiz
`%LOCALAPPDATA%\Programs\MacroHard-Todo-Local\sync-data`; a URL
`https://SEU-PC.SEUTAILNET.ts.net:8445/mht` grava em
`sync-data\mht\MacroHardTodo\data.json` e anexos. O usuário padrão é `marlon`;
a senha fica somente na linha `MHT_WEBDAV_PASS` do `webdav.env` da instalação
(nunca versionar, nunca imprimir).

**Bloqueio medido em 2026-12-22:** a porta `127.0.0.1:8787` já estava
escutando antes da instalação, ocupada por processo de outro projeto
(`PainelHermes`, PID 23088, `C:\MarlonScripts\5-Painel-Hermes\scripts\painel.py`),
que responde `HTTP/1.0 501` a `PROPFIND`. Esse processo não foi tocado. Nosso
servidor, ao encontrar a porta em uso, sai 0 em silêncio; portanto o serviço
instalado **não** ficou escutando em 8787 e o e2e não pôde ser validado nas
URLs obrigatórias `http://127.0.0.1:8787/mht-teste` e
`https://...:8445/mht-teste` nesta rodada. O mapeamento Tailscale Serve
`8445 -> 127.0.0.1:8787` existente foi preservado. Para medir o protocolo foram
feitos testes isolados: servidor temporário com o `webdav.env` instalado na
porta 8799 (28/28 PASS em `http://127.0.0.1:8799/mht-teste`) e um mapeamento
Tailscale HTTPS temporário em porta alternativa (28/28 PASS; removido ao
final, `tailscale serve status` voltou às 5 entradas originais).

## Celular

- APK oficial: asset `MacroHard-Todo_0.4.2_android-arm64-v8a.apk` da release
  `v0.4.2` do GitHub oficial (link e justificativa em
  `local/docs/FEATURE-2-CELULAR.md`).
- Tailscale no PC e no celular; publicar somente na tailnet com
  `tailscale serve --bg --https=8445 http://127.0.0.1:8787`.
- Script auxiliar: `local\windows\configurar-celular.ps1` garante o
  `tailscale serve`, descobre o DNS do tailnet por `tailscale status --json`
  (ou `-TailnetHost`) e imprime URL, usuário e caminho do `webdav.env` — sem
  imprimir a senha.
- Configuração no app (PC e celular): **Settings → WebDAV Sync** → URL
  `https://SEU-PC.SEUTAILNET.ts.net:8445/mht`, usuário `marlon` e senha do
  `webdav.env` → **Test connection** → **Save & Sync**.
- O celular precisa manter o Tailscale ativo; a porta 8787 fica só em
  loopback e não deve ser exposta publicamente.

## Estrutura de `local/`

- `local/README.md` — visão geral, mapa, quick start, proven × não testado,
  licença MIT e sugestão de envio ao upstream.
- `local/webdav_server.py` — servidor WebDAV stdlib.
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
  portas isoladas (ver bloqueio acima).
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

## Decisões

- Servidor em Python stdlib, loopback only, ETag SHA-256 forte e senha apenas
  em `webdav.env`; log sem credenciais e compatível com `pythonw`.
- Instalador por usuário em `%LOCALAPPDATA%`, sem admin, usando `csc.exe` do
  .NET Framework 4.x e recursos embutidos; modo silencioso com as mesmas ações.
- Portátil preserva o `macrohard-todo.exe` oficial byte a byte e reutiliza o
  cache `%TEMP%\macrohard-todo\` com verificação de hash dupla.
- Documentos para upstream em inglês, sem dados reais da máquina; guias
  operacionais do DEV em PT-BR.
- Não interromper nem alterar o processo de outro projeto que ocupa a 8787;
  registrar o bloqueio em vez de improvisar troca de porta/Tailscale.

## Pendências

1. **Porta 8787 na máquina do DEV:** decidir com o Marlon se o `PainelHermes`
   (ou outro processo) sai da 8787 ou se o P-16 passa a usar outra porta
   (`webdav.env`, `tailscale serve` e documentação precisam ser atualizados).
   Depois, revalidar o e2e real em `http://127.0.0.1:8787/mht-teste` e
   `https://...:8445/mht-teste`.
2. **HostGator:** qualquer criação, upload, deploy ou migração exige aprovação
   nova do Marlon; o documento é apenas plano.
3. **Migração das tarefas reais do Microsoft To Do:** exige aprovação própria;
   nesta ordem só foram usados dados de exemplo.
4. **Release no GitHub:** não publicado nesta ordem; envio ao upstream é
   sugestão pendente de decisão do Marlon.
5. **Teste físico no Android:** instalar o APK e clicar Test connection/Save &
   Sync na UI do celular; também não foi clicada a sincronização na UI do app
   desktop.
