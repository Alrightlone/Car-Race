# MISTLINE · 雾岭竞速

[在线开赛](https://alrightlone.github.io/Car-Race/)，或在本地双击 [index.html](../index.html) 离线运行。整个游戏都在这一个文件里，可以单独拷走。推荐开启硬件加速的新版 Chrome，触屏设备横屏体验更好。

![选车画面](../Preview/Web/Garage.jpg)

## 从第八位发车

全程 5.83 公里，经过维修区、湖畔斜拉桥、山口连续弯和下坡防护廊。车库中点击赛道名称或右上角设置，可选新手、标准、专业三个难度，以及一至三圈比赛。默认标准难度一圈，七名对手均由本机 AI 控制。

| 车款 | 最高时速 | 零百加速 | 驾驶特点 |
| --- | ---: | ---: | --- |
| Vesper GT | 314 km/h | 2.9 秒 | 均衡，适合熟悉尾流和出弯时机 |
| Strada RS | 300 km/h | 3.1 秒 | 抓地力最高，山路连续弯容易控制 |
| Apex R | 328 km/h | 2.7 秒 | 加速和极速占优，急弯要提前制动 |

表内是游戏中的平路无氮气设定。跟在对手身后可以借尾流加速、补充氮气。进入弯道前留意屏幕上方的方向与建议速度，提示变红时先制动。出弯后移到空位，再用氮气超车。排名栏的正数代表前车领先的米数，负数代表后车落后的米数。

| 操作 | 按键 |
| --- | --- |
| 选车、旋转、发车 | ← / → 或 1 / 2 / 3，鼠标拖动，Enter |
| 加速、制动 | W / S 或 ↑ / ↓ |
| 左右转向 | A / D 或 ← / → |
| 手刹漂移 | 转向时短按空格 |
| 氮气加速 | 按住 Shift |
| 跟车、车头、远景 | C 循环切换，按住 B 后视 |
| 回到赛道中间 | R |
| 暂停、重赛或返回选车 | Esc 或 P 打开菜单 |
| 声音、全屏 | M、F |

个人最佳按车型、圈数和难度分别记录在当前浏览器的本地存储。移动 HTML 文件、使用隐私模式或清空浏览器数据都可能影响记录。画面不流畅时可以在赛事设置中选择「流畅」，减少分辨率和实时光影开销。

[发车争位](../Preview/Web/Sprint.jpg) · [斜拉桥](../Preview/Web/Bridge.jpg) · [山路](../Preview/Web/Pass.jpg) · [防护廊](../Preview/Web/Gallery.jpg) · [模拟触屏](../Preview/Web/Touch.jpg)

## 工程和验证

车辆、路面、地形、植被与灯光在浏览器中实时绘制。高清模式包括车身动态反射、实时阴影、车灯辉光和随车速变化的边缘模糊。车库地面有平面反射。驾驶采用固定 120 Hz 的道路坐标模拟，有自动换挡和转向辅助。引擎、风噪、轮胎、碰撞和超车声使用 Web Audio 合成。

本作定位为单机街机竞速，范围限于一条环线。车辆共用基础车身结构，分别设计外形、轮毂、灯组和空气动力套件。远山使用实拍全景，部分植被使用透明贴片，碰撞简化为车辆和赛道边界间的接触。没有联网匹配、自由越野、完整底盘仿真或变形损伤。

在 Web 目录下可以重新构建。构建脚本读取现有工程的 Route.json 和 Valley.bytes，同时输出根目录的 index.html 和 docs/index.html。只有重新制作模型时才需要 Blender。

```sh
npm ci
npm run build
npm test
npm run check-ui
npm run check-lap
```

GitHub Pages 从 `main` 分支的 `/docs` 发布。修改游戏后，运行 `npm run build`，将源码和两个 HTML 文件一并提交并推送到 `main`，线上版本会随之更新。

后两项测试通过 Playwright 启动本机 Chrome。界面测试覆盖车辆选择、设置持久化、操作和模拟触屏。整圈测试在 1440 × 810 高清模式中使用 Vesper GT，全程按 W，以验证完整流程。每 2.5 秒统计一次浏览器帧回调频率，在这台 Apple M4 上各段平均约 60 FPS。测试采用无头 Chrome，详情见[实测记录](Chrome-lap.txt)。成绩取决于驾驶方式，帧率受设备、分辨率及后台负载影响。

## 制作文件和素材

- [Grid.blend](design/Grid.blend) 有三个可编辑的赛车集合。[cars.py](tools/cars.py) 由原工程的 Vesper 车模脚本扩展。在项目根目录执行 `blender -b --factory-startup --python-exit-code 1 -P Web/tools/cars.py` 可以重新生成 GLB 和 Blender 文件，运行前请备份手工修改。
- [scenery.py](tools/scenery.py) 从原项目的植被模型生成浏览器实例网格，使用 Blender 4.5 的 AgX 处理 [Poly Haven 的 Lago d’Isola](https://polyhaven.com/a/lago_disola) 4K HDR 全景。山景作者为 Andreas Mischok，使用 CC0 授权。
- 路面、草地和岩壁来自[原工程的 Poly Haven 材质库](../Art/Tools/materials.py)。树木和岩石的来源见[植被说明](../Art/NatureCredits.md)。浏览器版复制和压缩了所需贴图。
- Three.js 使用 MIT 许可，Barlow 与 Barlow Condensed 字体使用 SIL OFL 1.1 许可。许可正文包含在 HTML 内。
