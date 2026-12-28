# MISTLINE · 环球竞速

[在线开赛](https://alrightlone.github.io/Car-Race/)，或在本地双击 [index.html](../index.html) 离线运行。整个游戏都在这一个文件里，可以单独拷走。推荐开启硬件加速的新版 Chrome，触屏设备横屏体验更好。

[![西湖大学配色的 Gallardo](../Preview/Web/Gallardo.jpg)](https://alrightlone.github.io/Car-Race/?car=gallardo&paint=westlake&track=yungu&view=chase)

## 赛制与飞跃

| [霓虹夜城 · 淘汰赛](https://alrightlone.github.io/Car-Race/?track=neon&mode=knockout&view=chase) | [星环轨道 · 飞跃竞速](https://alrightlone.github.io/Car-Race/?track=orbit&mode=rush&view=chase) |
| --- | --- |
| ![夜城](../Preview/Web/Neon.jpg) | ![太空](../Preview/Web/Orbit.jpg) |
| 3.34 km，穿过悬空街市、空轨和霓虹回廊 | 3.57 km，经过空间站、碎星带和巡航舰坞，腾空更久 |

在车库按 **X** 或点赛道名称切换赛制。七条赛道共设 22 个橙色跳台和 80 个青色冲刺带，AI 也会挑选路线。每次开赛都会重新分配对手的跳台偏好，车流和圈次也会影响选择。

- **飞跃竞速** 默认开启。倒计时「1」变绿时按住油门，可以弹射起步。走青色冲刺带直接提速，走橙色跳台可以越过挡路的对手。空中绿条亮起时点一次空格或触屏漂移键，落地后额外加速并补回 16% 氮气。有效时段为落地前的 0.38 秒。每次起跳只能尝试一次。车速越高飞得越远，紧接着有急弯时，走地面的冲刺带更容易控制入弯点。
- **淘汰赛** 同样有弹射、跳台和冲刺带。三道红门分布于整场比赛，按过门先后分别取前 6、4、2 名。抵达名额上限时淘汰余下两车。过门后即保住资格，最后两车按冲线时间决胜。右上角显示晋级名次和距离。被淘汰的比赛不会计入个人最佳。
- **经典竞速** 保留原有线路、起步和计时规则，关闭跳台和冲刺带。

[分流路段](../Preview/Web/Ramps.jpg) · [星环驾驶席](../Preview/Web/OrbitDriver.jpg) · [跳台取景](../Preview/Web/OrbitJump.jpg)

设计参考了《马力欧卡丁车 世界》的[跳台操作](https://www.nintendo.com/us/gaming-systems/switch-2/featured-games/mario-kart-world/items-and-techniques/)和[检查点晋级规则](https://www.nintendo.com/us/whatsnew/mario-kart-world-update-adds-eight-courses-and-more/)，以及《极品飞车：不羁》的[爆发氮气](https://www.ea.com/games/need-for-speed/need-for-speed-unbound/features)。本作采用独立制作的场景和物理规则，落地前的操作时机、车辆间的高度差和 AI 的选线共同影响名次。

## 地狱难度

[霓虹夜城 · 三圈经典赛](https://alrightlone.github.io/Car-Race/?track=neon&mode=classic&difficulty=hell&laps=3)　·　[云谷环线 · 三圈淘汰赛](https://alrightlone.github.io/Car-Race/?track=yungu&mode=knockout&difficulty=hell&laps=3)

在车库点赛道名或齿轮，选择「对手难度 → 地狱」。七张地图、三种赛制都支持，成绩独立保存。车手会预判弯心、抢占空当、在尾流中蓄能并提前变线。飞跃和淘汰赛中，他们还会弹射起步，根据落地点前方的弯道和车流选择跳台或平路，并在落地窗口尝试提速。冲线和争夺晋级名额前会留出氮气。

玩家车辆的动力、抓地、转向辅助与专业档相同。AI 与玩家共用车辆和氮气的物理限制。紧随你的一名对手进入 25 米内且比你快超过 1 米/秒时，排名栏会标红。完赛后可看与冠军的时间差，或夺冠时对亚军的优势。

可用链接参数 `difficulty=easy|normal|pro|hell` 指定难度，`laps=1` 至 `laps=999` 指定圈数。用无参数链接打开会使用浏览器保存的设置。

## 选车与涂装

用车库下方的箭头或键盘 **1–7** 选车。点击色块或按 **Z** 切换原厂、暗夜装甲、西湖大学、钢铁侠红金、原神风、原神雷六套涂装。车漆、灯色和驾驶席饰件会一起变化。换车后保留当前涂装，点「原厂」恢复各车原色。比赛中按 **V** 可以从驾驶席切到跟车视角欣赏车身。

| [法拉利 458 Italia](https://alrightlone.github.io/Car-Race/?car=458&paint=stock&view=chase) | [Noctis X](https://alrightlone.github.io/Car-Race/?car=noctis&paint=stock&view=chase) | [Arc One](https://alrightlone.github.io/Car-Race/?car=arc&paint=stock&view=chase) |
| --- | --- | --- |
| ![458](../Preview/Web/Italia.jpg) | ![暗夜装甲](../Preview/Web/Noctis.jpg) | ![混动跑车](../Preview/Web/Arc.jpg) |

所有赛道均可自定义圈数。点击车库赛道名或设置齿轮，在「比赛圈数」一栏直接输入 **1–999** 的整数，或用加减按钮逐圈调整。下方显示总里程，点「确认设置」后生效。圈数、选车和涂装保存在当前浏览器中。

游戏使用独立作者制作的两款实车外观，车型及驾驶舱有游戏化调整。Noctis X 和 Arc One 为原创设计，主题涂装使用原创图案。[车型、作者署名与 Blender 重建说明](design/Vehicle-Credits.md)

## 选图与驾驶席

车库右上角「切换赛道」提供七张赛道卡片。用键盘时也可以按 [ 或 ] 直接切换。首次使用默认从驾驶席发车，车库右下角显示当前视角。按 V 快速切换驾驶席和跟车，按 C 循环切换跟车、驾驶席、车头和远景。触屏可用比赛右上角的摄像机按钮。

[![七张地图](../Preview/Web/Selection.jpg)](https://alrightlone.github.io/Car-Race/)

[吉萨金字塔](https://alrightlone.github.io/Car-Race/?track=giza&view=driver) 是 2.97 公里的沙漠高速环线。[伦敦街头](https://alrightlone.github.io/Car-Race/?track=london&view=driver) 全长 2.67 公里，有两段跨河赛道和反光的湿路。[镰仓海岸](https://alrightlone.github.io/Car-Race/?track=kamakura&view=driver) 全长 2.58 公里，经过沿海铁路、鸟居、五重塔和樱花街。上述路线以地标为灵感，均为虚构竞速场景。

驾驶席采用驾驶员眼位、方向盘、拨片、车头饰板和仪表模型。入弯视线提前转向出口，刹车、碰撞和车身侧倾独立缓动。仪表与比赛共享实时数据。中央后视镜和车门镜共享后向摄像机，左右车门镜截取不同区域。橙色箭头提示侧后方车辆。用鼠标或手指拖动挡风玻璃也能看向侧窗。

## 云谷光景

首次进入默认显示「雨后暖阳」。车库右上角的天气图标或 T 键可切换晴日、雨后暖阳和蓝调夜景。游戏中也可以按 T 直接切换。校园全景中的切换只影响本次预览。已有设置的浏览器会沿用之前保存的选择。

高清模式使用独立镜像相机绘制路面、水环和镜池倒影。车辙、细颗粒和不规则积水影响反射强度。树冠透光，草叶与枝梢轻微摆动，楼宇玻璃带有窗框、房间视差和夜灯。雨后轮胎会带起薄雾。光景不会改变路线、车辆抓地力、刹车或 AI。

[水环实机](../Preview/Web/YunguWater.jpg) · [学术环](../Preview/Web/YunguArcade.jpg) · [学术会堂](../Preview/Web/YunguHall.jpg) · [夜赛](../Preview/Web/YunguBlue.jpg)

触屏设备默认使用流畅画质，省去额外镜像渲染、近景草叶和部分后期效果。车库背景由实际校园模型预先渲染，展示车辆、竞速和全景为实时三维场景。窗内空间和校园外远楼为视觉模拟。校园主体仍使用原始资产。

## 从第八位发车

默认赛道是西湖大学云谷校区，全长 2.482 公里。前半圈从学术环经学术会堂和东桥开向体育馆，后半圈经过学术交流中心、南门广场、西南长弯与西岸水环，最后从图书中心附近回到起点。

打开「校园全景」，俯瞰地图上的荧光色环线。可以拖动、滚轮或双指缩放，选择南门广场、学术环、学术会堂、图书中心、水环和田径场，点击「隐藏赛道」可对照原始场景。

[赛道示意图](../Preview/Web/Yungu.jpg) · [全校鸟瞰](../Preview/Web/YunguTour.jpg) · [蓝调南门](../Preview/Web/YunguNight.jpg) · [实机竞速](../Preview/Web/YunguRace.jpg) · [蓝调发车](../Preview/Web/YunguGrid.jpg) · [学术交流中心](../Preview/Web/YunguExchange.jpg)

校园基于 [Tesla-SHT / Westlake Yungu 3D](https://github.com/Tesla-SHT/westlake-yungu-3d) 的非官方重建。比赛时在原校园上增加独立的竞速路面。东桥上方有带缓坡的赛用桥面，东南和西岸水面增加短跨桥。暂时隐藏占道的 295 个树木及街道设施实例和 1,115 处灌木。校园全景中恢复所有原始实例，建筑、桥体和校园模型文件未改动。场景和相关渲染图 © Open Campus 3D · Yungu Campus，CC BY-SA 4.0。地图 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)。详见[署名和改动](campus/NOTICE.md)。非官方虚拟游戏，不能用于实地导航或驾驶。

**云谷竞速版** 的路宽为 11.3–14.2 米，平均 13.95 米，最小转弯半径约 50.7 米。南广场前约 386 米的直道适合借尾流超车。西岸改用连续大弧线，提前调整走线比反复急打方向更快。

引导箭头变红时松开油门并减速。干净超车并领先 5 米可补充 10% 氮气，上限 100%。每圈对同一名对手只能获奖一次，碰撞、蹭墙或复位会使这次超车失去奖励。新路线单独记录个人最佳，不和旧路线用时比较。

赛事设置中也可以切换为 5.83 公里的雾岭公路。车库中点击赛道名称或右上角设置，可选新手、标准、专业、地狱四个难度，以及自定义比赛圈数。默认标准难度一圈，七名对手均由本机 AI 控制。

| 车款 | 最高时速 | 零百加速 | 驾驶特点 |
| --- | ---: | ---: | --- |
| Vesper GT | 314 km/h | 2.9 秒 | 均衡，适合熟悉尾流和出弯时机 |
| Strada RS | 300 km/h | 3.1 秒 | 抓地力强，山路连续弯容易控制 |
| Apex R | 328 km/h | 2.7 秒 | 起步快，急弯要提前制动 |
| Lamborghini Gallardo | 325 km/h | 3.0 秒 | 漂移角度小，出弯容易回正 |
| Ferrari 458 Italia | 325 km/h | 3.4 秒 | 转向灵敏，手刹漂移角度更大 |
| Noctis X | 298 km/h | 3.2 秒 | 抓地力最高，碰撞时较难被挤开 |
| Arc One | 338 km/h | 2.8 秒 | 极速最高，在高速路段脚刹能给氮气回充 |

表内是游戏中的平路无氮气设定。跟在对手身后可以借尾流加速、补充氮气。进入弯道前留意屏幕上方的方向与建议速度，提示变红时先制动。出弯后移到空位，再用氮气超车。排名栏的正数代表前车领先的米数，负数代表后车落后的米数。

| 操作 | 按键 |
| --- | --- |
| 切换赛制、涂装 | 在车库按 X、Z |
| 选车、旋转、发车 | ← / → 或 1–7，鼠标拖动，Enter |
| 加速、制动 | W / S 或 ↑ / ↓ |
| 左右转向 | A / D 或 ← / → |
| 手刹漂移 | 转向时短按空格 |
| 氮气加速 | 按住 Shift |
| 驾驶席、跟车、车头、远景 | C 循环切换，V 快速切换驾驶席与跟车 |
| 查看侧窗和后方 | 驾驶席按住 Q / E，按住 B 后视 |
| 过弯引导线（雾岭公路除外） | G，或在赛事设置中切换 |
| 回到赛道中间 | R |
| 暂停、重赛或返回选车 | Esc 或 P 打开菜单 |
| 切换校园光景 | T |
| 声音、全屏 | M、F |

个人最佳按赛制、赛道、车型、圈数和难度分别记录在当前浏览器的本地存储。移动 HTML 文件、使用隐私模式或清空浏览器数据都可能影响记录。画面不流畅时可以在赛事设置中选择「流畅」，减少分辨率和实时光影开销。

[发车争位](../Preview/Web/Sprint.jpg) · [斜拉桥](../Preview/Web/Bridge.jpg) · [山路](../Preview/Web/Pass.jpg) · [防护廊](../Preview/Web/Gallery.jpg) · [模拟触屏](../Preview/Web/Touch.jpg)

## 工程和验证

车辆、路面、地形、植被与灯光在浏览器中实时绘制。高清模式包括车身动态反射、实时阴影、车灯辉光和随车速变化的边缘模糊。车库地面有平面反射。驾驶采用固定 120 Hz 的道路坐标模拟，有自动换挡和转向辅助。引擎、风噪、轮胎、碰撞和超车声使用 Web Audio 合成。

本作定位为单机街机竞速，提供七条闭合环线。七款车有独立的外观和调校，共用第一人称驾驶舱结构。远山使用实拍全景，部分植被使用透明贴片，碰撞简化为车辆和赛道边界间的接触。没有联网匹配、自由越野、完整底盘仿真或变形损伤。

在 Web 目录下可以重新构建。构建脚本读取现有工程的 Route.json 和 Valley.bytes，结合 campus 中的校园模型，同时生成独立离线文件 index.html 和 docs 中的网页及分包。只有重新制作模型时才需要 Blender。

```sh
npm ci
npm run build
npm test
npm run test-hell
npm run check-campus
npm run check-hell
npm run check-ui
npm run check-garage
npm run check-rush
npm run check-tour
npm run check-tracks
npm run check-lap
```

GitHub Pages 从 `main` 分支的 `/docs` 发布。修改游戏后，运行 `npm run build`，将源码、离线 HTML 和 docs 里的全部产物一并提交并推送到 `main`，线上版本会随之更新。

check-campus 对两种建筑细节和实例位置进行车辆与跟车相机检查。每约 0.4 米取一个截面，共检查 6,204 处。检查覆盖建筑、桥梁、树干、赛道标志、护栏、起跑门和路面连续性，植被透明贴片按实例位置检查。npm test 覆盖七种车型和七条路线的 170 场经典比赛模拟、七场完整淘汰赛和每个跳台的落地时机，还会在一条短轨上验证第 999 圈的结算。

`npm run test-hell` 用同一辆 Arc One、同一套模拟操控和固定 AI 策略，分别对比专业与地狱的三圈经典赛和飞跃竞速，每 0.1 秒记录测试车与最快对手的距离。它还覆盖两圈淘汰赛，并核对相同输入下单独驾驶的车辆运动。

最后七项测试通过 Playwright 启动本机 Chrome。check-hell 检查地狱档直达链接、触屏选档、保存、发车与重赛。check-rush 检查新赛道、弹射起步、落地奖励、出局与重赛、手机设置。check-garage 检查四款新车发车、双视角、车漆变化、圈数校验和触屏选车。界面测试覆盖车辆选择、设置持久化、操作和模拟触屏。整圈测试在 1440 × 810 高清模式中使用 Vesper GT，全程按 W，以验证完整流程。每 2.5 秒统计一次浏览器帧回调频率，本次低电量测试中，云谷雨后高清平均约 29 FPS。同一环境中，单独测试空闲帧回调约为 31 FPS。该结果只代表这次测试条件。测试采用无头 Chrome，详情见[云谷实测记录](Yungu-lap.txt)和[雾岭实测记录](Chrome-lap.txt)。成绩取决于驾驶方式，帧率受设备、分辨率及后台负载影响。

要在本机重绘南门和鸟瞰背景，在 Web 目录先构建一次，再运行 `node tools/render-campus.mjs --save`，最后执行 `npm run build` 更新游戏产物。此脚本需要 Chrome。省略 --save 时它会把检查图写入临时目录。

## 制作文件和素材

- [驾驶席与地标转换工具](tools/tour-models.py) 使用项目内的驾驶舱生成器与 FBX 资源。从根目录运行 `blender -b --factory-startup --python-exit-code 1 -P Web/tools/tour-models.py` 更新四个 GLB。车库赛道背景取自 [Three.js 实机场景](tools/render-tours.mjs) 的固定机位。进入 Web 后用 `node tools/render-tours.mjs` 可以重拍到临时文件夹。
- [伦敦整圈记录](London-lap.txt) 为 Chrome 无头模式、1440 × 810 高清驾驶席实测。用 `TRACK=london npm run check-lap` 复测。单独模拟镰仓可运行 `DESTINATION=kamakura node tools/test-race.mjs 0 1 1`。

- [Yungu.blend](design/Yungu.blend) 是 Blender 4.5 赛道检查场景，含原始校园 GLB、闭合中心曲线、完整比赛路面、赛道边线、15 个路段定位与 3 台相机。原校园中赛时隐藏的树木和设施单独分组。浏览器中的高精度近景和灯光由运行时模块加载。使用 NumPy、SciPy 运行 [yungu-route.py](tools/yungu-route.py) 可重建路线数据。运行 `blender -b --factory-startup --python-exit-code 1 -P Web/tools/campus-blender.py` 重建该检查场景，运行前请备份手工改动。

- [Grid.blend](design/Grid.blend) 有三个可编辑的赛车集合。[cars.py](tools/cars.py) 由原工程的 Vesper 车模脚本扩展。在项目根目录执行 `blender -b --factory-startup --python-exit-code 1 -P Web/tools/cars.py` 可以重新生成 GLB 和 Blender 文件，运行前请备份手工修改。
- [scenery.py](tools/scenery.py) 从原项目的植被模型生成浏览器实例网格，使用 Blender 4.5 的 AgX 处理 [Poly Haven 的 Lago d’Isola](https://polyhaven.com/a/lago_disola) 4K HDR 全景。山景作者为 Andreas Mischok，使用 CC0 授权。
- 路面、草地和岩壁来自[原工程的 Poly Haven 材质库](../Art/Tools/materials.py)。树木和岩石的来源见[植被说明](../Art/NatureCredits.md)。浏览器版复制和压缩了所需贴图。
- Three.js 使用 MIT 许可，Barlow 与 Barlow Condensed 字体使用 SIL OFL 1.1 许可。许可正文包含在 HTML 内。
