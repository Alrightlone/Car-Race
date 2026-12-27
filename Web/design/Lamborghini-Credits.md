# Lamborghini Gallardo 2010

[**Lamborghini Gallardo 2010**](https://sketchfab.com/3d-models/lamborghini-gallardo-2010-ff0eb2242d0e42eb8b7034b4db639e56)
by [Artem P](https://sketchfab.com/temp0.crazy) is licensed under
[Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/).
[Original listing and license metadata](https://api.sketchfab.com/v3/models/ff0eb2242d0e42eb8b7034b4db639e56).

MISTLINE adapted the exterior for its playable Gallardo in [car3.glb](../assets/car3.glb).
We rescaled and reoriented the car, grouped its wheels for steering and rotation, created new drilled brake rotors and calipers, removed the hidden interior, replaced the paint and glass materials, rebuilt the lights for real-time braking, and baked or resized selected textures. The adaptation is distributed under the same [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) license.

Artem P credits [Velstyde](https://www.blendswap.com/blends/view/74983) for the source brakes and [young-chief](https://www.deviantart.com/young-chief/art/bfgoodrich-bumpmap-68955392) for the source tire sidewall texture. These particular parts and texture are omitted from the game export. Lamborghini and its badges belong to their respective rights holders. This is an independent game adaptation.

## Rebuild with Blender 4.5

From the project root, fetch the glTF and six maps from the [pinned copy](https://github.com/apuroop-busetty/threejslambo/tree/1d01b1bc2e4c3042c0ce85e47eeabb7d122214c0). The glTF asset metadata identifies the Sketchfab model, its creator and its license.

```sh
source_dir="$(mktemp -d)"
base="https://raw.githubusercontent.com/apuroop-busetty/threejslambo/1d01b1bc2e4c3042c0ce85e47eeabb7d122214c0"
mkdir -p "$source_dir/textures"
for file in scene.gltf scene.bin textures/bull_logo_baseColor.png textures/engine_baseColor.png \
            textures/light_glow_back_emissive.png textures/light_glow_back_baseColor.png \
            textures/grid_baseColor.png textures/grid_back_baseColor.png
do
    curl -fsSL "$base/$file" -o "$source_dir/$file" || exit 1
done
blender -b --factory-startup --python-exit-code 1 -P Web/tools/lamborghini.py -- "$source_dir"
```

All maps used at runtime are embedded in the resulting GLB.
