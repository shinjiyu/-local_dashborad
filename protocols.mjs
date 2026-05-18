/**
 * 声明式协议：每种 type 对应一个内置处理器。
 * 新增「协议」= 在此文件增加实现；新增「服务实例」= 只在 registry.json 里加条目。
 */

const DEFAULT_TIMEOUT = 8000;

/** 将字符串中的 $VAR / ${VAR} 替换为 process.env */
function expandEnv(str, env) {
  if (typeof str !== "string") return str;
  return str.replace(/\$\{([^}]+)\}|\$([A-Z0-9_]+)/gi, (_, a, b) => {
    const key = (a || b || "").trim();
    return env[key] ?? "";
  });
}

export function interpolateConfig(obj, env) {
  if (obj == null) return obj;
  if (typeof obj === "string") return expandEnv(obj, env);
  if (Array.isArray(obj)) return obj.map((x) => interpolateConfig(x, env));
  if (typeof obj === "object") {
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      out[k] = interpolateConfig(v, env);
    }
    return out;
  }
  return obj;
}

async function httpProbe(config, env) {
  const url = config.url;
  if (!url) {
    return { ok: false, summary: "缺少 config.url", detail: {} };
  }
  const method = (config.method || "GET").toUpperCase();
  const timeoutMs = Number(config.timeoutMs || DEFAULT_TIMEOUT);
  const expectStatus = Array.isArray(config.expectStatus)
    ? config.expectStatus
    : [200, 201, 204];
  const headers = { ...(config.headers || {}) };

  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method,
      headers,
      body: config.body != null ? String(config.body) : undefined,
      redirect: config.followRedirect === false ? "manual" : "follow",
      signal: ctrl.signal,
    });
    clearTimeout(t);
    const ok = expectStatus.includes(res.status);
    return {
      ok,
      summary: ok ? `HTTP ${res.status}` : `HTTP ${res.status}（期望 ${expectStatus.join(",")}）`,
      detail: { url, method },
    };
  } catch (e) {
    clearTimeout(t);
    return {
      ok: false,
      summary: "请求失败",
      error: e instanceof Error ? e.message : String(e),
      detail: { url, method },
    };
  }
}

async function gitlabPipelines(config, env) {
  const base = String(config.baseUrl || env.GITLAB_URL || "https://gitlab.fingergame.com").replace(
    /\/+$/,
    ""
  );
  const ref = config.projectRef;
  const tokenKey = config.tokenEnv || "GITLAB_PRIVATE_TOKEN";
  const token = env[tokenKey]?.trim();
  const limit = Math.min(20, Math.max(1, Number(config.limit || 5)));

  if (!ref) {
    return { ok: false, summary: "缺少 config.projectRef", detail: {} };
  }
  if (!token) {
    return {
      ok: true,
      skipped: true,
      summary: `环境变量 ${tokenKey} 未设置，已跳过`,
      detail: {},
    };
  }

  const enc = /^\d+$/.test(String(ref)) ? String(ref) : encodeURIComponent(String(ref));
  const url = `${base}/api/v4/projects/${enc}/pipelines?per_page=${limit}`;

  const res = await fetch(url, {
    headers: { "PRIVATE-TOKEN": token },
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    return {
      ok: false,
      summary: `GitLab API HTTP ${res.status}`,
      error: text.slice(0, 200),
      detail: {},
    };
  }

  const pipelines = await res.json();
  const list = Array.isArray(pipelines) ? pipelines : [];
  return {
    ok: true,
    summary: list.length ? `最近 ${list.length} 条流水线` : "无流水线记录",
    detail: {
      project: ref,
      pipelines: list.map((p) => ({
        id: p.id,
        status: p.status,
        ref: p.ref,
        web_url: p.web_url,
        updated_at: p.updated_at,
      })),
    },
  };
}

async function tcpProbe(config, _env) {
  const net = await import("node:net");
  const host = config.host;
  const port = Number(config.port);
  const timeoutMs = Number(config.timeoutMs || 3000);
  if (!host || !Number.isFinite(port)) {
    return { ok: false, summary: "缺少 config.host 或 config.port", detail: {} };
  }

  const result = await new Promise((resolve) => {
    const socket = net.connect({ host, port }, () => {
      socket.destroy();
      resolve({ ok: true });
    });
    socket.setTimeout(timeoutMs);
    socket.on("timeout", () => {
      socket.destroy();
      resolve({ ok: false, err: "timeout" });
    });
    socket.on("error", (err) => {
      resolve({ ok: false, err: err.message });
    });
  });

  if (result.ok) {
    return { ok: true, summary: `TCP ${host}:${port} 可达`, detail: { host, port } };
  }
  return {
    ok: false,
    summary: "TCP 不可达",
    error: result.err || "unknown",
    detail: { host, port },
  };
}

/** type -> async (config, env) => StatusRow（不含 id/label） */
export const HANDLERS = {
  http_probe: httpProbe,
  gitlab_pipelines: gitlabPipelines,
  tcp_probe: tcpProbe,
};
