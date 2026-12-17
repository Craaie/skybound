# SKYBOUND · 翼装飞行

**[▶ 在线试玩](https://craaie.github.io/skybound/)**　·　桌面浏览器 / 键盘 / WebGL 2

在海拔 1,280 米的起飞台出发，沿 3.24 公里的峡谷航线穿过岩拱和山洞。第一阶段只有一条连续航线，适合用桌面键盘游玩。

![起飞画面](preview/skybound.png)

## 离线游玩

把 [单文件游戏](https://github.com/Craaie/skybound/raw/refs/heads/main/docs/index.html) 保存为 `SKYBOUND.html`，用桌面浏览器直接打开。仓库中的 `docs/index.html` 也能单独复制使用。

## 本地开发

使用 Node.js 22.14 或更高版本和支持 WebGL 2 的桌面浏览器。建议启用图形加速。

```sh
npm ci
npm run dev
```

打开终端打印的本机地址，通常是 [127.0.0.1:5173](http://127.0.0.1:5173/)。已安装依赖的工作区可以直接执行 `npm run dev`。点击「开始飞行」、按回车或按任一飞行键出发。

| 按键 | 动作 |
| --- | --- |
| W | 俯冲提速 |
| S | 拉起爬升，消耗空速 |
| A / D | 向左或向右压翼转弯，松开后回正 |
| Space | 短时加速，橙色能量条回满后可再次使用 |
| R | 回到起飞点 |
| Esc | 暂停或继续 |
| M | 切换风声音效 |

## 首次试飞

- 先松开方向键滑翔，观察第一座岩拱。接近 0.8 公里时向右转，提前对准第一个洞口。出洞后航线向左弯。
- 右下航图上，橙色箭头代表飞行员，虚线是谷道中心，蓝线是河流，白色短横线标出岩拱和山洞。航程按沿峡谷前进的距离计量。
- 左下显示空速和海拔。长按拉起会失速，适当俯冲可恢复空速。空间不足时优先回正，避免贴壁加速。
- 撞上地形、树木或水面会结束本次飞行。切换标签页或窗口时，游戏会自动暂停。

## 构建与验证

```sh
npm test
npm run build
npm run preview
```

测试覆盖滑翔、俯冲、拉起与失速恢复、倾斜转弯、加速冷却、撞击和全程通关。通关测试在真实地形网格上复现八次转向，只输入按键方向。同一条构建命令会生成通过 HTTP 服务打开的 `dist/index.html` 和单文件离线版 `dist/SKYBOUND.html`。

## 更新在线版本

在本地运行 `npm run build:pages`，确认测试通过，再将源码和更新后的 `docs/index.html` 一起提交到 `main`。GitHub Pages 的发布目录是 `/docs`。

## 实现

- `src/flight.js` 以 120 Hz 固定步长积分重力、升力和阻力，使用简化的翼装滑翔模型。
- `src/pilot.js` 用截面、衣片和关节构造飞行员，实时调整翼面弧度、膝部、肩臂和头部姿态。
- `src/route.js`、`src/terrain.js`、`src/geometry.js` 生成峡谷和碰撞网格。岩壁采用空间分格三角面检测，树冠使用简化碰撞体，近远松林使用不同精度的实例几何。
- `src/sky.js`、`src/sunlight.js`、`src/water.js` 负责程序化云雾、日光阴影、动态水面和瀑布。静态场景的日照深度在载入时计算一次。
- `src/main.js`、`src/hud.js`、`src/effects.js` 负责输入、游戏状态、第三人称镜头、仪表、气流和合成风声。

所有模型和游戏画面素材都在本地由程序生成。运行时无需模型下载、外部图片纹理、远程服务或 API 密钥。预览截图仅用于说明。

[飞越瀑布](preview/valley.png) · [穿越山洞](preview/tunnel.png) · [抵达终点](preview/finish.png)
