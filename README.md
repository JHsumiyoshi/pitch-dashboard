# Pitch Dashboard · Price vs. Value

一个基于 **Applied Security Analysis（Prof. Paul Johnson）框架**的交互式选股 dashboard。
它回答三个问题：

1. **价格里押注了多少增长？** EV = Invested capital + PV of competitive advantage + MiVoG
2. **护城河在哪里？** ROIC = NOPAT margin × Scale
3. **价格要求的增长现实吗？我们的判断值多少钱？** MiVoG = f(growth, duration, ROIC − WACC)

纯静态网页（HTML + JavaScript + JSON），不需要服务器，部署在 GitHub Pages 上免费运行；
股价由 GitHub Actions 每个交易日自动更新。


---

## 目录

- [功能](#功能)
- [第一次上线（零基础步骤）](#第一次上线零基础步骤)
- [日常使用](#日常使用)
- [加一家新公司（例如 ISRG）](#加一家新公司例如-isrg)
- [文件结构](#文件结构)
- [本地预览与测试](#本地预览与测试)
- [怎么继续用 Claude 迭代](#怎么继续用-claude-迭代)

---

## 功能

顶部两步选择：**1 · 选视图**，**2 · 选公司**。下面三条 headline 数字（市场预期 / 生意质量 / 我们的判断），鼠标移到标签上看公式。

| 视图 | 内容 |
|---|---|
| **Workbench**（首页） | 按老师模板逐页列出：哪些是模型自动算好的（Auto）、哪些要你决定、哪些要你写，点一下直接跳过去；右边是今日价格检查和最新 SEC 文件 |
| **Valuation** | EV 三段分解历史 + 实时情景列、MiVoG % of EV、隐含增长率、EV 变动归因（ΔEPV vs ΔMiVoG）、每股拆解 |
| **ROIC** | ROIC vs WACC、margin、scale，EVA，margin × scale 散点（等 ROIC 线），同行对比，护城河清单 |
| **Growth** | “要撑住现价需要多少增长”、growth × ROIC 热力图（点格子即设为我们的观点）、历史增长对照、PV slices |
| **Thesis** | 模板的每一部分都是黄色输入框，边写边自动保存在浏览器；Event path ↔ Kill criteria 按 KPI 自动判定 |
| **Research** | SEC EDGAR 的 10-K / 10-Q / 8-K（自动标出财报新闻稿）/ 代理声明，每个工作日自动更新；Google Finance（电话会议转写稿）、IR 网站、EDGAR 搜索的直达链接 |
| **Watchlist** | 所有公司一览（1D / 1M / 1Y、MiVoG %、隐含增长、ROIC、最近财报日期），选中公司的日线股价和每日隐含增长率 |
| **Inputs** | 每个输入的来源标签、±10% 敏感度、CSV 导出 |
| **Present** | 投影模式，6 页，←/→ 翻页 |

**黄色 = 你可以写的地方。** 左侧输入面板可以搜索（按 `/`）、分组折叠；数据来源和默认值都在 ⓘ 里，鼠标移上去才显示。

## 第一次上线（零基础步骤）

> 大约 15 分钟。只需要做一次。

### 1. 注册 GitHub
打开 <https://github.com> 注册账号。学生可以申请 [GitHub Education](https://education.github.com/)（免费 Pro）。

### 2. 新建仓库
右上角 **+ → New repository**
- Repository name：`pitch-dashboard`
- 选 **Public**（免费账号的 GitHub Pages 需要公开仓库）
- 不要勾选 “Add a README”
- **Create repository**

### 3. 上传文件
推荐用 **GitHub Desktop**（图形界面，能正确上传 `.github` 这类隐藏文件夹）：
1. 安装 <https://desktop.github.com>，登录
2. **File → Clone repository**，选刚建的 `pitch-dashboard`，克隆到电脑
3. 把本压缩包里的**所有文件和文件夹**复制进克隆下来的文件夹（Mac 上按 `⌘ + Shift + .` 显示隐藏文件，确认 `.github` 也复制了）
4. 回到 GitHub Desktop，左下角写一句说明（如 `first version`），点 **Commit to main**，再点 **Push origin**

> 只用网页也可以：仓库页 **Add file → Upload files**，把文件拖进去。但网页拖拽常常漏掉 `.github` 文件夹，
> 漏了的话用 **Add file → Create new file**，文件名填 `.github/workflows/update-prices.yml`，把内容粘贴进去；`ci.yml` 同理。

### 4. 打开 GitHub Pages
仓库 **Settings → Pages**
- Source：**Deploy from a branch**
- Branch：**main**，文件夹 **/ (root)** → **Save**

1–2 分钟后页面顶部会出现网址：`https://你的用户名.github.io/pitch-dashboard/`

### 5. 允许自动更新股价
1. **Settings → Actions → General → Workflow permissions** 选 **Read and write permissions** → Save
2. **Actions** 标签页 → 左侧 **Update prices** → **Run workflow**

跑完后（约 1 分钟）`data/prices/` 和 `data/filings/` 会更新：日线股价和 SEC 文件清单。
之后每个工作日美东收盘后自动运行。

---

## 日常使用

- **从 Workbench 开始**：看还缺哪几部分，点 Write / Decide 跳过去。
- **每天看 Watchlist**：每家公司今天的 market-implied growth、1D / 1M / 1Y 变化、thesis 状态（✓ 已确认 / ! 观察中 / ✕ 触发 kill）、最近一次财报日期。
- **调情景**：左侧黄色框是输入。改过的会出现朱红色左边线，点 **↺ reset** 还原。
- **Pin**：先 Pin 一个基准，再调输入，KPI 旁边的小标签显示离基准多远。
- **Share**：复制链接发给组员，对方看到的是同一组输入。
- **写 thesis**：Thesis 页的黄色框直接写，自动保存在当前浏览器；
  要保存到 GitHub：**Export → Download thesis file (JSON)**，上传覆盖 `data/theses/<TICKER>.json`。

> ⚠️ GitHub Pages 网站是公开的。thesis 文件里写的内容任何拿到网址的人都能看到。
> 敏感内容（例如正式提交前的团队观点）先只保存在浏览器里，不要上传。

---

## 加一家新公司（例如 ISRG）

前提：公司模型是按老师的 Excel 模板（`template - 2026.xlsx`）做的。脚本按**行标签**找数据（如 `Total IC`、`NOPAT (implied)`），
所以插入或删除行不影响。

```bash
pip install openpyxl
python scripts/extract_model.py "ISRG model.xlsx" --ticker ISRG --name "Intuitive Surgical"
```

然后：
1. `data/companies.json` 里加一行：
   ```json
   { "ticker": "ISRG", "name": "Intuitive Surgical", "sector": "Medical devices", "peers": [], "tags": ["final"] }
   ```
2. 复制 `data/theses/_TEMPLATE.json` 为 `data/theses/ISRG.json`，把 `"ticker"` 改成 `"ISRG"`
3. Commit + Push。下一次 Update prices 运行时会自动下载 ISRG 的股价

**不想自己跑脚本**：把 Excel 发给 Claude，让它生成这三个文件。

### Event path 自动判定的写法

`data/theses/<TICKER>.json` 里每条 event path 可以挂一个规则，对应 `kpis` 里的季度数据：

```json
{
  "text": "Comp sales recover to at least +3% for two straight quarters",
  "rule": { "kpi": "compSales", "op": ">=", "value": 0.03, "window": 2, "agg": "all" },
  "kill": {
    "text": "Comp sales negative for two straight quarters",
    "rule": { "kpi": "compSales", "op": "<", "value": 0, "window": 2, "agg": "all" }
  },
  "component": "MiVoG"
}
```

- `agg`：`"all"` 最近 `window` 期都满足；`"last"` 只看最新一期；`"sum"` 最近 `window` 期加总
- `component`：这条论点影响哪个估值分量（`IC` / `PVCA` / `MiVoG`）
- 每季财报后更新 `kpis` 里的数字，状态会自动变化

---

## 文件结构

```
index.html                  页面骨架
assets/css/style.css        样式（IBM Plex / Archivo 字体，冷灰底，黄色 = 可编辑）
assets/js/
  model.js                  框架公式（纯函数，有测试）
  charts.js                 SVG 图表（无第三方依赖）
  app.js                    状态、输入面板、KPI、导出、Present
  state.js                  分享链接（URL hash）、本地存储
  views/                    workbench · valuation · roic · growth · thesis · research · watch · inputs · present
data/
  companies.json            watchlist 名单与同行
  companies/<T>.json        从 Excel 抽出的财务数据
  prices/<T>.json           日线收盘价（Actions 自动生成）
  filings/<T>.json          SEC 文件清单（Actions 自动生成）
  theses/<T>.json           投资论点与 KPI
scripts/
  extract_model.py          Excel → JSON
  update_prices.py          下载股价（Yahoo Finance，失败时用 Stooq）
  update_filings.py         下载 SEC EDGAR 文件清单
tests/model.test.mjs        JS 计算结果 vs Excel 结果
.github/workflows/
  update-prices.yml         每个工作日更新股价和 SEC 文件
  ci.yml                    每次 push 跑测试
docs/FRAMEWORK.md           公式与方法说明
```

原始 Excel 不放进仓库（`.gitignore` 已排除 `*.xlsx`）：课程材料不适合放在公开仓库里，仓库里只保留抽出来的数字。

---

## 本地预览与测试

```bash
python3 -m http.server 8000     # 打开 http://localhost:8000
node --test tests/*.test.mjs    # 检查每家公司每一年的 EPV、MiVoG 都和 Excel 一致
```

直接双击 `index.html` 打不开（浏览器禁止本地文件读取 JSON），必须用上面的本地服务器。

---

## 怎么继续用 Claude 迭代

这个仓库就是为 vibe coding 设计的：

- **改功能**：告诉 Claude “在 Growth 页加一个 X”，它会改对应的 `views/*.js`
- **加公司**：发 Excel + ticker
- **更新 KPI**：发季度数据，让它更新 `data/theses/<T>.json` 的 `kpis`
- **公式问题**：所有计算都在 `assets/js/model.js`，改完跑 `node --test tests/*.test.mjs`；`ci.yml` 也会在每次 push 时自动检查

数据来源：财务数据来自课程 Excel 模型；股价来自 Yahoo Finance / Stooq；公司文件来自 SEC EDGAR。字体：IBM Plex Sans / Mono、Archivo（Google Fonts，SIL Open Font License）。仅供学习研究。
