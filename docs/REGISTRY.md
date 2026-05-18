# 声明式服务注册（registry）

目标：**新增监控/检查项时只改 JSON 配置**，不写业务插件代码。  
实现方式：内置一组 **`type`（协议）**；每个「服务」在 `registry.json` 里占一条，指定 `type` + `config` 即可。

---

## 1. 配置从哪里来（优先级）

| 来源 | 环境变量 | 说明 |
|------|----------|------|
| ① 内联 JSON | `REGISTRY_JSON` | 整条 registry 的 JSON 字符串（适合测试或编排系统注入）。 |
| ② 文件 | `REGISTRY_PATH` | 绝对路径或容器内路径；未设置时默认读取 **`/app/registry.json`**（镜像由 `registry.example.json` 构建时复制而来）。 |
| ③ 挂载覆盖 | Docker `volumes` | 将宿主 `./registry.json` 挂到 `/app/registry.json`，无需改镜像。 |

---

## 2. registry 文件格式

顶层对象必须包含 **`services`** 数组。每一项：

| 字段 | 必填 | 说明 |
|------|------|------|
| `id` | 建议 | 唯一标识。 |
| `label` | 建议 | 仪表盘卡片标题。 |
| `type` | **是** | 内置协议名，见下表。 |
| `config` | 否 | 传给该协议的配置对象。 |

**字符串中的环境变量**：`config` 里任意字符串可写 `$VAR` 或 `${VAR}`，执行前会用 **容器环境变量**（如 `.env` 注入）做替换。请勿把真实密钥明文写进 registry；用 `$GITLAB_PRIVATE_TOKEN` 等形式。

---

## 3. 内置协议（type）

### `http_probe`

HTTP(S) 请求探测。

| config 字段 | 说明 |
|-------------|------|
| `url` | 必填。 |
| `method` | 默认 `GET`。 |
| `headers` | 可选对象，值支持 `$ENV` 替换。 |
| `body` | 可选，字符串。 |
| `timeoutMs` | 默认 8000。 |
| `expectStatus` | 默认 `[200, 201, 204]`；可写 `[200, 302]` 等。 |
| `followRedirect` | 默认 `true`。 |

### `gitlab_pipelines`

调用 GitLab REST API，展示某项目最近流水线。

| config 字段 | 说明 |
|-------------|------|
| `baseUrl` | 如 `https://gitlab.fingergame.com`，可省略则用环境变量 `GITLAB_URL`。 |
| `projectRef` | **必填**。数字项目 ID，或 **未 URL 编码**的 path（如 `group/sub/project`）。 |
| `tokenEnv` | 存放 Private Token 的环境变量名，默认 `GITLAB_PRIVATE_TOKEN`。 |
| `limit` | 条数，默认 5，最大 20。 |

### `tcp_probe`

TCP 端口连通性（不发送 TLS 应用数据，仅握手级探测）。

| config 字段 | 说明 |
|-------------|------|
| `host` | 必填。 |
| `port` | 必填。 |
| `timeoutMs` | 默认 3000。 |

---

## 4. 新增一种「业务服务」要不要写代码？

- **只用已有 type**：**不用写代码**，在 `services` 里加一条即可。  
- **需要全新协议**（例如调用 Jenkins、K8s、某内部 HTTP API 且要定制解析）：在 **`protocols.mjs`** 增加一个 `type` 实现，并在 `HANDLERS` 注册；之后该协议的所有实例仍只靠 JSON 配置。

---

## 5. API

| 路径 | 说明 |
|------|------|
| `GET /api/status` | 执行全部服务，返回聚合结果；任一失败时 HTTP 503（`skipped` 不算失败）。 |
| `GET /api/registry` | 返回已加载的 `id` / `label` / `type` 列表（**不含 config**，避免泄露结构细节）。 |

---

## 6. 示例

见仓库内 **`registry.example.json`**。部署时复制为 `registry.json` 并按项目修改，或通过 `REGISTRY_JSON` / 挂载覆盖。
