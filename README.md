# 本地轻量运维仪表盘（local dashboard）

按 **`registry.json` 声明式注册** 多个服务，由内置 **`type` 协议** 执行健康检查（无需为每个服务写代码）。

默认协议：`http_probe`、`gitlab_pipelines`、`tcp_probe`（详见 [`docs/REGISTRY.md`](docs/REGISTRY.md)）。

## 快速启动

```powershell
git clone https://github.com/shinjiyu/-local_dashborad.git
cd -local_dashborad
copy .env.example .env
# 编辑 .env：填入 GITLAB_PRIVATE_TOKEN 等
# 可选：copy registry.example.json registry.json，并在 docker-compose.yml 中挂载
docker compose up -d --build
```

浏览器打开 <http://127.0.0.1:9780>（默认仅绑定本机回环地址）。

## API

| 路径 | 说明 |
|------|------|
| `GET /api/status` | 聚合检查结果 |
| `GET /api/registry` | 已注册 `id` / `label` / `type`（不含 config） |

## 目录

| 路径 | 说明 |
|------|------|
| `protocols.mjs` | 内置协议实现；新增 `type` 时改此文件 |
| `registry-loader.mjs` | 加载并执行 registry |
| `server.mjs` | HTTP 服务 |
| `registry.example.json` | 示例配置（构建进镜像为默认 `registry.json`） |
| `static/index.html` | Web 界面 |
| `.env` | 从 `.env.example` 复制，**勿提交** |

## 扩展

- 常见 REST / GitLab 场景：优先用 `http_probe` + `$ENV` 请求头，只改 JSON。  
- 需要全新协议时：改 `protocols.mjs` 并在 `HANDLERS` 注册。

## 安全

- Token 勿写入 Git；`registry.json` 中用 `$GITLAB_PRIVATE_TOKEN` 等形式引用环境变量。  
- 默认端口仅监听 `127.0.0.1`，勿在未鉴权环境暴露到公网。
