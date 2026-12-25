# DuoAgent

DuoAgent 是一款 Windows x64 桌面应用，把 Codex 和 Google Antigravity 接进同一段对话。工作时，GPT 可以在指定目录写代码，Gemini 提出创意和独立审核。切到群聊，两位可以轮流接话，你也可以随时插话。

[下载 Windows x64 版](https://github.com/Echoiok/DuoAgent/releases/latest) · [安装与登录](#下载与准备) · [找不到 agy.exe？](#第一次使用-gemini) · [从源码运行](#从源码运行)

**v0.3.2**　GPT 和 Gemini 都能按需搜索网页。输入框下方可切换[联网偏好](#网页搜索)，回复旁能查看搜索记录。下载完整源码后也可以直接双击 `启动 DuoAgent.cmd`。[查看更新记录](CHANGELOG.md)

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

从旧版升级时，请先保存未发送的草稿，结束当前任务并退出软件。将新 ZIP 完整解压到独立目录，运行其中的 `DuoAgent.exe`。同一 Windows 账户会沿用原来的本地记录和设置。若使用桌面快捷方式，请确认它指向新目录。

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

## 网页搜索

点输入框下方的地球按钮，工作和群聊共用一个选择，从下一次发起对话或任务时生效。可以在群里试试「@Gemini 请联网查 Python 3.13.2 的发布日期，给我官网链接」。

- **按需联网**　默认选项。需要新资料或明确要求查证时使用内置搜索，普通聊天可直接回答。
- **优先联网**　让首位接到新问题的成员优先搜索公开资料。后续接话按需查证。要求不要联网时优先尊重该要求。
- **关闭搜索**　禁用 Codex 的内置网页搜索，同时明确要求 Gemini 不搜索。反重力 CLI 的这项限制依靠对话指令。这个选项不能断开系统网络，使用模型仍需联网。

群聊、GPT 实现、Gemini 独立咨询和创意阶段可以检索公开资料。盲审和复审仍要求只看送审材料。搜索词会交给对应服务商处理，请勿在检索要求里放入密钥、私有链接或机密内容。

发言旁的「已搜索网页」表示客户端报告了搜索工具调用完成，鼠标悬停可看次数。若客户端报告失败，或要求查证却没有收到完成记录，会显示「搜索失败」或「未检测到搜索」。工具完成记录不能证明答案正确或整页已读。某些版本的 Gemini 只能拿到搜索摘要，遇到登录页或打不开的原文，可直接粘贴相关段落。点击回复中的 HTTPS 来源会先弹出地址确认。遇到 Gemini 返回的 Google 检索跳转链接，界面会注明「经 Google 跳转」。DuoAgent 不会自动访问它。

## 管理工作对话和群聊

左侧的「最近对话」和「归档」都能按标题或项目路径搜索。鼠标移到一行后点 `···`，也可以右键一行或用 Shift + F10 打开菜单。

- **重命名**　支持最多 60 个字。刚建的空白页签也能改名，第一次发送时会保留自定义标题。
- **归档**　会话移到「归档」中，记录和关联目录都保留。选中后可以只读查看，点「恢复对话」即可继续。正在运行的会话要先停止才能归档或删除。
- **删除**　确认名称后，删除这条对话在 DuoAgent 里的本地记录和草稿。此操作无法撤销，项目文件会保留。
- **草稿**　在应用内切换或暂时归档会保留未发送的输入。退出应用或重新加载窗口之前，请自行保存草稿。
- **长对话**　先显示最近 100 条消息，滚到顶部可以加载更早的记录。支持标题、列表、表格、引用和代码高亮。点击 HTTPS 链接会先显示完整地址，可取消、复制或用浏览器打开。消息里的外部图片不会自动加载。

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

- **双人协作**。GPT 先开始实现，Gemini 根据原始需求独立构思。软件会把可共享的建议送给 GPT。若它已经结束第一轮，会继续一轮评估建议。最终用新的 Gemini 会话盲审。可在协作选项中开启进度同步。在共享开启时，软件将 GPT 报告的文件名分批排入创意会话，最多三批。Gemini 回复后才会处理下一批，可能消耗额外额度。
- **独立盲审**。跳过前期创意，GPT 完成后再请 Gemini 检查。盲审看不到先前的评价和讨论。
- **仅 GPT**。单独开发，不把本轮材料传给 Gemini。
- **仅 Gemini**。咨询、看图或查公开资料，无需选项目目录。会提供近期相关的聊天背景、需求和本次附件。

盲审有「通过」「修改」「待确认」三种结果。只有明确要求修改才触发自动返工，默认最多 1 轮，可设为 0 到 3 轮。每次复审都新开会话。同一时间只允许一条对话运行。

### 补充指令和历史

- 在双人协作或独立盲审中，选择「共同补充」会把指令发给正在工作的成员，并纳入后续盲审。选择「仅 GPT」或「仅 Gemini」可限定原文接收人。含有单独补充的 Gemini 创意或返工意见不会自动转给 GPT。给 GPT 的指令仍可能通过项目改动体现出来，请留意文件共享范围。
- Gemini 的补充在当前回复后依次处理。界面会标明排队、处理中、已回复、未确认或已取消。补充只在当前阶段有效，创意队列不会进入新的盲审会话。
- 工作模式下，每位成员的后续对话背景限于自己可见的最近 12 条消息，最多 8,500 个字符。独立创意和盲审另起会话。群聊里的点名只决定回复者，消息依旧对全群可见。

### 如何核对盲审范围

点右上角的信息按钮查看最近一次任务。清单按文件标出差异、新文件、成品图、部分内容和未审原因。收到回复前会显示「选入」，中断时会标出结果未确认。没有成品、扫描未完成、材料有截断或脱敏，或已知有文件未审时，即使模型回复通过，软件也不会自动判定整项通过。

## 做视觉审核

要评价已有截图，选「仅 Gemini」并附上图片。双人协作和盲审里，手动附图属于参考，无法单独证明任务已完成。可以要求 GPT 在项目根目录保存 `duo-review-1.png` 等本轮预览图。实际能否自动截图取决于对应项目的运行环境和工具。软件不会自动录屏或操作 Roblox Studio。只审到代码时，模型无法证明游戏运行效果。

## 文件和隐私

- 发送会让相应供应商处理需求、上下文和附件。群聊中的消息表情也会进入相应的聊天上下文。模型调用会消耗各自的订阅额度。用量包含上下文等开销，不代表费用或剩余配额。
- GPT 使用项目写入沙箱。DuoAgent 不自动放行请求的额外权限。Gemini 在独立临时工作目录运行，审核时不会取得项目目录作为工作区，额外工具授权请求会被拒绝。只转发公开的建议、任务状态、成品和审核反馈。
- 默认开启作品共享。DuoAgent 优先使用 Codex 报告成功的逐文件补丁、新文件和图片，也会考虑本轮更新的 `duo-review-*` 预览图。既有文件缺少差异时会标明未审。不会直接转发整个仓库的 Git 差异。关闭文件共享后，共同需求与手动附件仍会发送给对应成员。
- 「包括本轮其他文件变更」默认关闭。开启后会暂存最多 16 MiB 的任务前文本，用来比较脚本生成的改动，也可能纳入其他程序同时改动的文件。基线仅留在内存中。扫描最多检查 12,500 项，跳过部分构建、隐藏、依赖、符号链接和敏感文件。检测范围有限，无法保证剔除所有机密。涉密项目建议关闭共享。
- 每轮最多选择 80 份文本，单份上限 15,000 个字符，总计最多 42,000 个字符。超过预算按文件分配，保留片段首尾。参考图和成品图合计最多 5 张、14 MiB。清单最多列出 120 项。
- 本地记录、设置和个人头像保存在用户应用数据目录的 `DuoAgent\desk.json`。对话记录只保存手动附件的文件名。删除对话不会删项目文件，官方程序和供应商可能单独保留自己的记录。
- 默认沿用已登录的官方订阅和 CLI 模型，如果反重力默认型号不可用或不属于 Gemini，优先从当前会话列出的 Gemini 型号中选择。若找不到可确认的型号，会提示你更新列表或手动选择。也可以在设置中输入官方模型 ID。凭证由官方 CLI 管理。

## 连接与故障排查

如需排查，可打开「设置 → 设置审核与共享 → 在详情中显示客户端诊断」。默认关闭，从下一次任务或群聊开始生效。每条会话仅在内存中保留本次任务最近 12 条诊断分类，关闭开关或退出后清除。诊断不保存原始标准错误输出。聊天中可见的任务报错仍会随消息保存。

刚打开设置时，客户端会各自显示「正在检测」。登录状态、程序路径和模型列表会在当前窗口更新，不必关掉重开。Gemini 使用反重力的 `agy.exe`，会优先使用手动指定的路径，再查找常规安装目录和 PATH。若反重力 CLI 是从 Windows 的 Codex 应用中安装的，还会检查该应用的 LocalCache 目录。短暂找不到时会自动重试，切回窗口时也会复查失败的连接。若仍提示「未找到 agy.exe」，点击左侧的 Gemini 或个人头像，进入设置后重新检测或指定程序。已登录但读不到模型时，先在模型选择器里点「更新列表」。

在 PowerShell 中运行 `codex login status` 检查 GPT 登录，未登录时运行 `codex login` 并选择 ChatGPT。Gemini 连接步骤见[第一次使用 Gemini](#第一次使用-gemini)。如果出现 Windows 1385，代表相关命令的沙箱账户无法登录，请检查文件变更和实际运行结果。应用进程优先使用 MXC，兼容模式使用 Windows 非提权沙箱，不更改系统安全策略。无法执行的操作不会切换为无限制运行。

## 从源码运行

### Windows x64 双击启动

1. [下载完整源码 ZIP](https://github.com/Echoiok/DuoAgent/archive/refs/heads/main.zip) 并解压，或者用下面的命令拉取仓库。
2. 退出正在运行的 DuoAgent，打开源码根目录，双击 **[启动 DuoAgent.cmd](./启动%20DuoAgent.cmd)**。请保留旁边的 `app` 文件夹和 `package.json`。只下载启动脚本无法运行。
3. 首次运行会优先检查当前项目和本机缓存里的 Electron。若都不可用，就从 Electron 官方 GitHub 下载固定版本的 Windows x64 运行包，验证 SHA-256 后解压到 `%LOCALAPPDATA%\DuoAgent\Runtime`。之后直接加载当前目录的源码。更新代码后退出再双击即可。

```powershell
git clone https://github.com/Echoiok/DuoAgent.git
Set-Location DuoAgent
& ".\启动 DuoAgent.cmd"
```

无需安装 Node.js 或以管理员身份运行。脚本只准备 Electron，两位成员仍需各自的官方 CLI 和登录，详见[下载与准备](#下载与准备)。如果电脑不能从 GitHub 下载运行包，可把 [electron-v45.1.0-win32-x64.zip](https://github.com/electron/electron/releases/download/v45.1.0/electron-v45.1.0-win32-x64.zip) 原样放到启动脚本旁再运行，[官方校验文件](https://github.com/electron/electron/releases/download/v45.1.0/SHASUMS256.txt)可用于核对。遇到脚本限制可直接使用[免安装版](https://github.com/Echoiok/DuoAgent/releases/latest)。

### 开发与测试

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
| `npm run check-review` | 侧栏管理、归档与删除、长对话、增量消息和盲审范围 | 使用模拟客户端和独立数据目录 |
| `npm run check-web` | 搜索偏好、状态标记、来源确认和小窗口 | 使用模拟回复 |
| `npm run check-launcher` | 无 Node.js 的源码启动、校验失败、缓存复用 | 首次验证下载官方 Electron。可加 `-- --archive=本地运行包路径` |
| `node tools/web-ui.js --dist` | 免安装版两位成员各自搜索 Python 发布日期并返回官网来源 | 需要先打包，真实调用模型并消耗订阅额度 |
| `npm run check-ui` | 启动检测、模型列表、设置和窗口布局 | 需要两边已登录，不发送聊天消息 |
| `npm run probe` | 官方客户端连接和会话初始化 | 需要两边已登录 |
| `npm run verify`、`node tools/e2e.js` | 在临时目录验证开发和盲审，后者需先打包 | 真实调用模型，消耗订阅额度 |
| `node tools/debate.js`、`node tools/group.js --relay` | 真实群聊辩论和多条发言，后者需先打包 | 真实调用模型，消耗订阅额度 |
| `node tools/live.js` | 在临时工作目录验证 Codex 写文件 | 真实调用模型，消耗订阅额度 |
