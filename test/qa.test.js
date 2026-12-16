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
  const alice = browser();
  const bob = browser();

  try {
    assert.equal((await alice.post("/register", { name: userNames[0], password: "secret123" })).status, 302);
    assert.equal((await bob.post("/register", { name: userNames[1], password: "secret456" })).status, 302);
    const aliceUser = await prisma.user.findUnique({ where: { name: userNames[0] } });
    assert.notEqual(aliceUser.passwordHash, "secret123");
    assert.ok(aliceUser.passwordHash.startsWith("$2"));
    assert.equal((await guest.post("/register", { name: userNames[0], password: "secret123" })).status, 400);
    assert.equal((await guest.post("/login", { name: userNames[0], password: "wrong-pass" })).status, 401);
    assert.ok((await alice.html("/")).includes(userNames[0] + " さん"));
    await alice.post("/logout");
    assert.ok(!(await alice.html("/")).includes(userNames[0] + " さん"));
    assert.equal((await alice.post("/login", { name: userNames[0], password: "secret123" })).status, 302);
    assert.ok((await alice.html("/")).includes(userNames[0] + " さん"));
    const sessionRows = await prisma.session.count();
    assert.ok(sessionRows > 0);

    assert.equal((await guest.get("/questions/new")).headers.get("location"), "/login");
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
    assert.equal(saved.status, "未解決");

    const list = await guest.html("/");
    assert.ok(list.indexOf("質問B" + suffix) < list.indexOf("質問A" + suffix));
    const detail = await guest.html("/questions/" + q1);
    assert.ok(detail.includes("質問A" + suffix));
    assert.ok(detail.includes("&lt;script&gt;"));

    let html = await guest.html("/?keyword=" + encodeURIComponent("質問A" + suffix));
    assert.ok(html.includes("質問A" + suffix) && !html.includes("質問B" + suffix));
    html = await guest.html("/?keyword=Prisma&category=" + encodeURIComponent("その他"));
    assert.ok(html.includes("質問B" + suffix) && !html.includes("質問A" + suffix));
    assert.ok((await guest.html("/?keyword=none-" + suffix)).includes("条件に一致する質問はありません"));

    assert.equal((await guest.get("/questions/999999999")).status, 404);
    assert.equal((await guest.get("/questions/abc")).status, 404);

    assert.equal((await alice.post("/questions/" + q1 + "/edit", { title: "", content: "b", category: "授業" })).status, 400);
    assert.equal((await alice.post("/questions/" + q1 + "/edit", { title: "編集済み" + suffix, content: "変更後", category: "課外活動" })).status, 302);
    const edited = await prisma.question.findUnique({ where: { id: q1 } });
    assert.equal(edited.title, "編集済み" + suffix);
    assert.equal(edited.content, "変更後");
    assert.equal(edited.category, "課外活動");
    assert.ok((await alice.html("/questions/" + q1)).includes("confirm("));

    assert.equal((await bob.post("/questions/" + q1 + "/edit", { title: "乗っ取り", content: "x", category: "授業" })).status, 403);
    assert.equal((await bob.post("/questions/" + q1 + "/delete")).status, 403);
    assert.equal((await bob.post("/questions/" + q1 + "/status", { status: "解決済み" })).status, 403);
    assert.equal((await guest.post("/questions/" + q1 + "/delete")).status, 302);
    assert.equal((await prisma.question.findUnique({ where: { id: q1 } })).title, "編集済み" + suffix);

    assert.equal((await bob.post("/answers", { questionId: q1, author: "", content: "x" })).status, 400);
    for (const content of ["回答1-" + suffix, "回答2-" + suffix]) {
      assert.equal((await bob.post("/answers", { questionId: q1, author: "ボブ", content: content })).status, 302);
    }
    const answers = await prisma.answer.findMany({ where: { questionId: q1 }, orderBy: { id: "asc" } });
    assert.equal(answers.length, 2);
    assert.ok((await guest.html("/questions/" + q1)).includes("回答2-" + suffix));
    assert.ok(!(await guest.html("/questions/" + q2)).includes("回答1-" + suffix));

    let notes = await prisma.notification.findMany({ where: { userId: aliceUser.id } });
    assert.equal(notes.length, 2);
    assert.ok(notes.every((n) => n.isRead === false));
    assert.ok((await alice.html("/notifications")).includes("ボブさんが"));
    assert.ok((await alice.html("/")).includes('class="badge">2<'));
    assert.equal((await alice.get("/notifications/" + notes[0].id)).status, 302);
    assert.equal((await prisma.notification.findUnique({ where: { id: notes[0].id } })).isRead, true);
    await alice.post("/notifications/" + notes[0].id + "/toggle");
    assert.equal((await prisma.notification.findUnique({ where: { id: notes[0].id } })).isRead, false);
    assert.equal((await bob.get("/notifications/" + notes[0].id)).status, 404);
    await alice.post("/notifications/read-all");
    assert.equal(await prisma.notification.count({ where: { userId: aliceUser.id, isRead: false } }), 0);
    await alice.post("/answers", { questionId: q1, author: "アリス", content: "自分の回答" + suffix });
    assert.equal(await prisma.notification.count({ where: { userId: aliceUser.id } }), 2);

    await alice.post("/answers/" + answers[0].id + "/like");
    await alice.post("/answers/" + answers[0].id + "/like");
    assert.equal(await prisma.like.count({ where: { answerId: answers[0].id } }), 0);
    await alice.post("/answers/" + answers[0].id + "/like");
    await bob.post("/answers/" + answers[0].id + "/like");
    assert.equal(await prisma.like.count({ where: { answerId: answers[0].id } }), 2);
    await assert.rejects(prisma.like.create({ data: { userId: aliceUser.id, answerId: answers[0].id } }));
    assert.ok((await alice.html("/questions/" + q1)).includes("いいね済み"));

    assert.equal((await bob.post("/questions/" + q1 + "/best", { answerId: answers[1].id })).status, 403);
    await alice.post("/questions/" + q1 + "/best", { answerId: answers[1].id });
    assert.equal((await prisma.question.findUnique({ where: { id: q1 } })).bestAnswerId, answers[1].id);
    assert.ok((await guest.html("/questions/" + q1)).includes("ベストアンサー"));
    const otherAnswer = await prisma.answer.create({ data: { author: "x", content: "x", questionId: q2, userId: aliceUser.id } });
    assert.equal((await alice.post("/questions/" + q1 + "/best", { answerId: otherAnswer.id })).status, 404);

    await alice.post("/questions/" + q1 + "/status", { status: "解決済み" });
    assert.equal((await prisma.question.findUnique({ where: { id: q1 } })).status, "解決済み");
    assert.ok((await guest.html("/questions/" + q1)).includes("解決済み"));
    await alice.post("/questions/" + q1 + "/status", { status: "未解決" });
    assert.equal((await prisma.question.findUnique({ where: { id: q1 } })).status, "未解決");
    await alice.post("/questions/" + q1 + "/status", { status: "解決済み" });

    html = await guest.html("/?keyword=" + suffix + "&status=" + encodeURIComponent("解決済み"));
    assert.ok(html.includes("編集済み" + suffix) && !html.includes("質問B" + suffix));
    html = await guest.html("/?keyword=" + suffix + "&status=" + encodeURIComponent("未解決"));
    assert.ok(!html.includes("編集済み" + suffix) && html.includes("質問B" + suffix));
    html = await guest.html("/?keyword=" + suffix + "&sort=answers");
    assert.ok(html.indexOf("編集済み" + suffix) < html.indexOf("質問B" + suffix));
    html = await guest.html("/?keyword=" + suffix);
    assert.ok(html.indexOf("質問B" + suffix) < html.indexOf("編集済み" + suffix));

    assert.equal((await alice.post("/answers/" + answers[0].id + "/delete")).status, 403);
    assert.equal((await bob.post("/answers/" + answers[0].id + "/delete")).status, 302);
    assert.equal(await prisma.answer.count({ where: { id: answers[0].id } }), 0);
    assert.equal(await prisma.like.count({ where: { answerId: answers[0].id } }), 0);
    await bob.post("/answers/" + answers[1].id + "/delete");
    assert.equal((await prisma.question.findUnique({ where: { id: q1 } })).bestAnswerId, null);

    await prisma.$disconnect();
    assert.equal((await prisma.question.findUnique({ where: { id: q1 } })).content, "変更後");

    assert.ok((await prisma.answer.count({ where: { questionId: q1 } })) > 0);
    assert.equal((await alice.post("/questions/" + q1 + "/delete")).status, 302);
    assert.equal(await prisma.question.count({ where: { id: q1 } }), 0);
    assert.equal(await prisma.answer.count({ where: { questionId: q1 } }), 0);
    assert.equal((await guest.get("/questions/" + q1)).status, 404);
    assert.equal((await guest.get("/no-such-page")).status, 404);
  } finally {
    await prisma.user.deleteMany({ where: { name: { in: userNames } } });
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
  }
});
