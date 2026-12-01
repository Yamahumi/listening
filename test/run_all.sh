#!/usr/bin/env bash
# 統合アプリの全テスト: bash test/run_all.sh [URL]   （URL 省略時は http://127.0.0.1:8766/ … 先に python3 -m http.server 8766）
set -euo pipefail
cd "$(dirname "$0")/.."
export NODE_PATH=/workspace/wqtest-tools/node_modules URL=${1:-http://127.0.0.1:8766/}
node test/logic.test.js
bash test/word/run_tests.sh
node test/e2e.js
node test/merge.js
node test/word/e2e.js && python3 test/word/verify_export.py /workspace/wordquiz/E_to_J.xlsx /tmp/wqdl/E_to_J.xlsx /tmp/e2e_words.json
node test/word/e2e_listen.js && python3 test/word/verify_export.py /workspace/wordquiz/E_to_J.xlsx /tmp/wqdl2/E_to_J.xlsx /tmp/e2e_words2.json
node test/lang.pw.js
echo ALL OK
