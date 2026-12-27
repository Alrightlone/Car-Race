#!/bin/zsh
set -eu
cd "${0:A:h}"
if [[ -d "$PWD/Builds/Mistline.app" ]]; then
  open "$PWD/Builds/Mistline.app"
  exit
fi
editors=(/Applications/Unity/Hub/Editor/6000.7.*/Unity.app(Nn) /Applications/Unity/Unity.app(N) "$HOME"/Applications/Unity/Hub/Editor/6000.7.*/Unity.app(Nn))
if (( ${#editors}==0 )); then
  print '没有找到 Unity 6 编辑器。请在 Unity Hub 安装并激活 Unity 6.7 LTS 的 Apple Silicon 版本，再双击这个文件。'
  print "也可以在 Unity Hub 打开 $PWD ，点击播放。"
  exit 1
fi
preferred=(/Applications/Unity/Hub/Editor/6000.7.*/Unity.app(Nn))
if (( ${#preferred}>0 )); then
  engine="${preferred[-1]}"
else
  engine="${editors[-1]}"
fi
if [[ -e Temp/UnityLockfile ]]; then
  print '工程可能已打开，请在 Unity 里选择 Mistline > Drive。'
  exit
fi
print "正在启动 $engine 。首次导入模型和材质需要一些时间。"
open -n "$engine" --args -projectPath "$PWD" -executeMethod MistlineBuild.Play
