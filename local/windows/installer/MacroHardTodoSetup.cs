using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Windows.Forms;

namespace MacroHardTodoSetup
{
    internal static class Program
    {
        [STAThread]
        private static int Main(string[] args)
        {
            bool silent = false;
            if (args != null)
            {
                foreach (string arg in args)
                {
                    if (string.Equals(arg, "/silent", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(arg, "--silent", StringComparison.OrdinalIgnoreCase))
                    {
                        silent = true;
                    }
                }
            }
            if (silent)
            {
                bool ok = Installer.Run(true, null);
                return ok ? 0 : 1;
            }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new SetupForm());
            return 0;
        }
    }

    internal sealed class SetupForm : Form
    {
        private CheckBox chkOpen;
        private CheckBox chkStartup;
        private Button btnInstall;
        private Label lblStatus;

        public SetupForm()
        {
            this.Text = "MacroHard Todo \u2014 Instalador local";
            this.StartPosition = FormStartPosition.CenterScreen;
            this.FormBorderStyle = FormBorderStyle.FixedDialog;
            this.MaximizeBox = false;
            this.MinimizeBox = false;
            this.ClientSize = new Size(540, 270);
            this.Font = new Font("Segoe UI", 9F);

            Label lblTitle = new Label();
            lblTitle.Text = "MacroHard Todo \u2014 Instalador local";
            lblTitle.Font = new Font("Segoe UI", 12F, FontStyle.Bold);
            lblTitle.AutoSize = true;
            lblTitle.Location = new Point(20, 18);
            this.Controls.Add(lblTitle);

            Label lblText = new Label();
            lblText.Text = "Instala o MacroHard Todo e o servidor de sincroniza\u00e7\u00e3o WebDAV local " +
                "para o seu usu\u00e1rio, sem pedir administrador.\r\n\r\n" +
                "Destino: " + Installer.InstallDir;
            lblText.AutoSize = false;
            lblText.Location = new Point(20, 54);
            lblText.Size = new Size(500, 70);
            this.Controls.Add(lblText);

            chkOpen = new CheckBox();
            chkOpen.Text = "Abrir o MacroHard Todo ao concluir";
            chkOpen.Checked = true;
            chkOpen.AutoSize = true;
            chkOpen.Location = new Point(20, 140);
            this.Controls.Add(chkOpen);

            chkStartup = new CheckBox();
            chkStartup.Text = "Iniciar a sincroniza\u00e7\u00e3o com o Windows";
            chkStartup.Checked = true;
            chkStartup.AutoSize = true;
            chkStartup.Location = new Point(20, 168);
            this.Controls.Add(chkStartup);

            btnInstall = new Button();
            btnInstall.Text = "Instalar";
            btnInstall.Location = new Point(20, 212);
            btnInstall.Size = new Size(120, 34);
            btnInstall.Click += new EventHandler(btnInstall_Click);
            this.Controls.Add(btnInstall);

            lblStatus = new Label();
            lblStatus.Text = "Pronto para instalar.";
            lblStatus.AutoSize = false;
            lblStatus.Location = new Point(156, 220);
            lblStatus.Size = new Size(364, 22);
            lblStatus.ForeColor = Color.DimGray;
            this.Controls.Add(lblStatus);
        }

