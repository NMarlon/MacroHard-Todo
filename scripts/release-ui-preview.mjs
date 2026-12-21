// Local-only UI upgrade rehearsal. Native installation still needs a clean OS profile.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { build } from "esbuild";

const mock = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
      import { mockIPC, mockWindows, mockConvertFileSrc } from "@tauri-apps/api/mocks";
      mockWindows("main");
      mockConvertFileSrc("windows");
      mockIPC((cmd, payload) => {
        if (cmd === "load_db") return { db: JSON.parse(sessionStorage.getItem("qa-db")), path: "qa" };
        if (cmd === "save_db") return sessionStorage.setItem("qa-db", JSON.stringify(payload.db));
        if (cmd === "get_system_locale") return "zh-CN";
        if (cmd === "plugin:window|scale_factor") return 1;
        if (cmd === "plugin:window|inner_size") return { width: innerWidth, height: innerHeight };
        return null;
      }, { shouldMockEvents: true });
    `,
  },
  bundle: true, write: false,
});
const types = { html: "text/html", js: "text/javascript", css: "text/css", png: "image/png", svg: "image/svg+xml" };
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, "http://localhost").pathname;
    if (path === "/qa.js") {
      res.setHeader("Content-Type", "text/javascript");
      return res.end(mock.outputFiles[0].contents);
    }
    const old = path.startsWith("/old/");
    const root = old ? ".test-artifacts/v040/old/apps/desktop/dist" : "apps/desktop/dist";
    const file = path.replace(/^\/(old\/)?/, "") || "index.html";
    if (!/^(index\.html|logo\.png|(?:assets|backgrounds)\/[\w.-]+\.(?:css|js|svg|png))$/.test(file)) throw Error();
    let content = await readFile(root + "/" + file);
    if (file === "index.html") {
      content = content.toString().replace("<head>", '<head><script src="/qa.js"></script>');
      if (old) content = content.replaceAll('"/assets/', '"/old/assets/');
    }
    res.setHeader("Content-Type", types[file.split(".").pop()]);
    res.setHeader("Content-Security-Policy", "connect-src 'self'");
    res.setHeader("Cache-Control", "no-store");
    res.end(content);
  } catch {
    res.writeHead(404).end();
  }
});
server.listen(0, "127.0.0.1", () => console.log("http://127.0.0.1:" + server.address().port));
