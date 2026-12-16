# 引き継ぎメモ（Claude向け）

## これは何か
Web Programming I の 3Q最終課題「授業質問・解決Q&Aサイト」。採点は 基本機能50点 + 解説動画20点 + 発展機能30点。
目標：**機能面で100点**（基本①〜⑧ + 発展A〜G すべて）。実装は完了済み。

## 必ず守ること：授業の書き方に合わせる
教材（神山まるごと高専 Web Programming I #1〜#22）のやり方で書く。
- express-generator の構成（`express --view=ejs`、`bin/www`、`app.js`、`routes/`、`views/`）
- URLごとに `routes/*.js` を分け、`var express = require("express"); var router = express.Router();` で書く
- フォームの値は `req.body`、URLは `req.params` / `req.query`、ログインは `req.session`（express-session、#14）
- DBは Prisma 6.19.3（#18〜#20）。`prisma.xxx.findMany / create / update / delete` と `where`
- 公開は Vercel + Neon（#22）：`api/index.js`、`vercel.json`、`lib/prisma.js`、schema の `POSTGRES_PRISMA_URL` / `POSTGRES_URL_NON_POOLING`、package.json の `postinstall: prisma generate`
- コードは学生が解説動画で説明できるよう、短い日本語コメント付きで読みやすく。凝った書き方はしない
- 授業外で追加したライブラリは bcryptjs（パスワードのハッシュ化）と connect-pg-simple（セッションをDBに保存。Vercelではメモリが消えるため）の2つだけ

## ファイル構成
- `routes/questions.js`：質問の Create / Read（詳細）/ Update / Delete、解決状態（G）、ベストアンサー（C）← 動画で説明する場所
- `routes/index.js`：一覧（新しい順）、検索、カテゴリ・解決状態の絞り込み、回答の多い順（E）
- `routes/answers.js`：回答の投稿・削除、いいね（D）、通知の作成（F）
- `routes/auth.js`：新規登録・ログイン・ログアウト（A）
- `routes/notifications.js`：通知一覧、既読・未読の切り替え（F）
- `lib/`：prisma.js、validation.js（サーバー側の入力チェック）、auth.js（requireLogin・403・404）、detailPage.js
- `prisma/schema.prisma`：User / Question / Answer / Like / Notification / Session（`@@map("session")`）
- `prisma/migrations/`：initial + advanced_features
- `test/qa.test.js`：採点項目をまとめて確認する自動テスト（`npm test`。.envのDBにテストデータを作って消す）
- 使っていない古いファイル：`public/javascripts/main.js`、`routes/users.js`、`generated/`（動作に影響なし）

## 権限（B）
質問の編集・削除・解決状態・ベストアンサーは質問者本人だけ。回答の削除は回答者本人だけ。本人以外が直接POSTしても403。
質問・回答の投稿にはログインが必要（投稿者名・回答者名の入力欄は残してあり、最初からユーザー名が入る）。

## 状況（2026-12-15時点）
- 実装とクラウドでの自動テストは完了。全項目が通った
- **まだやっていないこと**（ユーザーと一緒に進める）：
  1. Vercel の Storage で Neon を作り、`.env.local` の内容を `.env` に貼る + `SESSION_SECRET="..."` を追加（`.env.example` 参照）
  2. `npm install` → `npx prisma migrate dev` → `npm start` でローカル確認
  3. `git init` → GitHubに push（Q3にはまだ .git がない）
  4. Vercel で Import → Storage で Neon を Connect → 環境変数 `SESSION_SECRET` を追加 → Redeploy
  5. 公開URLで登録・取得・更新・削除を確認
  6. 解説動画（5分、GitHub上のコードを見せて Create / Update / Delete を説明）の準備。README.md の最後に説明ポイントあり
- `.env` には秘密情報が入るので、中身を表示したり GitHub に上げたりしない
