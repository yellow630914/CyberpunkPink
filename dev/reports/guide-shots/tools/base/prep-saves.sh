#!/bin/bash
# 把要用的存檔解到 <資料夾>/saves（gzip 的先解開）。在資料夾裡執行：bash tools/prep-saves.sh
set -e
cd "$(dirname "$0")/.."; mkdir -p saves
gunzip -c /home/user/CyberpunkPink/dev/reports/retest-v018/g/day10-browser.json.gz > saves/day10-browser.json
gunzip -c /home/user/CyberpunkPink/dev/reports/retest-v018/g/h-day15.json.gz > saves/h-day15.json
cp /tmp/claude-0/s/689122939558/scratchpad/L14/saves/d30-end.json saves/d30-end.json
gunzip -c /home/user/CyberpunkPink/dev/reports/retest-v018/b/b07-maj03-at-pod.json.gz > saves/b07-sink120.json   # 角色類：沉溺 120
ls -la saves
