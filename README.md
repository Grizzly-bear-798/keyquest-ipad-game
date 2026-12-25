# KEY//QUEST

KEY//QUEST 是一个适合 iPad 横屏使用的像素风飞行打字游戏。它使用原生 HTML、CSS 和 JavaScript，不需要构建步骤，支持蓝牙键盘输入、配音与音效、离线缓存、60 秒冲刺、无尽巡航和今日航线。

在线版本已经发布到 [GitHub Pages](https://grizzly-bear-798.github.io/keyquest-ipad-game/)。

## 本地运行

在项目目录执行：

```powershell
python -m http.server 4174 --bind 0.0.0.0
```

电脑上访问 `http://127.0.0.1:4174`。如果要在同一 Wi-Fi 下的 iPad 试用，把 `127.0.0.1` 换成电脑的局域网 IPv4 地址，例如 `http://192.168.1.20:4174`。

## 安装到 iPad 主屏幕

要获得稳定的离线 PWA 体验，建议先把这个文件夹部署到 HTTPS 静态托管服务，例如 GitHub Pages、Cloudflare Pages、Netlify 或 Vercel。部署后用 iPad 的 Safari 打开 HTTPS 地址。

1. 在 Safari 打开游戏网址。
2. 点击分享按钮。
3. 选择“添加到主屏幕”，确认名称并添加。
4. 在“设置 → 蓝牙”连接键盘，回到主屏幕打开 KEY//QUEST。

安装后游戏会缓存主要文件，之后可以在没有网络时继续游玩。首次使用配音或音效时，先点击一次“开始任务”即可让 Safari 允许声音播放。游戏本身不会在页面上显示虚拟键盘，输入来自已连接的实体蓝牙键盘。

## 文件说明

- `index.html` 页面结构和安装说明弹层
- `styles.css` 像素风视觉与 iPad 响应式布局
- `app.js` 游戏状态、计分、键盘输入、语音和音效
- `manifest.webmanifest` 主屏幕安装配置
- `sw.js` 离线缓存
- `icon.svg` 主屏幕图标