        private void btnInstall_Click(object sender, EventArgs e)
        {
            btnInstall.Enabled = false;
            chkOpen.Enabled = false;
            chkStartup.Enabled = false;
            lblStatus.Text = "Instalando...";
            lblStatus.Refresh();
            Application.DoEvents();
            bool openAfter = chkOpen.Checked;
            bool createStartup = chkStartup.Checked;
            bool ok = Installer.Run(createStartup, delegate(string message)
            {
                lblStatus.Text = message;
                lblStatus.Refresh();
                Application.DoEvents();
            });
            if (!ok)
            {
                btnInstall.Enabled = true;
                chkOpen.Enabled = true;
                chkStartup.Enabled = true;
                lblStatus.Text = "Falha na instala\u00e7\u00e3o.";
                MessageBox.Show(
                    "Falha na instala\u00e7\u00e3o. Veja o log em:\r\n" + Installer.LogPath,
                    "MacroHard Todo",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                return;
            }
            if (!String.IsNullOrEmpty(Installer.LastWarning))
            {
                lblStatus.Text = Installer.LastWarning;
            }
            else
            {
                lblStatus.Text = "Instala\u00e7\u00e3o conclu\u00edda.";
            }
            lblStatus.Refresh();
            if (openAfter)
            {
                Installer.StartApp();
            }
            MessageBox.Show(
                "Instala\u00e7\u00e3o conclu\u00edda em:\r\n" + Installer.InstallDir,
                "MacroHard Todo",
                MessageBoxButtons.OK,
                MessageBoxIcon.Information);
            this.Close();
        }
    }

    internal static class Installer
    {
        private static readonly object LogLock = new object();
        private const string ExeResourceName = "MHT_EXE";
        private const string DavResourceName = "MHT_DAV";

        public static string LastWarning { get; set; }

        public static string InstallDir
        {
            get
            {
                return Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "Programs",
                    "MacroHard-Todo-Local");
            }
        }

        public static string LogPath
        {
            get { return Path.Combine(InstallDir, "install.log"); }
        }

        public static bool Run(bool createStartupShortcut, Action<string> progress)
        {
            try
            {
                Directory.CreateDirectory(InstallDir);
                LastWarning = null;
                Log("=== MacroHard Todo local installer start ===");
                Report(progress, "Localizando Python...");
                string pythonw = FindPythonw();
                if (pythonw != null)
                {
                    Log("pythonw: " + pythonw);
                }
                else
                {
                    Log("WARNING: pythonw not found; sync server not configured to start automatically");
                }

                Report(progress, "Extraindo arquivos...");
                string exePath = Path.Combine(InstallDir, "macrohard-todo.exe");
                string serverPath = Path.Combine(InstallDir, "webdav_server.py");
                ExtractResource(ExeResourceName, exePath);
                ExtractResource(DavResourceName, serverPath);
                Log("extracted macrohard-todo.exe (" + new FileInfo(exePath).Length + " bytes)");
                Log("extracted webdav_server.py (" + new FileInfo(serverPath).Length + " bytes)");

                Report(progress, "Criando configuracao...");
                string envPath = Path.Combine(InstallDir, "webdav.env");
                EnsureEnvFile(envPath);
                string syncData = Path.Combine(InstallDir, "sync-data");
                Directory.CreateDirectory(Path.Combine(syncData, "mht", "MacroHardTodo", "attachments"));
                Log("created sync-data\\mht\\MacroHardTodo\\attachments");

                string portText = ReadEnvValue(envPath, "MHT_WEBDAV_PORT");
                int webdavPort;
                if (String.IsNullOrEmpty(portText) ||
                    !Int32.TryParse(portText, out webdavPort) ||
                    webdavPort < 1 || webdavPort > 65535)
                {
                    webdavPort = 8789;
                }

                string user = ReadEnvValue(envPath, "MHT_WEBDAV_USER");
                if (String.IsNullOrEmpty(user))
                {
                    user = "marlon";
                }
                string tailnetHost = DetectTailnetHost();
                if (!String.IsNullOrEmpty(tailnetHost))
                {
                    Log("tailnet host detected: " + tailnetHost);
                }
                else
                {
                    Log("tailnet host not detected; ACESSO-CELULAR.txt uses <url> placeholder");
                }

                Report(progress, "Criando atalhos e documentos...");
                string accessText = BuildAccessText(user, tailnetHost);
                WriteTextNoBom(Path.Combine(InstallDir, "ACESSO-CELULAR.txt"), accessText);
                WriteTextNoBom(Path.Combine(InstallDir, "LEIA-ME.txt"), BuildReadmeText(user));
                WriteTextNoBom(Path.Combine(InstallDir, "Iniciar MacroHard Todo.cmd"), BuildStartAppCmd(pythonw, serverPath, envPath, exePath));
                WriteTextNoBom(Path.Combine(InstallDir, "Iniciar sincronizacao.cmd"), BuildStartSyncCmd(pythonw, serverPath, envPath));

                string desktopLnk = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),
                    "MacroHard Todo.lnk");
                CreateShortcut(desktopLnk, exePath, "", InstallDir, "MacroHard Todo");
                Log("shortcut: " + desktopLnk);

