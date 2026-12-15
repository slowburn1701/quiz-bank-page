# quiz-bank-page

**把课程题库变成一份单文件、离线可用的刷题网页。**

输入一份题库（docx / xlsx / PDF / 截图 / 文本），输出一个 `.html`：双击就能在任何电脑、平板或手机上刷题，不联网、不用装环境、不用起服务器。没有现成题库时，也可以只给资料，按资料出题。

它原本是一个 DeepSeek Harness（DSH）技能：把提取、校验、构建、自检四步固化下来，换课程只换题库，页面不用重做。

![整套试卷](docs/screenshots/paper.png)

## 特性

- **混合题型**：单选、多选、填空、简答可以混在同一份题库里；计算题请改用填空。
- **两种模式**：整套试卷（一页排完，随时可交卷，没写的按 0 分）和逐题闯关（一次一题，可以空着交，错题 1–3 题后重现）。
- **多选按比例给分**：命中正确项得分、错选扣分，最少 0 分。
- **填空逐空判**：同义/别名都算对，逐空标对错。
- **简答按采分点**：自动算关键词覆盖度，漏掉的点列出来可自评补点，也能导出给 AI 复核。
- **收藏与笔记**：每道题可收藏、写笔记；收藏可以单独组卷，笔记随导出保存。
- **错题本按知识点分组**：弹窗里分「回火」「淬透性」等组，每组可「只练这组」。
- **掌握判定**：同一题连续两次满分记为已掌握，不再高频出现；错题/部分分优先出现。
- **筛选与计时**：提交后只看错题/部分分；计时器统一放在右侧栏计时行，整套与逐题一致，并记录平均用时。
- **四种导出**：Anki 导入文本、CSV、Markdown、TXT（含笔记），发给 AI 排下一轮。
- **右侧栏**：先随页面滚动，标题栏滚出后吸顶；页签多时可独立滚动（8px 细滚动条）。
- **解析**：题库里带 `exp` 才显示，初始默认展开；两模式提交后无论是否作答都显示答案与解析；没有解析就不显示，不编造。
- **全离线单文件**：无外链、无 fetch、无依赖，`file://` 直接打开；记录存在浏览器 `localStorage`。
- 键盘作答（A–H / 1–9，回车提交，←→ 切换），移动端单栏适配。

## 快速开始

### 直接试示例

仓库自带一份 10 题的混合题型演示页，双击 `examples/demo.html` 即可；开了 Pages 也可以在线看。

