# 英語学習（リスニング・単語）

リスニング練習（TOEIC Part 3・4 形式, `index.html`）と単語クイズ（`word.html`）を1つのホーム画面アプリに統合。
ヘッダーの「リスニング｜単語」で切替、前回のモードを `localStorage['app.mode']` に記憶（起動時 `./` → 単語なら `word.html` へ）。
保存キーはリスニング `tl.*`、単語 `wq.*`（衝突なし）。単語モードは「単語学習」（従来どおり）と「聞き取り4択」（Web Speech API で英語を読み上げ、意味を4択）。
単語モードのファイル: `word.html`, `word/`（app.js, core.js, style.css）, `vendor/`（SheetJS, JSZip）。テスト: `bash test/run_all.sh [URL]`。

## 言語（英語 / 韓国語）
- ヘッダー上段の「英語｜韓国語」で切替（`localStorage['app.lang']`）。韓国語は単語のみ（TOEIC リスニングは英語だけ）。英語に戻すと英語側の前回モード（リスニング/単語）を開く。
- 韓国語の単語帳は `K_to_J.xlsx`（E_to_J.xlsx と同じ形式。Drive の Korean フォルダに保存する想定）: シート「単語帳」（無ければアクティブシート）、1行目は見出し、2行目から B=単語（韓国語）, C=意味（日本語）, D=状態（数値、0 は出題しない）, E=Count（数値、空なら0）。G/H の数式・他の列・他のシートはそのまま保持し、書き出しでは D/E のみ書き換え。
- 保存キー: 英語 `wq.book.v1` / `wq.session.v1` / `wq.history.v1` / `wq.kind.v1`（従来どおり）、韓国語 `wqko.*`（同じ構成）。
- 聞き取り4択の読み上げ: 英語 en-US、韓国語 ko-KR（端末内の声。韓国語の声が無い端末では綴りを表示して4択のみ）。
- テスト用の韓国語単語帳: `python3 test/fixtures/make_korean_test.py` → `test/fixtures/K_to_J_test.xlsx`。言語テスト: `node test/lang.pw.js`（Playwright WebKit + Chromium, iPhone 13）。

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
