// 採点表のチェック項目を、実際にHTTPリクエストを送って確認するテスト
// 実行： npm test   （.env のDBに、テスト用のユーザー・質問を作り、最後に削除します）
const { test } = require("node:test");
const assert = require("node:assert/strict");
const prisma = require("../lib/prisma");
const app = require("../app");

test("採点表の全項目（基本機能 + 発展A〜G）", async () => {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  const suffix = String(Date.now());
  const userNames = ["alice" + suffix, "bob" + suffix];

  // ユーザーごとにCookie（セッションID）を覚えておくブラウザもどき
  function browser() {
    let cookie = "";
    async function send(url, options) {
      const res = await fetch(base + url, { redirect: "manual", ...options, headers: { cookie: cookie } });
      const setCookie = res.headers.get("set-cookie");
      if (setCookie) cookie = setCookie.split(";")[0];
      return res;
    }
    return {
      get: (url) => send(url, {}),
      post: (url, data) => send(url, { method: "POST", body: new URLSearchParams(data || {}) }),
      html: async (url) => (await send(url, {})).text(),
    };
  }
  const guest = browser();
  const alice = browser(); // 質問する人
  const bob = browser(); // 回答する人

  try {
    // ---- 発展A：登録・ログイン・ログアウト、パスワードのハッシュ化 ----
    assert.equal((await alice.post("/register", { name: userNames[0], password: "secret123" })).status, 302);
    assert.equal((await bob.post("/register", { name: userNames[1], password: "secret456" })).status, 302);
    const aliceUser = await prisma.user.findUnique({ where: { name: userNames[0] } });
    assert.notEqual(aliceUser.passwordHash, "secret123");
    assert.ok(aliceUser.passwordHash.startsWith("$2"));
    assert.equal((await guest.post("/register", { name: userNames[0], password: "secret123" })).status, 400); // 名前の重複
    assert.equal((await guest.post("/login", { name: userNames[0], password: "wrong-pass" })).status, 401);
    assert.ok((await alice.html("/")).includes(userNames[0] + " さん"));
    await alice.post("/logout");
    assert.ok(!(await alice.html("/")).includes(userNames[0] + " さん"));
    assert.equal((await alice.post("/login", { name: userNames[0], password: "secret123" })).status, 302);
    assert.ok((await alice.html("/")).includes(userNames[0] + " さん"));
    const sessionRows = await prisma.session.count();
    assert.ok(sessionRows > 0); // セッションはDBに保存されている

    // ---- ① 投稿（タイトル・内容・投稿者名・カテゴリ） ⑦ サーバー側の入力チェック ----
    assert.equal((await guest.get("/questions/new")).headers.get("location"), "/login"); // 未ログインは投稿できない
    assert.equal((await alice.post("/questions", { title: " ", content: "a", author: "a", category: "授業" })).status, 400);
    assert.equal((await alice.post("/questions", { title: "a", content: "a", author: "a", category: "無効" })).status, 400);
    assert.equal((await alice.post("/questions", { title: "a", content: "", author: "a", category: "授業" })).status, 400);
    async function ask(who, title, category) {
      const res = await who.post("/questions", { title: title + suffix, content: "内容 Prisma <script>x</script>", author: "アリス", category: category });
      assert.equal(res.status, 302);
      return Number(res.headers.get("location").split("/").pop());
    }
    const q1 = await ask(alice, "質問A", "授業");
    const q2 = await ask(alice, "質問B", "その他");
    const saved = await prisma.question.findUnique({ where: { id: q1 } });
    assert.equal(saved.author, "アリス");
    assert.equal(saved.category, "授業");
    assert.equal(saved.status, "未解決"); // 発展G：新規は未解決

    // ---- ② 一覧は新しい順・詳細ページ ----
    const list = await guest.html("/");
    assert.ok(list.indexOf("質問B" + suffix) < list.indexOf("質問A" + suffix));
    const detail = await guest.html("/questions/" + q1);
    assert.ok(detail.includes("質問A" + suffix));
    assert.ok(detail.includes("&lt;script&gt;")); // 入力はエスケープされる

    // ---- ⑤ 検索・絞り込み・0件メッセージ ----
    let html = await guest.html("/?keyword=" + encodeURIComponent("質問A" + suffix));
    assert.ok(html.includes("質問A" + suffix) && !html.includes("質問B" + suffix));
    html = await guest.html("/?keyword=Prisma&category=" + encodeURIComponent("その他"));
    assert.ok(html.includes("質問B" + suffix) && !html.includes("質問A" + suffix));
    assert.ok((await guest.html("/?keyword=none-" + suffix)).includes("条件に一致する質問はありません"));

    // ---- ⑦ 存在しない質問ID ----
    assert.equal((await guest.get("/questions/999999999")).status, 404);
    assert.equal((await guest.get("/questions/abc")).status, 404);

    // ---- ③ 編集（タイトル・内容・カテゴリ） ----
    assert.equal((await alice.post("/questions/" + q1 + "/edit", { title: "", content: "b", category: "授業" })).status, 400);
    assert.equal((await alice.post("/questions/" + q1 + "/edit", { title: "編集済み" + suffix, content: "変更後", category: "課外活動" })).status, 302);
    const edited = await prisma.question.findUnique({ where: { id: q1 } });
    assert.equal(edited.title, "編集済み" + suffix);
    assert.equal(edited.content, "変更後");
    assert.equal(edited.category, "課外活動");
    assert.ok((await alice.html("/questions/" + q1)).includes("confirm(")); // 削除前の確認

    // ---- 発展B：他人の質問は直接リクエストしても変更・削除できない ----
    assert.equal((await bob.post("/questions/" + q1 + "/edit", { title: "乗っ取り", content: "x", category: "授業" })).status, 403);
    assert.equal((await bob.post("/questions/" + q1 + "/delete")).status, 403);
    assert.equal((await bob.post("/questions/" + q1 + "/status", { status: "解決済み" })).status, 403);
    assert.equal((await guest.post("/questions/" + q1 + "/delete")).status, 302); // 未ログインはログインへ
    assert.equal((await prisma.question.findUnique({ where: { id: q1 } })).title, "編集済み" + suffix);

    // ---- ④ 回答（複数・その質問の回答だけ表示） ----
    assert.equal((await bob.post("/answers", { questionId: q1, author: "", content: "x" })).status, 400);
    for (const content of ["回答1-" + suffix, "回答2-" + suffix]) {
      assert.equal((await bob.post("/answers", { questionId: q1, author: "ボブ", content: content })).status, 302);
    }
    const answers = await prisma.answer.findMany({ where: { questionId: q1 }, orderBy: { id: "asc" } });
    assert.equal(answers.length, 2);
    assert.ok((await guest.html("/questions/" + q1)).includes("回答2-" + suffix));
    assert.ok(!(await guest.html("/questions/" + q2)).includes("回答1-" + suffix));

    // ---- 発展F：通知（未読→既読→未読） ----
    let notes = await prisma.notification.findMany({ where: { userId: aliceUser.id } });
    assert.equal(notes.length, 2);
    assert.ok(notes.every((n) => n.isRead === false));
    assert.ok((await alice.html("/notifications")).includes("ボブさんが"));
    assert.ok((await alice.html("/")).includes('class="badge">2<'));
    assert.equal((await alice.get("/notifications/" + notes[0].id)).status, 302);
    assert.equal((await prisma.notification.findUnique({ where: { id: notes[0].id } })).isRead, true);
    await alice.post("/notifications/" + notes[0].id + "/toggle");
    assert.equal((await prisma.notification.findUnique({ where: { id: notes[0].id } })).isRead, false);
    assert.equal((await bob.get("/notifications/" + notes[0].id)).status, 404); // 他人の通知は見られない
    await alice.post("/notifications/read-all");
    assert.equal(await prisma.notification.count({ where: { userId: aliceUser.id, isRead: false } }), 0);
    await alice.post("/answers", { questionId: q1, author: "アリス", content: "自分の回答" + suffix });
    assert.equal(await prisma.notification.count({ where: { userId: aliceUser.id } }), 2); // 自分の回答では通知しない

    // ---- 発展D：いいね（付ける・取り消す・重複しない） ----
    await alice.post("/answers/" + answers[0].id + "/like");
    await alice.post("/answers/" + answers[0].id + "/like");
    assert.equal(await prisma.like.count({ where: { answerId: answers[0].id } }), 0);
    await alice.post("/answers/" + answers[0].id + "/like");
    await bob.post("/answers/" + answers[0].id + "/like");
    assert.equal(await prisma.like.count({ where: { answerId: answers[0].id } }), 2);
    await assert.rejects(prisma.like.create({ data: { userId: aliceUser.id, answerId: answers[0].id } })); // DBでも重複不可
    assert.ok((await alice.html("/questions/" + q1)).includes("いいね済み"));

    // ---- 発展C：ベストアンサー（質問者だけ） ----
    assert.equal((await bob.post("/questions/" + q1 + "/best", { answerId: answers[1].id })).status, 403);
    await alice.post("/questions/" + q1 + "/best", { answerId: answers[1].id });
    assert.equal((await prisma.question.findUnique({ where: { id: q1 } })).bestAnswerId, answers[1].id);
    assert.ok((await guest.html("/questions/" + q1)).includes("ベストアンサー"));
    const otherAnswer = await prisma.answer.create({ data: { author: "x", content: "x", questionId: q2, userId: aliceUser.id } });
    assert.equal((await alice.post("/questions/" + q1 + "/best", { answerId: otherAnswer.id })).status, 404); // 別の質問の回答は選べない

    // ---- 発展G：解決状態の変更（双方向）、一覧と詳細に表示 ----
    await alice.post("/questions/" + q1 + "/status", { status: "解決済み" });
    assert.equal((await prisma.question.findUnique({ where: { id: q1 } })).status, "解決済み");
    assert.ok((await guest.html("/questions/" + q1)).includes("解決済み"));
    await alice.post("/questions/" + q1 + "/status", { status: "未解決" });
    assert.equal((await prisma.question.findUnique({ where: { id: q1 } })).status, "未解決");
    await alice.post("/questions/" + q1 + "/status", { status: "解決済み" });

    // ---- 発展E：解決状態で絞り込み・回答の多い順 ----
    html = await guest.html("/?keyword=" + suffix + "&status=" + encodeURIComponent("解決済み"));
    assert.ok(html.includes("編集済み" + suffix) && !html.includes("質問B" + suffix));
    html = await guest.html("/?keyword=" + suffix + "&status=" + encodeURIComponent("未解決"));
    assert.ok(!html.includes("編集済み" + suffix) && html.includes("質問B" + suffix));
    html = await guest.html("/?keyword=" + suffix + "&sort=answers");
    assert.ok(html.indexOf("編集済み" + suffix) < html.indexOf("質問B" + suffix)); // 回答3件 > 1件
    html = await guest.html("/?keyword=" + suffix);
    assert.ok(html.indexOf("質問B" + suffix) < html.indexOf("編集済み" + suffix)); // 新しい順

    // ---- ④ 回答の削除（自分の回答だけ） ----
    assert.equal((await alice.post("/answers/" + answers[0].id + "/delete")).status, 403);
    assert.equal((await bob.post("/answers/" + answers[0].id + "/delete")).status, 302);
    assert.equal(await prisma.answer.count({ where: { id: answers[0].id } }), 0);
    assert.equal(await prisma.like.count({ where: { answerId: answers[0].id } }), 0);
    // ベストアンサーを削除すると、未選択に戻る
    await bob.post("/answers/" + answers[1].id + "/delete");
    assert.equal((await prisma.question.findUnique({ where: { id: q1 } })).bestAnswerId, null);

    // ---- ⑥ DB接続を作り直してもデータが残っている ----
    await prisma.$disconnect();
    assert.equal((await prisma.question.findUnique({ where: { id: q1 } })).content, "変更後");

    // ---- ③ 削除すると、紐づく回答も削除される ----
    assert.ok((await prisma.answer.count({ where: { questionId: q1 } })) > 0);
    assert.equal((await alice.post("/questions/" + q1 + "/delete")).status, 302);
    assert.equal(await prisma.question.count({ where: { id: q1 } }), 0);
    assert.equal(await prisma.answer.count({ where: { questionId: q1 } }), 0);
    assert.equal((await guest.get("/questions/" + q1)).status, 404);
    assert.equal((await guest.get("/no-such-page")).status, 404);
  } finally {
    // テストで作ったユーザーを削除（質問・回答・いいね・通知も一緒に消える）
    await prisma.user.deleteMany({ where: { name: { in: userNames } } });
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
  }
});
