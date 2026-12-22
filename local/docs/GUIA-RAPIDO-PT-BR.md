# MacroHard Todo — Guia rápido (PT-BR)

## Abrir o app

- **Instalado:** atalho **MacroHard Todo** na Área de Trabalho ou no Menu
  Iniciar (`Programas\MacroHard Todo`). O app fica em
  `%LOCALAPPDATA%\Programs\MacroHard-Todo-Local\macrohard-todo.exe`.
- **Portátil:** descompacte `MacroHard-Todo-Portable-0.4.2.zip` e dê dois
  cliques em `Iniciar MacroHard Todo.cmd` (sobe o servidor local se houver
  `pythonw` no PATH e abre o app).
- Seus dados do app ficam em `%APPDATA%\com.macrohardtodo.app\todo-data.json`.

## Onde ficam o servidor e a senha

- Pasta instalada: `%LOCALAPPDATA%\Programs\MacroHard-Todo-Local\`.
- Configuração do servidor: `webdav.env` (usuário padrão `marlon`, porta
  `8789`, raiz `sync-data`).
- **Senha:** linha `MHT_WEBDAV_PASS` dentro de `webdav.env`. Não imprima,
  copie para chats ou compartilhe esse arquivo.
- Dados sincronizados ficam em `sync-data\mht\MacroHardTodo\` (o arquivo
  principal é `data.json` e os anexos em `attachments\`).
- Log do instalador: `install.log`. Scripts úteis: `Iniciar MacroHard Todo.cmd`
  e `Iniciar sincronizacao.cmd`.

## Usar no celular

1. Instale o Tailscale no PC e no celular e entre na mesma tailnet.
2. No PC, publique o servidor local com:
   `tailscale serve --bg --https=8445 http://127.0.0.1:8789`
   (o script `local\windows\configurar-celular.ps1` faz isso e mostra os
   dados abaixo).
3. No celular, instale o APK oficial do MacroHard Todo (release v0.4.2,
   `MacroHard-Todo_0.4.2_android-arm64-v8a.apk`) e ative o Tailscale.
4. Abra **Configurações → WebDAV Sync** no celular e no PC com a mesma URL,
   usuário e senha:
   - URL: `https://SEU-PC.SEUTAILNET.ts.net:8445/mht`
   - Usuário: `marlon` (ou `MHT_WEBDAV_USER` do `webdav.env`)
   - Senha: veja `MHT_WEBDAV_PASS` no `webdav.env` do PC.
5. Toque em **Test connection** e depois em **Save & Sync** nas duas pontas.
6. No PC, o app também precisa dessa configuração para sincronizar com o
   servidor local.

Passo a passo completo e limitações: `local/docs/FEATURE-2-CELULAR.md`
(em inglês).

## Se algo não funcionar

- **Porta 8789 ocupada:** o servidor local registra uma linha legível
  (`bind failed: 127.0.0.1:8789 already in use (EADDRINUSE)`) em
  `MHT_WEBDAV_LOG` ou no `stderr` e sai com código 3. O instalador sonda
  `http://127.0.0.1:<porta>/mht/` por até ~5 s esperando 401 e grava
  `server probe: 401` ou `AVISO: servidor nao respondeu 401 (porta ocupada?)`
  no `install.log`. Confira com `netstat -ano | findstr :8789`. Se outro
  programa estiver na 8789, feche-o ou troque `MHT_WEBDAV_PORT` no
  `webdav.env` e o `tailscale serve` para a nova porta.
- **Python ausente:** o instalador procura `pythonw` no PATH ou em
  `%LOCALAPPDATA%\Programs\Python\Python311\pythonw.exe`; sem ele o app abre,
  mas o servidor não inicia sozinho.
- **Celular não conecta:** confirme Tailscale ativo no celular, o mesmo
  tailnet e `tailscale serve status` no PC mostrando 8445 → 127.0.0.1:8789.
- **Senha errada:** copie exatamente o valor de `MHT_WEBDAV_PASS` do
  `webdav.env` no PC para o campo Senha (não use a senha do Tailscale).

## Para reproduzir os testes

```powershell
python local\tests\test_webdav_server.py -v
python local\tests\e2e_installed_service.py --env "$env:LOCALAPPDATA\Programs\MacroHard-Todo-Local\webdav.env" --url http://127.0.0.1:8789/mht-teste
```

O e2e recusa rodar no caminho de produção `/mht` e apaga tudo o que cria em
`/mht-teste`. O plano do servidor pago (HostGator) está em
`local/docs/FEATURE-3-SERVIDOR-PAGO.md` e **não** foi executado.
