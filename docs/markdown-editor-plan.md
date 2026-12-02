# Markdown 编辑器改造计划（v1）

> 状态：已完成（2026-12-02）；全量回归通过：后端 52 测试、e2e 20 测试；待提交
> 确认日期：2026-12-02
> 来源：`/grill-me` 契约拷问（Claude Code CLI 会话，逐项拍板）
> 用途：T3 Code / Claude Code 任一会话接手时，以本文件为准，避免依赖聊天上下文

## 一、背景与范围

把文章正文从纯文本升级为 Markdown：

- 编辑页从普通 textarea 换成 Markdown 编辑器，源码 + 分栏实时预览
- 详情页渲染 Markdown
- 列表页内容列显示去掉标记后的摘要

本次不做：图片上传、自动保存、详情页 TOC、评论 Markdown、KaTeX/Mermaid/ECharts、全文搜索。

## 二、已确认契约

| # | 决策点 | 结论 |
|---|---|---|
| 1 | 编辑器形态 | 源码编辑 + 分栏实时预览；不做 WYSIWYG，也不做双模式 |
| 2 | 存储 | `article.content` 只存 Markdown 源码，原样入库；不加 `contentType`，不存渲染 HTML |
| 3 | 容量 | `TEXT` → `MEDIUMTEXT`；后端 `@Size(max=100000)`；前端显示字数，超限阻止提交 |
| 4 | 迁移 | 本地/线上各手动执行一次 `ALTER TABLE article MODIFY content MEDIUMTEXT`；`schema.sql` 同步；README 记命令。不引入迁移框架 |
| 5 | 选型 | md-editor-v3 v7.1.2；编辑页用 `MdEditor`，详情页用单独导出的 `MdPreview`；全局 `config` 保证编辑预览与详情共用同一套 markdown-it 配置 |
| 6 | 原始 HTML | 完全禁止（库默认 `html:false`，原始 HTML 转义为文本）；不引入 DOMPurify 白名单方案 |
| 7 | 换行/链接化 | `breaks:true`、`linkify:true`（库默认，已在 v7.1.2 源码核实） |
| 8 | 老数据 | 所有正文统一按 Markdown 渲染 + `breaks:true`；纯文本文章视觉基本不变；正文行首含 `#`、`*` 的旧内容会被当成语法，接受为已知语义变化 |
| 9 | 链接行为 | 站内链接（`/`、`#` 开头）同窗口；http(s) 外链新窗口 + `noopener noreferrer`；裸域名（如 `www.example.com`）自动补 `https://` 后按外链处理 |
| 10 | 语法范围 | 标题、粗斜体、列表、引用、代码块高亮、行内码、表格、链接、外链图片；不含 KaTeX、Mermaid、ECharts |
| 11 | 图片 | 工具栏隐藏图片/上传按钮；正文手写 `![](url)` 仍可正常渲染；上传功能放到下一增量 |
| 12 | 评论 | 保持纯文本，不接入渲染器，评论框不改 |
| 13 | 列表摘要 | 前端纯函数去掉 `#`、`>`、列表符、反引号、链接语法后截断；接口不变，不加 excerpt 字段 |
| 14 | 搜索 | 维持 SQL `LIKE` 匹配源码；被语法拆开的词搜不到，视为已知语义 |
| 15 | 详情页 | 元信息留在 `el-descriptions`，正文独立成区，容器加 `.markdown-body`，去掉 `pre-wrap` |
| 16 | 校验/保存 | 源码原样入库（不 trim，保留代码块缩进）；编辑器 `onChange` 触发 `validateField('content')`；提交时 `validate` 兜底；后端已有 `@NotBlank` |
| 17 | CDN 依赖 | 本地 `highlight.js` 通过 `editorExtensions.highlight.instance` 注入 + 本地 CSS；`noPrettier:true`；隐藏全屏/CDN 相关按钮。运行时零外网 |
| 18 | 测试素材 | 种子文章三的 content 改成 Markdown 素材（标题/代码块/表格/链接/反引号）；种子文章一保持纯文本作为老数据样本；文章总数不变；XSS 素材在 spec 内现场创建 |
| 19 | 测试顺序 | e2e 为主，后端 `@Size` 先红；round-trip 源码原样返回测试直接绿，作为契约护栏单独标注 |

