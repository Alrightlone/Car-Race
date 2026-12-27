# 云谷校区南门

![西湖大学南门的 Blender 正面检查图](Checks/Westlake.jpg)

从驾驶席看过去，最先入眼的是花坛中的浅灰校名石。再往里，白色门框向内收窄，露出玻璃连桥、两侧教学楼和远处的尖塔。模型依据云谷校区实景重建，校名用手绘笔画组成，末字保留实景牌匾中的繁体「學」。

## 实景参考

- [浙江大学建筑设计研究院与 HENN 的云谷校区一期项目介绍](https://www.gooood.cn/westlake-university-yungu-campus-phase-i-by-uad.htm)将南门标为校园主入口，说明了白麻石、学术环、环形水系和会堂柱廊的设计。建模时以[李逸拍摄的南门正面](https://oss.gooood.cn/uploads/2023/03/32-westlake-university-yungu-campus-phase-i-by-uad.jpg)核对门洞比例、梁底拼缝、岗亭和校名石。
- [潮新闻的云谷校区照片](https://tidenews.com.cn/news.html?id=3408536)展示了有花坛的布置。[入口照片](https://meizi-chao-pub.8531.cn/2039320022462758912_1280px.jpg?height=853&width=1280)中的粉紫花丛、黄绿灌木和外围草坪是本版景观的参照。
- [学术环实景](https://oss.gooood.cn/uploads/2023/03/21-westlake-university-yungu-campus-phase-i-by-uad.jpg)用于核对连续挑檐和倾斜玻璃带。[学术会堂实景](https://oss.gooood.cn/uploads/2023/03/29-westlake-university-yungu-campus-phase-i-by-uad.jpg)用于核对圆形屋面、采光顶和白色柱列。

## 赛道中的调整

校区模型占地 168 × 108 米，南门外框宽 46.8 米、高 12.61 米。这些是游戏中的尺寸。为了让玩家在车速较快时也能看清校名，石碑上的字略有放大，前排花丛略有降低。真实校园纵深很长，本版压缩了中轴距离，降低远处楼群，并把水环、弧形连廊和会堂移近路边。仅制作了校门、广场与主要建筑外景。

检查图使用 Blender Cycles，从校门中轴正面渲染。图中近处铺地延伸到模型边界外以便查看比例，游戏中该处连接道路。实际天气、树影与相机会随驾驶位置变化。

## 重新生成

[westlake.py](Tools/westlake.py) 调用同目录的 [landmarks.py](Tools/landmarks.py) 中的几何生成函数，并复用项目已有的 Oak.fbx。若要重建全部景点，请最后运行此脚本，以保留新版校园。

```sh
blender -b --factory-startup --python-exit-code 1 -P Art/Tools/westlake.py -- --check
```

此命令更新 Westlake.fbx、CampusPalette.json 和上方预览图。若只需渲染检查图，使用 `--review` 替换 `--check`。模型正面朝 Blender 的 −Y，地面中心为原点。贴图和树木的来源见[自然资产说明](NatureCredits.md)。
