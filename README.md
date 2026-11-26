# リスニング練習（TOEIC Part 3・4 形式）

iPhone のホーム画面に追加して使う PWA。問題・音声はすべてオリジナル（公式問題は使用していません）。

- Part 3（会話）30セット・Part 4（説明文）30セット、各3問・計180問
- 音声: edge-tts（アメリカ・イギリス・オーストラリア・カナダ英語）、mono 48kbps
- 先読み、再生速度（0.75〜1.5×、保存）、スクリプト・和訳・解説、間違えた問題の復習、Part別正答率
- 学習記録は端末の localStorage に保存。Service Worker で全音声をオフライン保存

## 更新手順
1. `content/*.py` を編集 → `cd content && python3 build_data.py && python3 make_audio.py`
2. `node test/logic.test.js`、`python3 -m http.server 8766` を起動して `NODE_PATH=/workspace/wqtest-tools/node_modules node test/e2e.js`
3. `sw.js` の `VERSION`（音声を作り直した場合は `AUDIO` も）を上げて commit / push
