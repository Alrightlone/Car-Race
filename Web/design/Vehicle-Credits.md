# MISTLINE 车辆模型与涂装

## Ferrari 458 Italia

[Ferrari 458 Italia](https://sketchfab.com/models/57bf6cc56931426e87494f554df1dab6) by **vicent091036**,
[Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/).
The source file is from the [Three.js car materials demo](https://threejs.org/examples/webgl_materials_car.html).
See [Three.js example assets license inventory](https://github.com/mrdoob/three.js/issues/23089).

The [adapted model](../assets/car4.glb) was regrouped for steering and rolling in Blender.
We removed concealed interior details, replaced the materials, modified the light assemblies
and prepared the body for procedural liveries. The model adaptation is available under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

从项目根目录运行以下命令可以重新生成模型。

```sh
curl -fsSL https://raw.githubusercontent.com/mrdoob/three.js/r180/examples/models/gltf/ferrari.glb -o /tmp/italia.glb
blender -b --factory-startup --python-exit-code 1 -P Web/tools/italia.py -- /tmp/italia.glb
```

## Lamborghini Gallardo 2010

[Artem P 制作的原模型、CC BY 4.0 许可、改动记录与导出步骤](Lamborghini-Credits.md)

## 原创车型

[Noctis X](../tools/noctis.py) 采用分段装甲、外露风道与琥珀色灯组。
[Arc One](../tools/arc-one.py) 采用绯红与金色车身、冰蓝灯环和分体尾翼。
在根目录使用 Blender 4.5 运行脚本可重建 GLB。

```sh
blender -b --factory-startup --python-exit-code 1 -P Web/tools/noctis.py
blender -b --factory-startup --python-exit-code 1 -P Web/tools/arc-one.py
```

西湖大学主题使用[学校颜色参考](https://en.westlake.edu.cn/about/VIS/)中的蓝、橙色值，辅以白色弧线。
所有主题装饰由[车漆着色器](../src/finishes.js)生成。车辆品牌及商标归各自权利人所有。
游戏、驾驶舱、调校及涂装均为独立制作，未获厂商、学校或相关作品方背书。