                string programsDir = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.Programs),
                    "MacroHard Todo");
                Directory.CreateDirectory(programsDir);
                string startMenuLnk = Path.Combine(programsDir, "MacroHard Todo.lnk");
                CreateShortcut(startMenuLnk, exePath, "", InstallDir, "MacroHard Todo");
                File.Copy(Path.Combine(InstallDir, "ACESSO-CELULAR.txt"), Path.Combine(programsDir, "Acesso pelo celular.txt"), true);
                Log("shortcut: " + startMenuLnk);
                Log("start menu doc: " + Path.Combine(programsDir, "Acesso pelo celular.txt"));

                string startupLnk = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.Startup),
                    "MacroHard Todo - Sincronizacao.lnk");
                if (createStartupShortcut)
                {
                    if (pythonw != null)
                    {
                        string args = "\"" + serverPath + "\" --env \"" + envPath + "\"";
                        CreateShortcut(startupLnk, pythonw, args, InstallDir, "MacroHard Todo - Sincronizacao");
                        Log("shortcut: " + startupLnk);
                    }
                    else
                    {
                        Log("WARNING: startup shortcut skipped (pythonw not found)");
                    }
                }
                else
                {
                    if (File.Exists(startupLnk))
                    {
                        File.Delete(startupLnk);
                        Log("startup shortcut removed (option unchecked)");
                    }
                    else
                    {
                        Log("startup shortcut skipped (option unchecked)");
                    }
                }

                Report(progress, "Iniciando servidor de sincronizacao...");
                if (pythonw != null)
                {
                    if (StartServer(pythonw, serverPath, envPath))
                    {
                        if (ProbeServer("127.0.0.1", webdavPort))
                        {
                            Log("server probe: 401");
                        }
                        else
                        {
                            string warning = "AVISO: servidor nao respondeu 401 (porta ocupada?)";
                            LastWarning = warning;
                            Log(warning);
                            Report(progress, warning);
                        }
                    }
                }
                else
                {
                    Log("WARNING: sync server not started (pythonw not found)");
                }
                Log("=== installation completed successfully ===");
                Report(progress, "Instala\u00e7\u00e3o conclu\u00edda.");
                return true;
            }
            catch (Exception ex)
            {
                Log("ERROR: " + ex.GetType().Name + ": " + ex.Message);
                return false;
            }
        }

        public static void StartApp()
        {
            try
            {
                string exePath = Path.Combine(InstallDir, "macrohard-todo.exe");
                ProcessStartInfo psi = new ProcessStartInfo();
                psi.FileName = exePath;
                psi.WorkingDirectory = InstallDir;
                psi.UseShellExecute = true;
                Process.Start(psi);
                Log("started app");
            }
            catch (Exception ex)
            {
                Log("ERROR starting app: " + ex.GetType().Name + ": " + ex.Message);
            }
        }

        private static void Report(Action<string> progress, string message)
        {
            if (progress != null)
            {
                progress(message);
            }
        }

        public static void Log(string message)
        {
            try
            {
                Directory.CreateDirectory(InstallDir);
                string line = DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + " " + message + "\r\n";
                lock (LogLock)
                {
                    File.AppendAllText(LogPath, line, new UTF8Encoding(false));
                }
            }
            catch (Exception)
            {
            }
        }

        private static string FindPythonw()
        {
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo();
                psi.FileName = "where.exe";
                psi.Arguments = "pythonw";
                psi.UseShellExecute = false;
                psi.RedirectStandardOutput = true;
                psi.RedirectStandardError = true;
                psi.CreateNoWindow = true;
                using (Process proc = Process.Start(psi))
                {
                    string output = proc.StandardOutput.ReadToEnd();
                    proc.WaitForExit(5000);
                    if (!String.IsNullOrEmpty(output))
                    {
                        string[] lines = output.Split(new char[] { '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries);
                        string fallback = null;
                        foreach (string raw in lines)
                        {
                            string path = raw.Trim();
                            if (path.Length == 0 || !File.Exists(path))
                            {
                                continue;
                            }
                            if (path.IndexOf("WindowsApps", StringComparison.OrdinalIgnoreCase) >= 0)
                            {
                                if (fallback == null)
                                {
                                    fallback = path;
                                }
                                continue;
                            }
                            return path;
                        }
                        if (fallback != null)
                        {
                            return fallback;
                        }
                    }
                }
            }
            catch (Exception)
            {
            }
            string candidate = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "Programs", "Python", "Python311", "pythonw.exe");
            if (File.Exists(candidate))
            {
                return candidate;
            }
            return null;
        }

        private static string FindTailscale()
        {
            string standard = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Tailscale", "tailscale.exe");
            if (File.Exists(standard))
            {
                return standard;
            }
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo();
                psi.FileName = "where.exe";
                psi.Arguments = "tailscale";
                psi.UseShellExecute = false;
                psi.RedirectStandardOutput = true;
                psi.RedirectStandardError = true;
                psi.CreateNoWindow = true;
                using (Process proc = Process.Start(psi))
                {
                    string output = proc.StandardOutput.ReadToEnd();
                    proc.WaitForExit(5000);
                    if (!String.IsNullOrEmpty(output))
                    {
                        string[] lines = output.Split(new char[] { '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries);
                        foreach (string raw in lines)
                        {
                            string path = raw.Trim();
                            if (path.Length > 0 && File.Exists(path))
                            {
                                return path;
                            }
                        }
                    }
                }
            }
            catch (Exception)
            {
            }
            return null;
        }

        private static string DetectTailnetHost()
        {
            try
            {
                string ts = FindTailscale();
                if (ts == null)
                {
                    return null;
                }
                ProcessStartInfo psi = new ProcessStartInfo();
                psi.FileName = ts;
                psi.Arguments = "status --json";
                psi.UseShellExecute = false;
                psi.RedirectStandardOutput = true;
                psi.RedirectStandardError = true;
                psi.CreateNoWindow = true;
                using (Process proc = Process.Start(psi))
                {
                    string output = proc.StandardOutput.ReadToEnd();
                    proc.WaitForExit(8000);
                    if (String.IsNullOrEmpty(output))
                    {
                        return null;
                    }
                    Match match = Regex.Match(output, "\"Self\"\\s*:\\s*\\{.*?\"DNSName\"\\s*:\\s*\"([^\"]+)\"", RegexOptions.Singleline);
                    if (match.Success)
                    {
                        string host = match.Groups[1].Value.Trim();
                        if (host.EndsWith("."))
                        {
                            host = host.Substring(0, host.Length - 1);
                        }
                        if (host.Length > 0)
                        {
                            return host;
                        }
                    }
                }
            }
            catch (Exception)
            {
            }
            return null;
        }

        private static string GeneratePassword()
        {
            const string alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
            StringBuilder builder = new StringBuilder();
            byte[] buffer = new byte[64];
            using (RNGCryptoServiceProvider rng = new RNGCryptoServiceProvider())
            {
                while (builder.Length < 28)
                {
                    rng.GetBytes(buffer);
                    for (int i = 0; i < buffer.Length && builder.Length < 28; i++)
                    {
                        if (buffer[i] < 248)
                        {
                            builder.Append(alphabet[buffer[i] % alphabet.Length]);
                        }
                    }
                }
            }
            return builder.ToString();
        }

        private static void EnsureEnvFile(string envPath)
        {
            const string defaultPort = "8789";
            if (File.Exists(envPath))
            {
                List<string> lines = new List<string>(File.ReadAllLines(envPath, Encoding.UTF8));
                bool foundPort = false;
                for (int i = 0; i < lines.Count; i++)
                {
                    string trimmed = lines[i].Trim();
                    if (trimmed.Length == 0 || trimmed.StartsWith("#"))
                    {
                        continue;
                    }
                    int idx = trimmed.IndexOf('=');
                    if (idx <= 0)
                    {
                        continue;
                    }
                    string name = trimmed.Substring(0, idx).Trim();
                    if (String.Equals(name, "MHT_WEBDAV_PORT", StringComparison.Ordinal))
                    {
                        lines[i] = "MHT_WEBDAV_PORT=" + defaultPort;
                        foundPort = true;
                    }
                }
                if (!foundPort)
                {
                    lines.Add("MHT_WEBDAV_PORT=" + defaultPort);
                }
                StringBuilder updated = new StringBuilder();
                foreach (string line in lines)
                {
                    updated.Append(line + "\r\n");
                }
                WriteTextNoBom(envPath, updated.ToString());
                Log("webdav.env already exists; preserved credentials and set port " + defaultPort);
                return;
            }
            string password = GeneratePassword();
            string root = Path.Combine(InstallDir, "sync-data");
            StringBuilder builder = new StringBuilder();
            builder.Append("# MacroHard Todo local WebDAV settings\r\n");
            builder.Append("MHT_WEBDAV_USER=marlon\r\n");
            builder.Append("MHT_WEBDAV_PASS=" + password + "\r\n");
            builder.Append("MHT_WEBDAV_PORT=" + defaultPort + "\r\n");
            builder.Append("MHT_WEBDAV_ROOT=" + root + "\r\n");
            WriteTextNoBom(envPath, builder.ToString());
            Log("created webdav.env (password not logged)");
        }

        private static string ReadEnvValue(string envPath, string key)
        {
            try
            {
                if (!File.Exists(envPath))
                {
                    return null;
                }
                string[] lines = File.ReadAllLines(envPath, Encoding.UTF8);
                foreach (string raw in lines)
                {
                    string line = raw.Trim();
                    if (line.Length == 0 || line.StartsWith("#"))
                    {
                        continue;
                    }
                    int idx = line.IndexOf('=');
                    if (idx <= 0)
                    {
                        continue;
                    }
                    string name = line.Substring(0, idx).Trim();
                    if (String.Equals(name, key, StringComparison.Ordinal))
                    {
                        string value = line.Substring(idx + 1).Trim();
                        if (value.Length >= 2 &&
                            ((value[0] == '"' && value[value.Length - 1] == '"') ||
                             (value[0] == '\'' && value[value.Length - 1] == '\'')))
                        {
                            value = value.Substring(1, value.Length - 2);
                        }
                        return value;
                    }
                }
            }
            catch (Exception)
            {
            }
            return null;
        }

        private static void ExtractResource(string resourceName, string destinationPath)
        {
            Assembly assembly = Assembly.GetExecutingAssembly();
            using (Stream stream = assembly.GetManifestResourceStream(resourceName))
            {
                if (stream == null)
                {
                    throw new InvalidOperationException("Embedded resource not found: " + resourceName);
                }
                string tempPath = destinationPath + ".tmp";
                using (FileStream output = new FileStream(tempPath, FileMode.Create, FileAccess.Write, FileShare.None))
                {
                    byte[] buffer = new byte[65536];
                    int read;
                    while ((read = stream.Read(buffer, 0, buffer.Length)) > 0)
                    {
                        output.Write(buffer, 0, read);
                    }
                }
                if (File.Exists(destinationPath))
                {
                    File.Delete(destinationPath);
                }
                File.Move(tempPath, destinationPath);
            }
        }

        private static void WriteTextNoBom(string path, string text)
        {
            File.WriteAllText(path, text, new UTF8Encoding(false));
        }

        private static string BuildStartAppCmd(string pythonw, string serverPath, string envPath, string exePath)
        {
            StringBuilder builder = new StringBuilder();
            builder.Append("@echo off\r\n");
            builder.Append("setlocal\r\n");
            if (pythonw != null)
            {
                builder.Append("start \"\" \"" + pythonw + "\" \"" + serverPath + "\" --env \"" + envPath + "\"\r\n");
            }
            else
            {
                builder.Append("echo Python (pythonw) nao encontrado. Abrindo somente o MacroHard Todo.\r\n");
            }
            builder.Append("start \"\" \"" + exePath + "\"\r\n");
            builder.Append("endlocal\r\n");
            return builder.ToString();
        }

        private static string BuildStartSyncCmd(string pythonw, string serverPath, string envPath)
        {
            StringBuilder builder = new StringBuilder();
            builder.Append("@echo off\r\n");
            builder.Append("setlocal\r\n");
            if (pythonw != null)
            {
                builder.Append("start \"\" \"" + pythonw + "\" \"" + serverPath + "\" --env \"" + envPath + "\"\r\n");
            }
            else
            {
                builder.Append("echo Python (pythonw) nao encontrado. Sincronizacao nao iniciada.\r\n");
            }
            builder.Append("endlocal\r\n");
            return builder.ToString();
        }

        private static string BuildAccessText(string user, string tailnetHost)
        {
            string url = String.IsNullOrEmpty(tailnetHost)
                ? "<url>"
                : "https://" + tailnetHost + ":8445/mht/";
            StringBuilder builder = new StringBuilder();
            builder.Append("MacroHard Todo - Acesso pelo celular\r\n\r\n");
            builder.Append("1. No PC, o servidor WebDAV local roda em 127.0.0.1:8789 (somente local).\r\n");
            builder.Append("2. Instale o Tailscale no PC e no celular e entre na mesma tailnet.\r\n");
            builder.Append("3. No PC, publique o servidor (uma vez):\r\n");
            builder.Append("   tailscale serve --bg --https=8445 http://127.0.0.1:8789\r\n");
            builder.Append("4. No celular, abra o MacroHard Todo > Configuracoes > WebDAV Sync:\r\n");
            builder.Append("   URL: " + url + "\r\n");
            builder.Append("   Usuario: " + user + "\r\n");
            builder.Append("   Senha: veja a linha MHT_WEBDAV_PASS no arquivo webdav.env neste computador.\r\n");
            builder.Append("5. Toque em Test connection e depois em Save & Sync.\r\n\r\n");
            builder.Append("Nao compartilhe o webdav.env: ele contem a senha.\r\n");
            return builder.ToString();
        }

        private static string BuildReadmeText(string user)
        {
            StringBuilder builder = new StringBuilder();
            builder.Append("MacroHard Todo - instalacao local\r\n");
            builder.Append("=================================\r\n\r\n");
            builder.Append("Arquivos:\r\n");
            builder.Append("- macrohard-todo.exe: app oficial do MacroHard Todo\r\n");
            builder.Append("- webdav_server.py: servidor WebDAV local (Python stdlib)\r\n");
            builder.Append("- webdav.env: usuario/senha/porta/dados do servidor (nao compartilhe)\r\n");
            builder.Append("- sync-data\\: dados de sincronizacao\r\n");
            builder.Append("- Iniciar MacroHard Todo.cmd: inicia servidor e app\r\n");
            builder.Append("- Iniciar sincronizacao.cmd: inicia somente o servidor\r\n");
            builder.Append("- ACESSO-CELULAR.txt: passo a passo do celular\r\n\r\n");
            builder.Append("Uso:\r\n");
            builder.Append("1. Use o atalho MacroHard Todo na Area de Trabalho.\r\n");
            builder.Append("2. O servidor local escuta somente em 127.0.0.1:8789.\r\n");
            builder.Append("3. Usuario WebDAV: " + user + ". Senha: linha MHT_WEBDAV_PASS do webdav.env.\r\n");
            builder.Append("4. Dados do app: %APPDATA%\\com.macrohardtodo.app\\todo-data.json\r\n");
            builder.Append("5. Para o celular, siga ACESSO-CELULAR.txt.\r\n");
            return builder.ToString();
        }

        private static bool StartServer(string pythonw, string serverPath, string envPath)
        {
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo();
                psi.FileName = pythonw;
                psi.Arguments = "\"" + serverPath + "\" --env \"" + envPath + "\"";
                psi.WorkingDirectory = InstallDir;
                psi.UseShellExecute = false;
                psi.CreateNoWindow = true;
                psi.WindowStyle = ProcessWindowStyle.Hidden;
                Process.Start(psi);
                Log("started sync server with pythonw");
                return true;
            }
            catch (Exception ex)
            {
                Log("WARNING: could not start sync server: " + ex.GetType().Name + ": " + ex.Message);
                return false;
            }
        }

        private static bool ProbeServer(string host, int port)
        {
            string url = "http://" + host + ":" + port + "/mht/";
            for (int attempt = 0; attempt < 25; attempt++)
            {
                try
                {
                    HttpWebRequest request = (HttpWebRequest)WebRequest.Create(url);
                    request.Method = "GET";
                    request.Timeout = 1000;
                    request.ReadWriteTimeout = 1000;
                    request.AllowAutoRedirect = false;
                    request.Proxy = null;
                    using (HttpWebResponse response = (HttpWebResponse)request.GetResponse())
                    {
                        if ((int)response.StatusCode == 401)
                        {
                            return true;
                        }
                    }
                }
                catch (WebException ex)
                {
                    HttpWebResponse response = ex.Response as HttpWebResponse;
                    if (response != null)
                    {
                        try
                        {
                            if ((int)response.StatusCode == 401)
                            {
                                return true;
                            }
                        }
                        finally
                        {
                            response.Close();
                        }
                    }
                }
                catch (Exception)
                {
                }
                System.Threading.Thread.Sleep(200);
            }
            return false;
        }

        private static void CreateShortcut(string lnkPath, string targetPath, string arguments, string workingDir, string description)
        {
            string parent = Path.GetDirectoryName(lnkPath);
            if (!String.IsNullOrEmpty(parent))
            {
                Directory.CreateDirectory(parent);
            }
            Type shellType = Type.GetTypeFromProgID("WScript.Shell");
            if (shellType == null)
            {
                throw new InvalidOperationException("WScript.Shell COM object not available");
            }
            object shell = Activator.CreateInstance(shellType);
            object shortcut = shellType.InvokeMember(
                "CreateShortcut",
                BindingFlags.InvokeMethod,
                null,
                shell,
                new object[] { lnkPath });
            Type shortcutType = shortcut.GetType();
            shortcutType.InvokeMember("TargetPath", BindingFlags.SetProperty, null, shortcut, new object[] { targetPath });
            if (!String.IsNullOrEmpty(arguments))
            {
                shortcutType.InvokeMember("Arguments", BindingFlags.SetProperty, null, shortcut, new object[] { arguments });
            }
            if (!String.IsNullOrEmpty(workingDir))
            {
                shortcutType.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, shortcut, new object[] { workingDir });
            }
            if (!String.IsNullOrEmpty(description))
            {
                shortcutType.InvokeMember("Description", BindingFlags.SetProperty, null, shortcut, new object[] { description });
            }
            shortcutType.InvokeMember("Save", BindingFlags.InvokeMethod, null, shortcut, null);
        }
    }
}