## 三、测试清单

### e2e（新建 `frontend/e2e/markdown-editor.spec.ts`）

1. 编辑页输入 `## 标题`、代码块、表格 → 预览区出现 heading/code/table
2. 发布 → 详情页 `.markdown-body` 内 heading、代码块、表格可见
3. 编辑往返 → 编辑器内仍是原始源码（`##`、反引号还在）
4. 老数据兼容 → 纯文本种子文章一显示为文本，单换行保留，不出现 heading
5. XSS → `<script>` 与 `<img onerror>` 不执行、DOM 中不产生可执行节点，以转义文本出现
6. 外链 → `target=_blank`、`rel` 正确；站内链接无 `target`
7. 列表摘要 → 含 `#`、反引号的 Markdown 文章，列表行不出现这些标记
8. 前端超长拦截 → 构造超限内容后点发布，断言提示且不提交（若 CodeMirror 填 10 万字过慢，可只保留后端测试）

合法更新：
- `frontend/e2e/article-create.spec.ts` 的 `getByPlaceholder('请输入内容')` 改为编辑器容器填值 helper
- `frontend/e2e/article-draft.spec.ts` 同上

测试定位约定：
- 编辑器外包 `.article-editor`，详情正文用 `.markdown-body`
- 预览断言用 `getByRole('heading')`、`pre code`、`table`
- 不依赖 md-editor-v3 内部 class（升级会变）

### 后端（新增 `ArticleMarkdownApiTest`）

- `@Size`：100001 字符 → 400 + 10002（先红）
- 边界：100000 字符可持久化（改 `MEDIUMTEXT` 后才能过）
- round-trip：含 `##`、反引号、`<script>`、表格的源码 POST 后 GET 原样返回（护栏，直接绿）

## 四、实施顺序

1. **数据**：开发库 `ALTER TABLE article MODIFY content MEDIUMTEXT` + `schema.sql` 同步 + README 迁移说明
2. **后端红/绿**：`@Size` 测试先红 → 加注解转绿；补 round-trip 护栏
3. **前端依赖**：`pnpm add md-editor-v3 highlight.js`
4. **e2e 红**：写 `markdown-editor.spec.ts`，逐条核对红灯原因（应为“编辑器/渲染区不存在”，不是选择器写错）
5. **前端绿**：全局 `config`（禁用 CDN、本地高亮、外链规则）→ 抽 `MarkdownViewer` → 改 `ArticleForm`、`ArticleDetail`、`ArticleList`（摘要函数）
6. **回归**：`./mvnw test` + `pnpm exec playwright test` 全绿；`pnpm build` 检查 chunk 体积；本地全绿后 push

## 五、涉及文件（预估）

后端：
- `backend/sql/schema.sql`
- `backend/src/main/java/com/mywiki/backend/dto/ArticleCreateDTO.java`
- `backend/src/test/java/com/mywiki/backend/ArticleMarkdownApiTest.java`（新增）

前端：
- `frontend/package.json`
- `frontend/src/main.ts`（md-editor-v3 全局配置）
- 新增渲染组件 / 摘要工具
- `frontend/src/views/article/ArticleForm.vue`
- `frontend/src/views/article/ArticleDetail.vue`
- `frontend/src/views/article/ArticleList.vue`
- `frontend/e2e/markdown-editor.spec.ts`（新增）
- `frontend/e2e/article-create.spec.ts`、`frontend/e2e/article-draft.spec.ts`（选择器合法更新）

文档：
- `README.md`（迁移命令）
- 本文件

## 六、实现时需现场确认

- md-editor-v3 v7 的具体工具栏键名与 `toolbarsExclude`（以安装后的类型为准）
- CodeMirror 填值方式：`.cm-content` + `keyboard.insertText`，不要用 `fill`
- `MdPreview` 的按需引入是否把 codemirror 排除出详情页 chunk（用 `pnpm build` 验证）

## 七、范围外 / 后续增量

- 图片上传与封面
- 自动保存草稿
- 详情页 TOC 与锚点
- 评论 Markdown / 回复楼层
- 全文搜索（剥标记或搜索引擎）
- KaTeX、Mermaid、ECharts
- 文章版本历史
