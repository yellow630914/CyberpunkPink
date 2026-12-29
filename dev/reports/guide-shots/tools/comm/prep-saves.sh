#!/bin/bash
# 把「委託」類要用的存檔解到 <資料夾>/saves（gzip 的先解開）。在資料夾裡執行：bash tools/prep-saves.sh
set -e
cd "$(dirname "$0")/.."; mkdir -p saves
R=/home/user/CyberpunkPink/dev/reports/retest-v018
for f in g/day10-browser g/day20-browser g/day30-browser b/b05-roster6 d/d6-b08-queen-comm-start d2/ray-c-accepted d2/ray-s2-start d2/ray-s2-vos-won d2/yuzu-c-accepted r-boss/queen-c-accepted r-boss/queen-s5-boss-r1 r-f3/q14-d1-battle-lost-0026 r-f3/q15-d1-lost-before-settle r-f3/q4-stage1-done d/d1-b92-round1; do
  gunzip -c $R/$f.json.gz > saves/$(basename $f).json
done
ls -la saves
