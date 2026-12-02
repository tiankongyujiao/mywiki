# 图片上传计划（v1）

> 状态：已完成（2026-12-02）；后端 59 测试、e2e 21 测试全绿；待提交
> 确认日期：2026-12-02
> 来源：`/grill-me` 契约拷问
> 用途：接手会话时以本文件为准

## 一、已确认契约

| # | 决策点 | 结论 |
|---|---|---|
| 1 | 存储 | 本地磁盘 + Docker named volume `uploads` |
| 2 | 访问链路 | 后端静态映射 `/uploads/**`；公共 URL 返回 `/api/uploads/...`；沿用 vite/nginx 现有 `/api` 代理，零改动 |
| 3 | 上传权限 | 登录用户；`POST /uploads` 纳入 JWT 拦截器（精确路径）；`GET /uploads/**` 公开 |
| 4 | 类型/大小 | png/jpg/jpeg/gif/webp，≤5MB；magic bytes 校验文件头；拒绝 SVG |
| 5 | 文件布局 | `{uploadDir}/yyyy/MM/{uuid}.{ext}`；扩展名由 magic bytes 决定，原文件名不参与落盘 |
| 6 | 元数据 | 不建表、不记归属；v1 不清理孤儿文件（已知语义） |
| 7 | 批量 | 单文件接口；前端多文件顺序请求 |
| 8 | 前端预校验 | 类型 + 5MB 先在浏览器拦，后端仍复核 |
| 9 | 失败语义 | 逐张独立；失败的提示，成功的照常插入 |
| 10 | 接口 | `POST /uploads`，multipart 字段 `file`，返回 `Result<{ url }>` |
| 11 | 插入文案 | `![清洗后的原文件名](url)`，空则 `![图片](url)` |
| 12 | 上传入口 | 编辑器工具栏图片按钮 + 剪贴板粘贴；拖拽 v1 不做 |
| 13 | 访问控制 | 图片公开，UUID 不可猜；上传本身需登录 |
| 14 | 错误码 | 10018 类型不支持、10019 超出大小、10020 空文件；补 `MaxUploadSizeExceededException → 400/10019` |
| 15 | UI 反馈 | 成功不弹窗直接插入；失败 `ElMessage.error` |
| 16 | 目录配置 | `app.upload-dir: ${UPLOAD_DIR:uploads}`；本地 `backend/uploads`，线上 `UPLOAD_DIR=/app/uploads` + volume |
| 17 | 请求上限 | Spring multipart 5MB / 10MB；nginx `client_max_body_size 10m` |
| 18 | 静态缓存 | `Cache-Control: public, max-age=31536000, immutable`（UUID 不可变） |

### 默认处理（未单问）

- magic bytes 只验文件头，不做完整解码
- 不剥 EXIF、不做压缩/裁剪/配额
- 删除文章或替换图片后旧文件保留

## 二、测试清单

### 后端 `FileUploadApiTest`

- 未登录 `POST /uploads` → 401 + 10006
- 合法 PNG → 200 + code 0，`data.url` 以 `/api/uploads/` 开头
- 按返回路径 GET → 200，字节与原文件一致，且无需登录
- 文本文件伪装 `.png` → 400 + 10018
- 空文件 → 400 + 10020
- 超过 5MB → 400 + 10019（覆盖 multipart 异常处理）
- jpg/gif/webp magic bytes 各一条通过
- 原文件名含 `../` → 落盘仍是 UUID，路径不被污染

测试目录用 `target/test-uploads`，每个测试前清空。

### e2e

- 登录 → 新建文章 → 工具栏“图片”上传 1x1 PNG → 编辑器插入 `![...](/api/uploads/...)` → 预览出现 `<img>` → 发布 → 详情页图片可见
- 全量回归现有 20 条

### 部署（手工）

- `docker compose up -d --build` → 上传图片 → 重启 backend 容器 → 图片仍可访问

## 三、实施顺序

1. 配置/部署：`application.yaml`、`.gitignore`、`docker-compose.yml`、`nginx.conf`、README
2. 后端红：`FileUploadApiTest`
3. 后端绿：ErrorCode、异常处理、上传 service/controller、静态资源映射
4. 前端：API 上传方法、`ArticleForm` 接 `onUploadImg`、恢复图片工具栏、预校验
5. e2e 红→绿
6. 全量回归 + push，CI 复核

## 四、范围外

- 拖拽上传
- 图片删除 / 孤儿清理 / 配额
- 压缩、裁剪、EXIF 清理
- 对象存储、CDN
- SVG
