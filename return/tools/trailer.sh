#!/bin/bash
# 重拍預告：bash return/tools/trailer.sh <zh|en> <輸出資料夾>（約 5 分鐘；已經拍好的鏡頭資料夾會跳過，要重拍就刪掉它）。鏡頭表：編號 大王 種子 開始秒 長度 魔杖 裁切左 裁切上
cd "$(dirname "$0")/.."; L=${1:-zh}; O=${2:-/tmp/trailer}; mkdir -p $O/$L; export W=2560 H=1440; [ $L = en ] && export LANGS=en-US
shot() { [ -d $O/$L/$1 ] && return; CLIP=$7,$8,1920,1080 node tools/film.cjs shoot $2 $3 $4 $5 $O/$L/$1 $6; }; export -f shot; export O L
xargs -P 3 -L 1 bash -c 'shot "$@"' _ <<'T'
01 whale 3 247.3 2.5 mint 400 100
01b whale 3 219.0 2.4 mint 400 100
02 fox 4 202.4 2.4 mill 545 215
05 hippo 4 97.1 3.2 soda 350 215
06 peacock 4 119.0 3.2 moon 350 215
03 walrus 3 214.2 2.4 snow 350 215
08 bat 4 105.0 3.2 soda 350 215
09 bear 4 184.0 3.2 dawn 120 215
10 tiger 1 107.6 3.2 mint 330 215
07 penguin 4 195.8 2.4 rain 430 215
04 owl 4 106.0 2.4 moon 430 215
12 dragon 1 225.8 4 mint 420 130
11 tanuki 4 78.4 3.2 fest 350 215
T
node tools/cut.cjs $O/$L tools/trailer_$L.json $O/trailer_$L.mp4
