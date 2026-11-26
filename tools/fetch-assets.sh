#!/usr/bin/env bash
# 下载并整理游戏使用的 CC0 开源素材（KayKit by Kay Lousberg）。
# 用法: bash tools/fetch-assets.sh [已克隆素材所在目录]
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="${1:-$(mktemp -d)}"
OUT="$ROOT/public/assets"
mkdir -p "$OUT/props" "$OUT/weapons"
get() { # repo dirname
  if [ ! -d "$SRC/$2" ]; then
    echo "下载 $1 ..."
    curl -fsSL "https://codeload.github.com/KayKit-Game-Assets/$1/tar.gz/refs/heads/main" | tar -xz -C "$SRC"
    mv "$SRC/$1-main" "$SRC/$2"
  fi
}
get KayKit-Character-Pack-Skeletons-1.0 skel
get KayKit-Dungeon-Remastered-1.0 dung
S="$SRC/skel/addons/kaykit_character_pack_skeletons"
D="$SRC/dung/addons/kaykit_dungeon_remastered/Assets/gltf"
cp "$S/Assets/gltf/Skeleton_Arrow.gltf" "$S/Assets/gltf/Skeleton_Arrow.bin" "$S/Assets/gltf/skeleton_texture.png" "$OUT/weapons/"
for p in torch_mounted banner_patternA_red banner_shield_red coin_stack_small bed_floor; do
  cp "$D/$p.gltf.glb" "$OUT/props/$p.glb"
done
echo "素材就绪: $(find "$OUT" -type f | wc -l) 个文件, $(du -sh "$OUT" | cut -f1)"
