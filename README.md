# Toolbox · 在线开发工具箱

三个纯静态、免登录、可离线使用的开发小工具。主页负责选择工具，每个工具都是独立页面。

- **主页**：`/`
- **密码生成器**：`/password/`
- **UUID 生成器**：`/uuid/`
- **Cron 表达式生成器**：`/cron/`

没有框架、没有构建步骤、没有后端，也不需要 `npm install`，上传到 GitHub Pages 即可使用。

![在线开发工具箱主页](preview.jpg)

## 主页

主页列出三个工具卡片，并显示每个工具的能力标签。顶部和每个工具页的「全部工具」都会回到这里。

旧的 hash 链接会自动跳转：

- `/#password` → `/password/`
- `/#uuid` → `/uuid/`
- `/#cron` → `/cron/`
- `/password/#uuid` → `/uuid/`

## 密码生成器（`/password/`）

![随机密码生成器](password/preview.jpg)

- 4 – 64 位长度滑块，小写 / 大写 / 数字 / 特殊符号自由组合
- 自动保证每个已选字符集至少出现一次
- 可排除 `0 O 1 l I` 等易混淆字符
- 实时强度评分：估算熵、4 级强度条、预估离线破解时间
- 遮罩显示、一键复制、最近 5 条生成记录
- 快捷设置：高强度 20 位、易输入 16 位、数字 PIN 6 位、仅字母 12 位
- 字符设置保存在本地；密码和最近记录只存在于当前页面内存

## UUID 生成器（`/uuid/`）

![UUID 生成器](uuid/preview.jpg)

- 支持 **UUID v4**（122 位随机）与 **UUID v7**（48 位时间戳 + 随机）
- 一次生成 1 / 5 / 10 / 25 / 100 个
- 输出格式：大写、连字符、花括号 `{}`、`urn:uuid:` 前缀
- 全部复制、单条复制、下载 `.txt`
- 格式切换只改变显示，不会重新生成 UUID
- UUID 设置保存在本地；生成列表只存在于当前页面内存

## Cron 表达式生成器（`/cron/`）

![Cron 表达式生成器](cron/preview.jpg)

可视化编辑 Crontab 表达式，实时校验并预览未来执行时间。

- 五字段与含秒六字段切换，切换时自动补齐 / 移除秒字段
- 「任意 / 步长 / 范围 / 指定值」可视化编辑每一字段
- 实时中文校验与自然语言规则描述
- 未来 5 / 10 / 20 / 50 次执行时间预览
- 常用 IANA 时区，按所选时区计算（包含夏令时）
- 复制表达式、复制分享链接、下载 `crontab.txt`
- 常用预设、深色 / 浅色主题、移动端适配

**语法提示**

```text
分钟 小时 日 月 星期 [命令]
0-59 0-23 1-31 1-12 0-7
```

- `*` 任意值，`1-5` 范围，`1,3,5` 枚举，`*/10` 步长。
- 星期中 `0` 和 `7` 都表示周日；本工具统一按 `0` 计算。
- 「日」和「星期」同时被限定（都不是 `*`）时，多数 cron 实现采用「或」关系，本工具的预览也遵循这一行为。
- 预览在浏览器本地计算，不会创建或执行真实任务。

## 共同说明

- 随机数来自 `crypto.getRandomValues`，密码使用拒绝采样避免取模偏差。
- 页面没有后端接口，生成过程不联网。
- 密码、UUID 和 Cron 表达式都不会写入 `localStorage`；只有字符 / 格式设置会保存。
- UUID 是标识符，不是密码或密钥；需要保存敏感信息时请使用密码管理器和两步验证。
- 三个工具共用 `cronstudio.theme` 主题设置。

## 本地运行

在项目目录执行：

```bash
python -m http.server 8123
```

然后访问：

- 主页：`http://127.0.0.1:8123/`
- 密码：`http://127.0.0.1:8123/password/`
- UUID：`http://127.0.0.1:8123/uuid/`
- Cron：`http://127.0.0.1:8123/cron/`

