# 前端维护
任何新增或修改前端页面前必须先读本项目 DESIGN.md 并使用 frontend-design-review。改前与改后分别运行 python tools/review.py --url <地址> --expect <业务选择器> --out <仓库外目录>，安装 playwright 并使用 Edge 或 --channel chromium。单独静态检查用 python tools/review.py。按业务状态补充交互，逐图检查并直接修复后重跑，记录未测项。部署前核对备份。内嵌样式需同步更新 NUC:start 与 NUC:end 之间的内容。
