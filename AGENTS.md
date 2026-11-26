# 《烬语者》发布约定

- 每次完成游戏代码、素材或内容的修改并通过验收后，从同一份工作目录同步现有 GPT Sites、GitHub 和 TapTap。用户明确要求仅本地调试时，等到确认发布再同步。
- 运行 `bash tools/package-taptap.sh`。它会运行 `npm test` 和 `npm run build`，再从 `dist/` 生成 TapTap H5 ZIP。发布前记录 `dist/index.html` 引用的 JS、CSS 文件名和 ZIP 的 SHA-256。素材授权与署名随包保留。
- GPT Sites 使用 `sites/emberspeaker-game/.openai/hosting.json` 中的现有站点，在公开地址部署成功后核对 JS、CSS。试玩入口为 `https://emberspeaker-game.lyman66880.chatgpt.site/`。
- GitHub 使用 `lyman86/emberspeaker-game`。基于远端最新 `main` 提交可公开的项目源码、测试和运行素材，保留现有提交历史和 Pages 工作流。等待 Actions 发布成功，然后核对 `https://lyman86.github.io/emberspeaker-game/` 上的 JS、CSS。发布目录、原始下载素材、临时文件和凭据留在本地。
- TapTap 使用游戏 `1097517`。核对线上包体，新版本上传到现有游戏并绑定发布草稿，沿用该游戏的横屏和分发设置。跟进提审和发布状态，记录包体版本号。相同版本已上线时复用现有包体。按实际状态区分已上传、待审核和已上线。
- 完成时分别报告三个渠道的实际状态。如果某个渠道等待平台审核，保留另外两个渠道的同步结果和当前审核状态。
