# まなびQ&A（3Q最終課題）

授業の構成（express-generator + EJS + Prisma + Vercel/Neon）で作った、学生同士の質問・回答サイトです。
基本機能と発展機能A〜Gをすべて実装しています。

## ファイルの場所

| ファイル | 役割 |
|---|---|
| `app.js` | Express本体。セッション（DBに保存）、ログイン中ユーザー・未読通知数の準備、各routerの登録 |
| `routes/index.js` | 質問一覧（新しい順）・キーワード検索・カテゴリ/解決状態の絞り込み・回答の多い順 |
| `routes/questions.js` | 質問の **Create（投稿）/ Read（詳細）/ Update（編集）/ Delete（削除）**、解決状態、ベストアンサー |
| `routes/answers.js` | 回答の投稿・削除、いいね、通知の作成 |
| `routes/auth.js` | 新規登録・ログイン・ログアウト（bcryptjsでパスワードをハッシュ化） |
| `routes/notifications.js` | 通知一覧、既読・未読の切り替え |
| `lib/prisma.js` | PrismaClient（授業#22と同じ） |
| `lib/validation.js` | サーバー側の入力チェック |
| `lib/auth.js` | ログイン必須チェック、403/404画面 |
| `lib/detailPage.js` | 質問詳細ページの表示処理 |
| `prisma/schema.prisma` | User / Question / Answer / Like / Notification / Session |
| `api/index.js`, `vercel.json` | Vercel用（授業#22） |

## 機能と採点項目

- 基本①〜⑧：投稿・一覧（新しい順）・詳細・編集・削除（確認あり、回答もCascadeで削除）・複数回答・回答削除・検索・カテゴリ絞り込み・0件メッセージ・サーバー側入力チェック・存在しないIDの404
- A ログイン：`User` テーブル、express-session（セッションはDBの `session` テーブルに保存）、bcryptjsでハッシュ化
- B 権限：質問・回答に `userId` を保存。本人以外は直接POSTしても403
- C ベストアンサー：`Question.bestAnswerId`。質問者だけが選択・解除
- D いいね：`Like` テーブル。`@@unique([userId, answerId])` で重複不可
- E 検索・並べ替え：解決状態で絞り込み、回答件数の多い順
- F 通知：他の人が自分の質問に回答すると `Notification` を作成。ヘッダーに未読数、既読/未読の切り替え
- G 解決状態：`Question.status`（新規は「未解決」）。質問者が双方向に変更でき、一覧・詳細に表示

## 動かし方（授業#22の手順）

1. Vercel の Storage で Neon データベースを作り、`.env.local` の内容を `.env` に貼り付ける（`.env.example` 参照）。`SESSION_SECRET` も追加する。
2. `npm install`
3. `npx prisma migrate dev`（テーブルが作られる）
4. `npm start` → http://localhost:3000
5. GitHubにpushして、Vercelでインポート → Storage で Neon を Connect → Redeploy
   - Vercel の環境変数に `SESSION_SECRET` も追加する

`npm test` で採点項目をまとめて確認できます（.env のDBにテスト用データを作り、最後に削除します）。

## 解説動画で見せる場所

- **Create**：`routes/questions.js` の `router.post("/", ...)`。`req.body.title` などでフォームの値を受け取り → `checkQuestion` で確認 → `prisma.question.create({ data })` で保存（`userId: req.session.userId` も保存）
- **Update**：`router.post("/:id/edit", ...)`。`req.params.id` で対象を特定 → 本人か確認 → `prisma.question.update({ where: { id }, data })`
- **Delete**：`router.post("/:id/delete", ...)`。`req.params.id` で対象を特定 → 本人か確認 → `prisma.question.delete({ where: { id } })`。回答は `schema.prisma` の `onDelete: Cascade` で一緒に削除される
