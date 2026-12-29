#!/bin/bash
# 成人與系統類用的存檔：解到 <資料夾>/saves。在資料夾裡執行：bash tools/prep-saves-adsys.sh
set -e
cd "$(dirname "$0")/.."; mkdir -p saves
cp /tmp/claude-0/s/689122939558/scratchpad/L14/saves/d30-end.json saves/d30-end.json
gunzip -c /home/user/CyberpunkPink/dev/reports/retest-v018/b/b07-maj03-at-pod.json.gz > saves/b07.json
cp /tmp/claude-0/s/689122939558/scratchpad/L4/saves/D10-end.json saves/l4-d10.json
ls -la saves
