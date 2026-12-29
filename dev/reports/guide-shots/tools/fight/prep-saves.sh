#!/bin/bash
# 把要用的存檔解到 <資料夾>/saves（gzip 的先解開）。在資料夾裡執行：bash tools/prep-saves.sh
set -e
cd "$(dirname "$0")/.."; mkdir -p saves
R=/home/user/CyberpunkPink/dev/reports/retest-v018
for f in d/d1-b92-round1 r-boss/queen-s5-boss-r1 b/b07-maj03-at-pod b/b08-maj03-preps-gym r-boss/maj-c-stage3 d/d6-b08-queen-comm-start d2/maj-s3-before-enc d2/cheng-s3-lauwen-won; do
  gunzip -c $R/$f.json.gz > saves/$(basename $f).json
done
# 深海閘門前的練好角色（0s 驗內海深處用的存檔，本來就是 JSON）
cp /home/user/CyberpunkPink/dev/reports/0s-verify/saves/strong-sink100.json saves/
ls -la saves
