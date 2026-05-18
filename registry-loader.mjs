import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { HANDLERS, interpolateConfig } from "./protocols.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function parseRegistry(raw, sourceLabel) {
  let data;
  try {
    data = JSON.parse(raw);
  } catch (e) {
    throw new Error(`${sourceLabel} JSON 解析失败: ${e.message}`);
  }
  if (!data || !Array.isArray(data.services)) {
    throw new Error(`${sourceLabel} 缺少顶层 services 数组`);
  }
  return data.services;
}

export function loadServiceDefinitions(env) {
  const inline = env.REGISTRY_JSON?.trim();
  if (inline) {
    return parseRegistry(inline, "REGISTRY_JSON");
  }

  const regPath = env.REGISTRY_PATH
    ? path.resolve(env.REGISTRY_PATH)
    : path.join(__dirname, "registry.json");

  if (!fs.existsSync(regPath)) {
    throw new Error(
      `未找到 registry 文件: ${regPath}。请在镜像内提供 registry.json，或设置 REGISTRY_PATH / REGISTRY_JSON。`
    );
  }

  const raw = fs.readFileSync(regPath, "utf8");
  return parseRegistry(raw, regPath);
}

/**
 * 执行 registry 中全部服务，返回 services 数组（含 id/label）
 */
export async function collectAll(env) {
  const definitions = loadServiceDefinitions(env);
  const services = [];

  for (const def of definitions) {
    const id = def.id ?? "unknown";
    const label = def.label ?? id;
    const type = def.type;
    const handler = HANDLERS[type];

    if (!type || !handler) {
      services.push({
        id,
        label,
        ok: false,
        summary: type ? `未知 protocol type: ${type}` : "缺少 type",
        detail: { supported: Object.keys(HANDLERS) },
      });
      continue;
    }

    try {
      const cfg = interpolateConfig(def.config ?? {}, env);
      const row = await handler(cfg, env);
      services.push({ id, label, ...row });
    } catch (e) {
      services.push({
        id,
        label,
        ok: false,
        summary: "执行异常",
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }

  return { at: new Date().toISOString(), services };
}
