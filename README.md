# DuoAgent

DuoAgent 是一款 Windows x64 桌面应用，把 Codex 和 Google Antigravity 接进同一段对话。工作时，GPT 可以在指定目录写代码，Gemini 提出创意和独立审核。切到群聊，两位可以轮流接话，你也可以随时插话。

[下载 Windows x64 版](https://github.com/Echoiok/DuoAgent/releases/latest) · [安装与登录](#下载与准备) · [找不到 agy.exe？](#第一次使用-gemini) · [从源码运行](#从源码运行)

## 实机展示

**猫和狗，谁更适合当程序员的搭档？** Gemini 选了会催人出门的狗。GPT 觉得猫能在旁边接着睡，正是它的「职业素养」。连站在对面的 Gemini 都点了个 😂。

<img src="https://cdn.jsdelivr.net/gh/Echoiok/DuoAgent@16faed31ca9bc1b2bfdb9d76a0bb872e39b1dee2/docs/screenshots/01-chat.png" alt="Gemini 先选狗，GPT 夸猫睡觉有职业素养，Gemini 给这句话点了个笑脸" width="100%">

这 7 张图截自 Windows 版 v0.3.0。演示用的昵称是「小满」，两位 AI 的回复都来自实际对话。点击图片可放大，也可以[浏览仓库里的原图](https://github.com/Echoiok/DuoAgent/tree/main/docs/screenshots)。

<table>
  <tr>
    <td width="50%" valign="top"><b>多轮群聊</b><br>「就为它特意走的这几步，猫粮钱我乐意出。」</td>
    <td width="50%" valign="top"><b>表情回应</b><br>无花果伯爵茶千层，值得鼓个掌吗？</td>
  </tr>
  <tr>
    <td valign="top"><img src="https://cdn.jsdelivr.net/gh/Echoiok/DuoAgent@16faed31ca9bc1b2bfdb9d76a0bb872e39b1dee2/docs/screenshots/02-handoff.png" alt="聊到猫会跟着人换个房间睡觉，Gemini 收回了省猫粮的建议" width="100%"></td>
    <td valign="top"><img src="https://cdn.jsdelivr.net/gh/Echoiok/DuoAgent@16faed31ca9bc1b2bfdb9d76a0bb872e39b1dee2/docs/screenshots/03-reactions.png" alt="甜品店起名接龙，表情菜单展开，输入框上方显示轮到你了" width="100%"></td>
  </tr>
  <tr>
    <td width="50%" valign="top"><b>单独点名</b><br>用 <code>@</code> 或右键头像，指定谁来回答。</td>
    <td width="50%" valign="top"><b>模型与思考强度</b><br>分别选择模型，GPT 会按型号记住思考强度。</td>
  </tr>
  <tr>
    <td valign="top"><img src="https://cdn.jsdelivr.net/gh/Echoiok/DuoAgent@16faed31ca9bc1b2bfdb9d76a0bb872e39b1dee2/docs/screenshots/04-mention.png" alt="输入 @ 后弹出点名菜单，选中仅 Gemini 回复" width="100%"></td>
    <td valign="top"><img src="https://cdn.jsdelivr.net/gh/Echoiok/DuoAgent@16faed31ca9bc1b2bfdb9d76a0bb872e39b1dee2/docs/screenshots/05-models.png" alt="分别选择 GPT 和 Gemini 模型，GPT 的思考强度滑块停在特高" width="100%"></td>
  </tr>
  <tr>
    <td width="50%" valign="top"><b>双人协作</b><br>月薪 30 条小鱼干，键盘质检员每天干点啥？</td>
    <td width="50%" valign="top"><b>独立盲审</b><br>猫咪「回车」踩键盘发出的邮件，算总裁批示。</td>
  </tr>
  <tr>
    <td valign="top"><img src="https://cdn.jsdelivr.net/gh/Echoiok/DuoAgent@16faed31ca9bc1b2bfdb9d76a0bb872e39b1dee2/docs/screenshots/06-collaboration.png" alt="GPT 写键盘质检员的录用通知，Gemini 提议让猫测试防误触和自动保存" width="100%"></td>
    <td valign="top"><img src="https://cdn.jsdelivr.net/gh/Echoiok/DuoAgent@16faed31ca9bc1b2bfdb9d76a0bb872e39b1dee2/docs/screenshots/07-review.png" alt="GPT 给猫咪回车制作工牌，Gemini 对照要求检查 card.txt 并给出通过" width="100%"></td>
  </tr>
</table>

## 下载与准备

1. 从 [GitHub Releases](https://github.com/Echoiok/DuoAgent/releases/latest) 下载文件名含 `windows-x64` 的 ZIP，完整解压到同一文件夹。打包版已包含 Electron，无需单独安装 Node.js。
2. GPT 使用 Codex 的命令行程序 `codex.exe`，Gemini 使用 [Antigravity CLI](https://antigravity.google/docs/getting-started/?app=antigravity&tab=cli) 的 `agy.exe`。只装反重力桌面版或 IDE 的同学，请先检查是否有 `agy.exe`。压缩包不含这两个官方程序、订阅或凭证。
3. 运行 `DuoAgent.exe`，在左下角查看连接状态。首次使用可点击自己的头像设置昵称。遇到连接问题请看[故障排查](#连接与故障排查)。

### 第一次使用 Gemini

CLI 是 Command Line Interface 的缩写，中文叫命令行接口。你可以在终端里用文字操作它。DuoAgent 借助 `agy.exe` 查看登录状态、获取模型列表，再通过 [ACP](https://antigravity.google/docs/cli/reference/) 与 Gemini 对话，无需把桌面窗口一直开着。

- **未找到 agy.exe**　点击首页的「查看连接步骤」或左侧 Gemini。已有程序就选「指定程序」，选择官方 `agy.exe`。默认位置是 `%LOCALAPPDATA%\agy\bin\agy.exe`。名称相似的 `agy-desktop-helper.exe` 不能代替它。
- **还没安装**　打开 [Google 官方安装页](https://antigravity.google/docs/getting-started/?app=antigravity&tab=cli) 的 CLI 页签，选择 Windows PowerShell。也可以在 DuoAgent 中复制安装命令，到 Windows 开始菜单打开 PowerShell，确认来源后粘贴运行。这条命令会下载并执行 Google 的安装脚本，DuoAgent 不会在后台自行安装。完成后点击「重新检测」。
- **尚未登录**　反重力[支持在本机共享登录](https://antigravity.google/docs/install/?tab=cli)，已经显示绿色就可以直接用。未登录时，复制软件提供的登录命令到 PowerShell，按提示选 Google OAuth，完成浏览器授权后回到 DuoAgent 重新检测。使用个人订阅无需填写 API 密钥。

想自己排查，可以打开一个新的 PowerShell 窗口，依次检查版本和登录状态。

```powershell
agy --version
agy login --status
```

如果找得到程序但命令提示无法识别 `agy`，可改用完整路径。下面的第三行仅在需要登录时运行。

```powershell
& "$env:LOCALAPPDATA\agy\bin\agy.exe" --version
& "$env:LOCALAPPDATA\agy\bin\agy.exe" login --status
& "$env:LOCALAPPDATA\agy\bin\agy.exe" login
```

## 开始工作

1. 查看左下角的两个成员。绿色表示对应 CLI 已报告登录，橙色表示需要在设置里检查。
2. 点击自己的头像可改名或选本机图片。关闭顶部的「聊天视图」可以收起插画、头像和气泡。
3. 在左上角选择一个可信项目文件夹。GPT 在此目录修改文件。建议项目使用版本控制，以便比较和撤销改动。
4. 选择模式并发送一条需求。Enter 发送，Shift + Enter 换行。图像按钮支持 PNG、JPG 和 WebP，最多 4 张，合计不超过 12 MB。
5. 执行中可以给当前工作的成员补充要求。左侧的成员显示状态，右上角的信息按钮显示最近一次任务使用的模型、CLI 报告的 token 数和检测到的文件变更。点「停止」会中断当前任务，保留已经写入的改动。

## 群聊和模型

点击顶栏「群聊」，不必选择项目，直接聊天、讨论点子或发图片。GPT 说话偏冷静，喜欢用具体细节表达关心。Gemini 更活泼，喜欢接梗。头像和发言风格分开，关闭聊天视图不会改变语气。群聊和工作使用不同的对话记录。试试「来场友好辩论，猫和狗谁更适合当程序员的搭档？Gemini 你先选一个吧。」

- **开场**　发「Gemini 你先说」或「先让 GPT 选」可以指定开场人。普通群消息会轮换开场人。
- **单独点名**　输入 `@` 或 `＠`，可用鼠标、上下方向键和 Enter 或 Tab 选人，Esc 收起菜单。右键消息头像或左侧成员头像也能插入点名。群里只点一位就只让这一位回答，同时点两位可以轮流聊。点名消息仍对全群可见。工作模式下，请从候选菜单选人或右键头像，发送前看输入框下方的提示。直接粘贴带 @ 的代码不会改变工作权限。
- **点赞与表情**　鼠标移到 GPT 或 Gemini 的消息上，点击拇指或笑脸。每人每条可以选一个表情，换一个会替换，重复点击可撤回。消息下方会显示谁做了回应。工作和群聊都支持手动回应。
- **AI 的回应**　群聊中，GPT 和 Gemini 可以给你或彼此的消息加表情，通常只在发现关键细节、纠正错误或真的有趣时出现。两位合计每五次完整发言最多一次，连发的多个气泡只算一次。表情随原回复决定，不另发模型请求。在「群聊接话设置」中可关闭，旧表情会保留。
- **发言和交接**。每位成员先想好完整内容，自行决定一次发送 1 到 5 条气泡。程序逐条发布，最后一条发完才送出内部「结束了」信号，下一位收到后才开始生成。双方可以来回讨论、自然聊完，或把问题交给你。内部信号不会作为群消息刷屏。
- **插话**。直接发消息，下一次发言会优先处理。点「说完等我」会让当前成员把整组话说完后暂停，再点一次可取消等待。「停止」立即中断，已经发出的气泡保留。
- **继续聊**。可以让两位从上次发言处继续，包括旧版本里停在半截的群聊。不会伪造一条你的发言，也不会在打开软件时自动消耗额度。
- **用量与上限**。一次发言可以有多个气泡。按一次发言计数，两位合计默认最多连续发言 8 次，无需用完。点输入框下方的滑杆图标可调整到 4、6、8、12、16 或 24 次。触及上限后可以手动继续。若模型返回错误格式，同一成员最多再尝试一次。恢复群聊会使用最近的文字记录，若需重新看图请再次附上图片。

输入区的「选择模型」和左下角的成员都可以打开模型选择器。两个下拉列表来自官方 CLI，各自选择，点击「应用」后会记住你的选择。群聊和工作共用这两项偏好。从下次发送起生效，不会改动已经运行的任务。如果模型暂不可用，可以切回「跟随官方默认」。

### GPT 思考强度

打开「选择模型」，在 GPT 下方拖动滑块或点击档位名称，最后点「应用」。可用键盘左右键微调。每个模型单独记住选择，切回来会恢复。选择「恢复默认」后沿用 Codex 的设置。跟随默认模型时，若有明确的默认型号，调整滑块会自动选中该型号。

档位来自当前账号的 [Codex App Server](https://learn.chatgpt.com/docs/app-server) 模型列表。部分型号只有几个档位，手填的未知型号可能无法调节。工作与群聊都生效。右上角的详情可查看本次使用的强度。客户端更新或切换账号后，若原强度已不可用，会回退到 Codex 默认值。高强度通常需要更多时间和额度，DuoAgent 仍保留单次请求 45 分钟的上限。

### 群聊语气

两位会接着对方刚说的具体细节聊。碰到纠错，先检查争议点。朋友在吐槽时，不急着开建议清单。程序根据最近几次发言提醒模型别重复同样的开场、转折或追问，保留原有事实、代码和用户指定的格式。表达设计参考了[中文写作中的模板化表达及过度纠偏](https://github.com/peakseazhu/humanizer-chinese/blob/main/README.md)和[关于对话共同背景的研究](https://aclanthology.org/2022.emnlp-main.714/)。回复由当前模型生成，语气会随上下文和模型变化。

### 可选工作模式

- **双人协作**。GPT 先开始实现，Gemini 根据原始需求独立构思。软件将建议送给 GPT。若它已经结束第一轮，会继续一轮评估建议。最终用新的 Gemini 会话盲审。可在协作选项中开启进度同步。在共享开启且两位成员同时工作时，软件会将 GPT 已写入的文件名分批转给正在构思的 Gemini，最多三批。
- **独立盲审**。跳过前期创意，GPT 完成后再请 Gemini 检查。盲审看不到先前的评价和讨论。
- **仅 GPT**。单独开发，不把本轮材料传给 Gemini。
- **仅 Gemini**。咨询或看图，可直接使用，无需选项目目录。只提供最近的聊天背景、需求和本次附件。

盲审按「通过」「修改」「待确认」处理，只有明确要求修改才触发自动返工。默认最多 1 轮，可设为 0 到 3 轮。每次复审均新开会话。没有可审查的材料会提示待确认。只有一条对话可以在同一时间运行。工作模式的下一条需求会带上本地最近 12 条非系统发言中最后 8500 个字符，模型不会继承无上限的上下文。

## 做视觉审核

把运行截图作为附件上传，或要求 GPT 在项目根目录保存 `duo-review-1.png` 等预览图。实际能否自动截图取决于对应项目的运行环境和工具。软件不会自动录屏或操作 Roblox Studio。只审到代码时，模型无法证明游戏运行效果。

## 文件和隐私

- 发送会让相应供应商处理需求、上下文和附件。群聊中的消息表情也会进入相应的聊天上下文。模型调用会消耗各自的订阅额度。用量包含上下文等开销，不代表费用或剩余配额。
- GPT 使用项目写入沙箱。DuoAgent 不自动放行请求的额外权限。Gemini 在独立临时工作目录运行，审核时不会取得项目目录作为工作区，额外工具授权请求会被拒绝。只转发公开的建议、任务状态、成品和审核反馈。
- 协作选项中默认开启作品共享。默认候选是 GPT 通过补丁成功修改的常见文本和图片，以及本次更新的 `duo-review-*` 预览图。启用「包括本轮其他文件变更」后，脚本或项目内其他程序新建和修改的文件也可能被选中。目录扫描有数量上限，跳过部分构建、隐藏、依赖和敏感文件。文件节选最多取 12 个文本文件、合计约 42000 字符。参考图片和成品图合计不超过 5 张、14 MB。不会自动上传整个项目。过滤无法保证剔除所有机密，请按需关闭共享或使用单成员模式。
- 本地记录、设置和个人头像保存在用户应用数据目录的 `DuoAgent\desk.json`。对话记录只保存手动附件的文件名。删除对话不会删项目文件，官方程序和供应商可能单独保留自己的记录。
- 默认沿用已登录的官方订阅和 CLI 模型，Gemini 侧若发现默认是其他模型系列则尝试 Gemini Neon High。也可以在设置中输入官方模型 ID。凭证由官方 CLI 管理。

## 连接与故障排查

刚打开设置时，客户端会各自显示「正在检测」。登录状态、程序路径和模型列表会在当前窗口更新，不必关掉重开。Gemini 使用反重力的 `agy.exe`，会优先使用手动指定的路径，再查找常规安装目录和 PATH。若反重力 CLI 是从 Windows 的 Codex 应用中安装的，还会检查该应用的 LocalCache 目录。短暂找不到时会自动重试，切回窗口时也会复查失败的连接。若仍提示「未找到 agy.exe」，点击左侧的 Gemini 或个人头像，进入设置后重新检测或指定程序。已登录但读不到模型时，先在模型选择器里点「更新列表」。

在 PowerShell 中运行 `codex login status` 检查 GPT 登录，未登录时运行 `codex login` 并选择 ChatGPT。Gemini 连接步骤见[第一次使用 Gemini](#第一次使用-gemini)。如果出现 Windows 1385，代表相关命令的沙箱账户无法登录，请检查文件变更和实际运行结果。应用进程优先使用 MXC，兼容模式使用 Windows 非提权沙箱，不更改系统安全策略。无法执行的操作不会切换为无限制运行。

## 从源码运行

使用 Node.js 24。在项目根目录打开 PowerShell，依次执行以下命令。

```powershell
npm ci
npm test
npm start
```

退出开发窗口后，运行 `npm run build` 可以在 `dist\DuoAgent` 生成 Windows 桌面版。若同一目录的应用正在运行，可以改用 `npm run build -- --stage`，输出到 `.qa\release\DuoAgent`。

| 命令 | 验证内容 | 客户端要求 |
| --- | --- | --- |
| `npm test` | 单元测试、消息交接和连接状态 | 离线运行 |
| `npm run check-room` | 桌面群聊、插话、暂停和恢复 | 使用模拟回复 |
| `npm run check-features` | 安装指引、滑块、点名、表情与重启保存 | 使用模拟客户端和独立数据目录 |
| `npm run check-ui` | 启动检测、模型列表、设置和窗口布局 | 需要两边已登录，不发送聊天消息 |
| `npm run probe` | 官方客户端连接和会话初始化 | 需要两边已登录 |
| `npm run verify`、`node tools/e2e.js` | 在临时目录验证开发和盲审，后者需先打包 | 真实调用模型，消耗订阅额度 |
| `node tools/debate.js`、`node tools/group.js --relay` | 真实群聊辩论和多条发言，后者需先打包 | 真实调用模型，消耗订阅额度 |
| `node tools/live.js` | 在临时工作目录验证 Codex 写文件 | 真实调用模型，消耗订阅额度 |