## 部署到 GitHub Pages

### 方式一：网页上传（无需安装 Git）

1. 在 GitHub 新建仓库，例如 `dev-tools`。
2. 在仓库页面点击 **Add file → Upload files**，按原目录结构上传：
   - `index.html`、`home.css`、`home.js`、`styles.css`
   - `password/` 整个文件夹
   - `uuid/` 整个文件夹
   - `cron/` 整个文件夹
   - `preview.jpg`、`README.md`、`LICENSE`
   - `.nojekyll`（隐藏文件；如果拖拽上传不了，可用 **Add file → Create new file** 新建同名空文件）
3. 提交到 `main` 分支。
4. 打开仓库 **Settings → Pages**：
   - **Source** 选择 `Deploy from a branch`
   - **Branch** 选择 `main`，目录 `/ (root)`
   - 保存。
5. 等待约 1 分钟，访问：
   - 主页：`https://<你的用户名>.github.io/<仓库名>/`
   - 密码：`https://<你的用户名>.github.io/<仓库名>/password/`
   - UUID：`https://<你的用户名>.github.io/<仓库名>/uuid/`
   - Cron：`https://<你的用户名>.github.io/<仓库名>/cron/`

> 所有工具页都依赖根目录的 `styles.css`，请保持上面的目录结构。

### 方式二：命令行

```bash
git init
git add .
git commit -m "feat: toolbox with password, uuid and cron"
git branch -M main
git remote add origin https://github.com/<你的用户名>/<仓库名>.git
git push -u origin main
```

推送后按照上面的 **Settings → Pages** 步骤开启即可。

## 配置

页头的 GitHub 按钮默认隐藏，填入仓库地址即可显示：

| 页面 | 配置文件 |
| --- | --- |
| 主页 | `home.js` |
| 密码 | `password/password.js` |
| UUID | `uuid/uuid.js` |
| Cron | `cron/app.js` |

```js
const GITHUB_URL = 'https://github.com/<你的用户名>/<仓库名>';
```

其他可调项：

| 位置 | 说明 |
| --- | --- |
| `password/password.js` → `POOLS` | 密码字符集 |
| `password/password.js` → `PRESETS` | 密码快捷设置 |
| `password/password.js` → `MIN_LENGTH` / `MAX_LENGTH` | 密码长度范围 |
| `uuid/uuid.js` → `COUNTS` | UUID 批量数量选项 |
| `uuid/uuid.js` → `DEFAULTS` | UUID 默认版本与格式 |
| `cron/app.js` → `DEFAULT_EXPR` | Cron 默认表达式 |
| `cron/app.js` → `PRESETS` | Cron 常用示例 |
| `cron/app.js` → `COMMON_TZ` | Cron 时区下拉列表 |

## 目录结构

```text
.
├── index.html              # 工具主页
├── home.css                # 主页样式
├── home.js                 # 主页主题 / GitHub 链接
├── styles.css              # 共用基础样式与主题
├── preview.jpg             # 主页预览图
├── password/
│   ├── index.html          # 密码生成器
│   ├── password.css
│   ├── password.js
│   └── preview.jpg
├── uuid/
│   ├── index.html          # UUID 生成器
│   ├── uuid.css
│   ├── uuid.js
│   └── preview.jpg
├── cron/
│   ├── index.html          # Cron 表达式生成器
│   ├── app.js
│   └── preview.jpg
├── .nojekyll
├── README.md
└── LICENSE
```

## 技术说明

- 原生 HTML / CSS / JavaScript，无第三方依赖。
- Cron 解析支持 `*`、数字、`a-b`、`a-b/n`、`*/n` 与逗号组合；不支持 Quartz 的 `L`、`W`、`#`。
- 密码生成使用 Web Crypto 的 `getRandomValues`，而非 `Math.random`。
- UUID v4 使用 122 位随机数；UUID v7 使用 48 位毫秒时间戳 + 随机数。
- 所有计算都在浏览器本地完成。

## License

[MIT](LICENSE) © Online Tools contributors
