# Easy Seal 全站路由与导航架构规范

本文档定义 Easy Seal Web 项目的统一路由配置、智能返回机制、未保存数据保护、多语言路径映射及自动化测试规范。后续所有新增页面和交互入口都必须遵守本规范。

---

## 一、统一路由注册表（`src/lib/locale-paths.ts`）

所有业务路径必须集中定义在 `src/lib/locale-paths.ts`，禁止在业务组件中散落硬编码路径字符串或手写拼接语言前缀。

### 1.1 支持的语言与首页映射

| 语言代码 | 首页路径 | 印章编辑器 | PDF 工具 | 模板中心 | 印章提取 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `zh-CN` | `/` | `/seal-editor` | `/pdf` | `/templates` | `/stamp-background-remover` |
| `zh-TW` | `/zh-tw` | `/zh-tw/seal-editor` | `/zh-tw/pdf` | `/zh-tw/templates` | `/zh-tw/seal-editor?mode=cutout` |
| `en` | `/en` | `/en/seal-editor` | `/en/pdf` | `/en/templates` | `/en/stamp-background-remover` |
| `ja` | `/ja` | `/ja/seal-editor` | `/ja/pdf` | `/ja/templates` | `/ja/seal-editor?mode=cutout` |
| `ko` | `/ko` | `/ko/seal-editor` | `/ko/pdf` | `/ko/templates` | `/ko/stamp-background-remover` |
| `de` | `/de` | `/de/seal-editor` | `/de/pdf` | `/de/templates` | `/de/stamp-background-remover` |
| `fr` | `/fr` | `/fr/seal-editor` | `/fr/pdf` | `/fr/templates` | `/fr/stamp-background-remover` |

### 1.2 共享客户端工作路由

以下路由不按语言拆分目录，通过 `?lang=<code>` 与持久化的 `useSettingStore.language` 控制界面语言：

- 我的印章：`/seals`（使用 `sealsPathForLocale(locale)`）
- PDF 签章工作台：`/pdf-signer`（使用 `pdfSignerPathForLocale(locale, { id, returnTo })`）
- 设置：`/settings`（使用 `settingsPathForLocale(locale)`）
- 意见反馈：`/feedback`（使用 `feedbackPathForLocale(locale)`）
- 简体中文法务与介绍：`/about`、`/privacy`、`/terms`、`/ai`（其它语言映射至 `aboutPathForLocale` / `privacyPathForLocale` / `termsPathForLocale` / `aiPathForLocale`）

### 1.3 统一构造函数与路由校验

- `homePathForLocale(locale)`
- `pdfPathForLocale(locale)`
- `templatesPathForLocale(locale, slug?)` — 仅当 `slug` 存在于 `TEMPLATE_SLUGS_BY_LOCALE[locale]` 时拼接详情路径，否则安全回退到该语言模板中心首页，杜绝跨语言切换产生 404。
- `guidesPathForLocale(locale, slug?)`
- `stampRemoverPathForLocale(locale)`
- `sealEditorPathForLocale(locale, { id, template, preset, mode, returnTo })`
- `pdfSignerPathForLocale(locale, { id, returnTo, forceLangParam })`
- `isKnownAppPathname(pathname)` — 校验路径是否属于项目真实存在的页面路由。
- `getWorkspaceFamily(pathname)` — 识别工作区家族（`"seal-editor"` 或 `"pdf-signer"`）。

---

## 二、统一导航与智能返回机制（`src/lib/navigation.ts` + `src/hooks/useAppNavigation.ts`）

### 2.1 标签页隔离的来源记录

`ThemeProvider`（`src/app/_components/providers/theme-provider.tsx`）内挂载 `<Suspense fallback={null}><NavigationTracker /></Suspense>`，在每次路由或查询参数变更时调用 `recordNavigationEntry(fullUrl)`。

记录全部存储在 **`sessionStorage`**（天然按浏览器标签页隔离，多标签页互不污染）：

1. `NAV_TRAIL_STORAGE_KEY`（`easy-seal:nav-trail:v1`）：当前标签页最近 20 条站内访问路径。
   - **刷新页面**（URL 与栈顶一致）：不重复入栈，保留原有来源记录。
   - **浏览器后退**（命中倒数第二条）：弹出栈顶，避免 `A → B → A` 死循环。
   - **同工作区内状态替换**（如保存后 `/seal-editor?id=new` → `/seal-editor?id=12`、工作区内切换语言、PDF 队列上下份切换）：原地更新栈顶，**不覆盖**进入工作区前的原始来源。
2. `WORKSPACE_ORIGINS_STORAGE_KEY`（`easy-seal:workspace-origins:v1`）：记录进入 `"seal-editor"` / `"pdf-signer"` 前最后一个非同工作区页面的完整站内 URL（或经过校验的 `returnTo` 参数）。

### 2.2 `resolveSmartBackTarget` 返回优先级

当全屏工作页面点击「返回」时，按以下顺序计算安全目标：

1. **经过严格校验的 `?returnTo=` 参数**（`sanitizeReturnTo` 验证）。
2. **`WORKSPACE_ORIGINS[family]` 中持久化的进入来源**（保证页面刷新、保存后 `router.replace` 仍能准确回到最初来源页面）。
3. **`NAV_TRAIL` 中最近一条非自身且非同工作区家族的合法站内路径**。
4. **当前语言首页兜底**（`homePathForLocale(locale)`）—— 适用于外部链接跳转、直接输入 URL、新标签页打开且无可靠来源的场景。

在返回时，所有候选路径都会通过 `localizeInternalUrl(target, currentLocale)` 自动对齐用户当前语言，避免切换语言后点返回错误退回中文页。

