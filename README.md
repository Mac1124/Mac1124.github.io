# Masaru Hitomi — website

https://mac1124.github.io

内容はGoogleスプレッドシートで管理し、1日1回自動で反映されます。

- **すぐに反映する:** Actions →「サイトを更新」→ Run workflow
- **シートの場所:** `sheet-url.txt` に書いたURL
- **写真の差し替え:** `assets/portrait.jpg` を同じ名前で上書き
- **PDFの公開:** `files` フォルダに入れ、シートのリンク欄に `files/ファイル名.pdf` と書く
- **見た目の変更:** `build.py`（構成）、`assets/style.css`（配色と配置）、`assets/hero.js`（上部の動き）