**[▶ 在线试玩（10 题混合演示）](https://slowburn1701.github.io/quiz-bank-page/examples/demo.html)**

### 用现成题库构建

```bash
python scripts/build.py questions.json "计算机网络基础_刷题练习.html"
```

只需要 Python 3（无第三方依赖）。生成的文件可以随意改名、拷走、发给别人。

### 没有现成题库：按资料出题

给它教材章节、讲义、笔记或课程大纲，按「只依据资料、每题可回溯、不编造」的规则先写成 `questions.json`，再走同一个构建流程。完整规则见 `SKILL.md` 和 `references/parse-guide.md`。

### 装成 DSH 技能

把整个仓库目录放到 DSH 的 skills 目录下，命名 `quiz-bank-page`（例如 `~/.dsh/skills/quiz-bank-page`）。之后说「把这份题库做成刷题网页」即可触发。

### 自检（可选，需要本机 Chrome）

```bash
node scripts/test_quiz.js "计算机网络基础_刷题练习.html" questions.json 自检输出目录
```

会用无头 Chrome 跑完整流程：题量、空卷可交、混合题型判分、笔记/收藏、解析、筛选、导出、逐题空交、错题分组、右侧栏滚动、控制台错误，并留下截图。输出 `RESULT: ALL PASS` 才算通过。

## 题库格式

```json
{
  "meta": {
    "title": "计算机网络基础 · 混合题型",
    "key": "net-basics-demo",
    "source": "自编示例（10 题）",
    "fileBase": "计算机网络基础_刷题练习"
  },
  "questions": [
    {"id": 1, "type": "single", "topic": "网络分层",
     "q": "TCP 工作在 OSI 参考模型的哪一层？",
     "opts": ["物理层", "传输层", "网络层", "数据链路层"], "ans": 1,
     "exp": "TCP 提供面向连接的可靠传输，属于传输层。"},
    {"id": 2, "type": "multi", "topic": "私有地址",
     "q": "下列哪些属于私有 IPv4 地址范围？",
     "opts": ["8.8.8.0/24", "192.168.0.0/16", "172.16.0.0/12", "10.0.0.0/8"],
     "ans": [1, 2, 3],
     "exp": "RFC 1918 规定 10/8、172.16/12、192.168/16 为私有地址。"},
    {"id": 3, "type": "blank", "topic": "网络基础",
     "q": "IPv6 地址长度是 {{1}} 位，IPv4 地址长度是 {{2}} 位。",
     "blanks": [{"accept": ["128"]}, {"accept": ["32"]}]},
    {"id": 4, "type": "short", "topic": "传输层",
     "q": "简述 TCP 与 UDP 的主要区别。",
     "points": [
       {"text": "TCP 面向连接，UDP 无连接", "accept": ["面向连接", "无连接"], "weight": 2},
       {"text": "TCP 可靠传输，UDP 不保证可靠", "accept": ["可靠", "不保证"], "weight": 2},
       {"text": "TCP 面向字节流，UDP 保留报文边界", "accept": ["字节流", "报文"], "weight": 1}
     ]}
  ]
}
```

### 字段

| 字段 | 说明 |
| --- | --- |
| `meta.title` | 页面标题、导出标题 |
| `meta.key` | `localStorage` 键后缀，**不同课程必须不同** |
| `meta.source` | 页面「说明」里的来源 |
| `meta.fileBase` | 导出文件名前缀 |
| `meta.ocrNote` | 可选，`false` 隐藏 OCR 修正说明 |
| `questions[].id` | 原题号或顺序号 |
| `questions[].type` | `single` / `multi` / `blank` / `short`；**不支持 `calc`** |
| `questions[].topic` | 可选，知识点；空则归入「其他」，错题本按它分组 |
| `questions[].q` | 题干；填空用 `{{1}}` `{{2}}` 标注空位 |
| `questions[].opts` | 选项，按原顺序放，**不要打乱**（单/多选必填） |
| `questions[].ans` | 单选为下标；多选为下标数组（至少 2 个且不能全选） |
| `questions[].blanks` | 填空答案数组，每项 `{accept:[同义写法]}` |
| `questions[].points` | 简答采分点，每项 `{text, accept:[关键词], weight:1–3}` |
| `questions[].exp` | 可选解析 |
| `questions[].ref` | 可选出处（章节/页码），只用于溯源 |

构建脚本会校验题型、选项、答案、空位数与采分点，检测乱码（`�`、`Ã`、`â€`）并警告「以上都对」这类含糊表述。

## 从题库到 JSON

`references/parse-guide.md` 里有 docx / xlsx / PDF / 图片题库的提取方法与常见坑，以及多选、填空、简答的转换规则：

- docx 常见「上一题 D 选项和下一题题干粘在同一段」；
- 答案可能写在题干末尾、括号里，或卷末答案表；
- 扫描件 OCR 必须人工核对选项字母和答案字母；
- 答案拿不准的题**不要猜**，列出来问用户。

提取完先跑构建，再肉眼抽 3 题对照原文，然后跑自检。

## 从资料出题（没有题库）

1. 每个考点在资料里找到原句，题目必须能指回那一句。
2. 不编数字、年份、人名、书名。
3. 一题只考一个点；选项互斥，错误项要「明确错」。
4. 简答的采分点用资料原句拆，关键词给同义写法。
5. 输出后逐题复核，交付时说明来源并请用户抽查。

## 目录结构

```
quiz-bank-page/
├── SKILL.md                  # DSH 技能说明（完整工作流）
├── assets/template.html      # 页面模板：CSS + 刷题引擎 + 占位符
├── scripts/build.py          # 校验 questions.json 并注入模板
├── scripts/test_quiz.js      # 无头 Chrome 端到端自检
├── references/parse-guide.md # 题库提取、清洗与按资料出题指南
├── examples/sample-questions.json
├── examples/demo.html        # 由示例题库构建好的演示页
└── docs/screenshots/         # 桌面与混合题型截图
```

## 截图

| 整套试卷 | 多选结果 |
| --- | --- |
| ![试卷](docs/screenshots/paper.png) | ![多选](docs/screenshots/result.png) |

| 错题本 | 逐题闯关 |
| --- | --- |
| ![错题](docs/screenshots/wrong.png) | ![闯关](docs/screenshots/drill.png) |

## 限制

- **不支持计算题**：数值+步骤判分已移除；需要时用填空（答案写数值/表达式），步骤写在题干或解析里。
- 无后端、无账号：记录只存在当前浏览器 `localStorage`，换电脑或清缓存会重置（先导出留档）。
- 页面字体使用系统字体，不同系统观感略有差异。

## License

MIT