只有当 `window.history.length > 1` **且** `NAV_TRAIL` 中栈顶前一条路径与解析出的安全目标完全一致时，才使用 `router.back()`；否则使用 `router.replace(target)`。禁止仅凭 `window.history.length` 判断是否可返回，禁止直接硬编码 `router.push('/seals')`。

### 2.3 安全校验（`sanitizeReturnTo`）

所有外部或 URL 中的 `returnTo` 参数都必须经过 `sanitizeReturnTo`：

- 拒绝非 `/` 开头、协议相对 URL（`//evil.com`）、外部域名（`https://...`）、`javascript:` / `data:`、反斜杠 `\`、控制字符及超长字符串（> 512）。
- 使用 `isKnownAppPathname` 验证目标路径真实存在，拒绝跳转到 404 或未知路由。
- 自动剥离嵌套 `returnTo` 参数。
- 拒绝当前页面跳转到自身及同工作区家族内循环跳转。

### 2.4 `useAppNavigation` 标准方法

业务组件统一通过 `useAppNavigation({ locale, onBeforeNavigate })` 发起导航：

- `goHome()`：跳转当前语言首页（`push`）。
- `goBack()`：执行智能返回（`back` 或 `replace`）。
- `goToSeals()` / `goToEditor()` / `goToTemplates()` / `goToPdf()` / `goToPdfSigner()` / `goToSettings()` / `goToStampRemover()`。
- `navigateWithGuard()`：内建 450ms 防抖锁（防止双击重复跳转与历史栈污染）及未保存修改拦截钩子。

### 2.5 `push` / `replace` / `back` 行为准则

- 普通业务前进跳转（列表 → 编辑器、首页 → 模板等）：使用 `push`。
- 状态更新与 ID 替换（如 `id=new` 保存后替换为真实 `id`、设置页切语言同步 URL）：使用 `replace`，并保留经过校验的 `returnTo`。
- 返回操作：来源与上一历史记录一致时使用 `back`，跨语言或兜底回退时使用 `replace`。

---

## 三、未保存数据保护与全屏工作区入口规范

1. **独立双入口**：所有全屏工具工作台（印章编辑器、PDF 签章工作台）左上角均提供语义清晰的：
   - **返回上一工作页**按钮（`← 返回`）
   - **品牌 Logo / 返回当前语言首页**按钮（点击回到 `homePathForLocale(locale)`）
   - **当前文件/印章名称**与未保存状态指示
2. **统一拦截弹窗（`UnsavedChangesDialog`）**：
   - 无未保存修改或保存后立即离开：直接放行，不弹窗。
   - 有未保存修改时（点击返回、点击 Logo 回首页、点击新建空白、应用其他模板、切换 PDF 文档等）：弹出三选一确认框（**保存并离开** / **放弃修改** / **取消**）。
   - 「保存并离开」若校验失败（如印章名为空）或持久化异常，弹窗内就地提示错误，**不得自动离开页面**。
   - 「取消」完整保留当前编辑状态，关闭后不残留任何遮罩或 `inert` 状态。
3. **草稿隔离与自动恢复**：
   - 印章编辑器草稿按 `contextKey`（`id|template|preset|mode`）隔离保存在 `sessionStorage`（`easy-seal:editor-unsaved-draft`），不同印章与模板互不覆盖。
   - PDF 签章工作台草稿按 `pdfId` 隔离保存在 `sessionStorage`（`easy-seal:pdf-signer-draft:v1:<pdfId>`），记录 `placements`、`currentPage` 和 `scale`，支持刷新恢复以及从 PDF 编辑器跳转新建印章后无损返回继续盖章。

---

## 四、新增页面接入 Checklist

新增任何页面或工具时，必须完成以下步骤：

1. 在 `src/lib/locale-paths.ts` 注册路径常量、构造函数，并在 `TEMPLATE_SLUGS_BY_LOCALE` / `GUIDE_SLUGS_BY_LOCALE` / `isKnownAppPathname` 中登记。
2. 更新 `resolveLanguageTargetPath`，确保 7 种语言互切不会产生 404，并同步更新 `src/app/sitemap.ts`（如属可索引页面）。
3. 若为全屏工作页面（不含 `SiteHeader`）：
   - 在左上角提供明确的 **返回**（`useAppNavigation().goBack()`）与 **首页 Logo**（`useAppNavigation().goHome()`）入口；
   - 若涉及用户编辑状态，接入 `UnsavedChangesDialog`、`beforeunload` 和隔离的 `sessionStorage` 草稿。
4. 若跳转到编辑器或 PDF 签章页，使用 `useAppNavigation` 或 `sealEditorPathForLocale` / `pdfSignerPathForLocale` 构造链接，严禁硬编码路由字符串。
5. 新增/更新 7 语言翻译键（若涉及 Header/Footer 等 Chrome 文案，更新 `scripts/generate-chrome-translations.cjs` 并重新生成）。
6. 运行 `npm run test:navigation` 与 `npm run build` 验证通过。

---

## 五、自动化回归检测

执行独立导航回归测试命令：

```bash
npm run test:navigation
```

该命令依次执行：

1. `node tests/navigation-unit.cjs`：静态路由存在性检查、7 语言 `resolveLanguageTargetPath` 映射验证、`sanitizeReturnTo` 开放重定向/自跳转/死循环拦截测试、`NavTrail` 与 `resolveSmartBackTarget` 多标签页隔离状态机测试、以及全屏工作区统一导航接入守卫检查。
2. `tsx tests/navigation-audit.browser.ts`：构建产物 `out/` 静态服务上的 Playwright 真实浏览器端到端验证，覆盖 12 条用户操作闭环、7 种语言核心导航与 5 种桌面/移动设备视口（`1440×900`、`1280×720`、`768×1024`、`390×844`、`375×667`）。
