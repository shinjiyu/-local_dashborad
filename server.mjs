/**
 * 轻量运维仪表盘：服务由 registry.json（或 REGISTRY_JSON）声明式注册。
 * @see docs/REGISTRY.md
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { collectAll, loadServiceDefinitions } from "./registry-loader.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function sendJson(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(body));
}

async function main() {
  const staticDir = path.join(__dirname, "static");

  const server = http.createServer(async (req, res) => {
    const url = req.url ?? "/";

    if (url === "/api/registry" || url.startsWith("/api/registry?")) {
      try {
        const defs = loadServiceDefinitions(process.env);
        const safe = defs.map((d) => ({
          id: d.id,
          label: d.label,
          type: d.type,
        }));
        sendJson(res, 200, { at: new Date().toISOString(), services: safe });
      } catch (e) {
        sendJson(res, 500, {
          at: new Date().toISOString(),
          error: e instanceof Error ? e.message : String(e),
        });
      }
      return;
    }

    if (url === "/api/status" || url.startsWith("/api/status?")) {
      try {
        const body = await collectAll(process.env);
        const okAll = body.services.every((s) => s.ok !== false && !s.error);
        sendJson(res, okAll ? 200 : 503, body);
      } catch (e) {
        sendJson(res, 500, {
          at: new Date().toISOString(),
          error: e instanceof Error ? e.message : String(e),
          services: [],
        });
      }
      return;
    }

    if (url === "/" || url === "/index.html") {
      const htmlPath = path.join(staticDir, "index.html");
      const html = fs.readFileSync(htmlPath, "utf8");
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(html);
      return;
    }

    res.writeHead(404);
    res.end("Not Found");
  });

  const port = Number(process.env.PORT || 9780);
  const host = process.env.HOST || "0.0.0.0";
  server.listen(port, host, () => {
    console.log(`[dashboard] http://${host}:${port}`);
  });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
