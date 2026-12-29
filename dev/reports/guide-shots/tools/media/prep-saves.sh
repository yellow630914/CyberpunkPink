#!/bin/bash
# 把要用的存檔解到 <資料夾>/saves（gzip 的先解開）。在資料夾裡執行：bash tools/prep-saves.sh
set -e
cd "$(dirname "$0")/.."; mkdir -p saves
R=/home/user/CyberpunkPink/dev/reports
gunzip -c $R/retest-v018/h/d01-clips-ready.json.gz > saves/h-d01-clips-ready.json
gunzip -c $R/retest-v018/h/d02-presign-at-livehouse.json.gz > saves/h-d02-presign-at-livehouse.json
gunzip -c $R/saves-r59/xian-02-rested.json.gz > saves/xian-02-rested.json
ls -la saves
