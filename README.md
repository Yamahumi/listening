# 英語学習（リスニング・単語）

リスニング練習（TOEIC Part 3・4 形式, `index.html`）と単語クイズ（`word.html`）を1つのホーム画面アプリに統合。
ヘッダーの「リスニング｜単語」で切替、前回のモードを `localStorage['app.mode']` に記憶（起動時 `./` → 単語なら `word.html` へ）。
保存キーはリスニング `tl.*`、単語 `wq.*`（衝突なし）。単語モードは「単語学習」（従来どおり）と「聞き取り4択」（Web Speech API で英語を読み上げ、意味を4択）。
単語モードのファイル: `word.html`, `word/`（app.js, core.js, style.css）, `vendor/`（SheetJS, JSZip）。テスト: `bash test/run_all.sh [URL]`。

## リスニング

iPhone のホーム画面に追加して使う PWA。問題・音声はすべてオリジナル（公式問題は使用していません）。

- Part 3（会話）100セット・Part 4（説明文）100セット、各3問・計600問
- 音声: edge-tts（アメリカ・イギリス・オーストラリア・カナダ英語）、mono 48kbps
- 先読み、再生速度（0.75〜1.5×、保存）、スクリプト・和訳・解説、間違えた問題の復習、Part別正答率
- 学習記録は端末の localStorage（`tl.state.v1`、復習は `セットID#問題番号`）に保存
- オフライン: Service Worker はアプリ本体のみ保存し、音声（約200本）はページが3本ずつ Cache API に保存（進捗表示・失敗分は次回再開）

## データ
- `content/frozen_v1.json`: 既存 60 セット（p3-01〜30, p4-01〜30）。ID・選択肢順は固定（変更しない）
- `content/new/*.txt`: 追加セット（簡易フォーマット、`content/dsl.py` 参照）
- `build_data.py`: 結合・検証、追加分の声の割り当て（アクセント均等）と正解位置の均等化 → `sets.json`
- `make_audio.py`: 発話ごとに生成・途中切れ検査 → 結合。Part 3 は前後の無音を削り話者間 約0.4秒

## 更新手順
1. `content/new/*.txt` を編集 → `cd content && python3 build_data.py && python3 make_audio.py`
2. `node test/logic.test.js`、`python3 -m http.server 8766` を起動して `NODE_PATH=/workspace/wqtest-tools/node_modules node test/e2e.js`
3. `sw.js` の `VERSION`（音声を作り直した場合は `AUDIO`、app.js の `AUDIO_CACHE`/`SW_VERSION` も）を上げて commit / push
