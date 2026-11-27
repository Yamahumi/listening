#!/usr/bin/env bash
# 使い方: bash test/run_tests.sh [wordquize_v12.0.py] [E_to_J.xlsx]
set -euo pipefail
cd "$(dirname "$0")"
PY=${1:-/workspace/wordquiz/wordquize_v12.0.py}
X=${2:-/workspace/wordquiz/E_to_J.xlsx}
python3 py_reference.py "$PY" "$X" /tmp/pytrace.json > /dev/null
node logic.test.js /tmp/pytrace.json "$X"
node export_sim.js "$X" /tmp/wq_out.xlsx /tmp/wq_exp.json 80
python3 verify_export.py "$X" /tmp/wq_out.xlsx /tmp/wq_exp.json
