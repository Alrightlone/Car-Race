using UnityEditor;
using UnityEngine;
using System.IO;

sealed class MistlineImport : AssetPostprocessor {
    void OnPreprocessTexture() {
        if(!assetPath.StartsWith("Assets/Resources/"))return;
        var t=(TextureImporter)assetImporter;
        var id=Path.GetFileNameWithoutExtension(assetPath);
        t.mipmapEnabled=true;
        t.wrapMode=TextureWrapMode.Repeat;
        t.filterMode=FilterMode.Trilinear;
        t.anisoLevel=8;
        t.maxTextureSize=2048;
        if(assetPath.EndsWith(".hdr")) {
            t.sRGBTexture=false;
            t.textureCompression=TextureImporterCompression.Uncompressed;
            t.wrapModeV=TextureWrapMode.Clamp;
        }
        if(assetPath.StartsWith("Assets/Resources/Textures/")) {
            if(id.EndsWith("N"))t.textureType=TextureImporterType.NormalMap;
            if(id.EndsWith("R"))t.sRGBTexture=false;
        }
        if(id.EndsWith("Leaf") || id=="GrassBlade") {
            t.alphaIsTransparency=true;
            t.mipMapsPreserveCoverage=true;
            t.alphaTestReferenceValue=.36f;
        }
    }
    void OnPreprocessModel() {
        if(!assetPath.StartsWith("Assets/Resources/Art/"))return;
        var f=(ModelImporter)assetImporter;
        f.importAnimation=false;
        f.importCameras=false;
        f.importLights=false;
        f.importNormals=ModelImporterNormals.Import;
        f.materialImportMode=ModelImporterMaterialImportMode.ImportStandard;
        f.materialLocation=ModelImporterMaterialLocation.InPrefab;
        f.materialName=ModelImporterMaterialName.BasedOnMaterialName;
        f.useFileScale=true;
        f.preserveHierarchy=true;
        f.meshCompression=ModelImporterMeshCompression.Off;
    }
}
