// routes/questions.js
// 質問の 投稿（Create）・詳細（Read）・編集（Update）・削除（Delete）
// あわせて、解決状態の変更（発展課題G）とベストアンサーの選択（発展課題C）
var express = require("express");
var router = express.Router();
const prisma = require("../lib/prisma");
const { statuses, readText, checkQuestion, parseId } = require("../lib/validation");
const { requireLogin, forbidden, notFound } = require("../lib/auth");
const { showDetail } = require("../lib/detailPage");

// URLの :id から質問を1件取得する（なければ null）
async function findQuestion(idText) {
  const id = parseId(idText);
  if (!id) return null;
  return await prisma.question.findUnique({ where: { id: id } });
}

/* GET 質問の投稿フォーム */
router.get("/new", requireLogin, function (req, res, next) {
  res.render("form", {
    title: "質問する",
    question: { author: req.session.userName }, // 投稿者名にはユーザー名を最初から入れておく
    errors: [],
    editing: false,
  });
});

/* POST 質問の投稿（Create） */
router.post("/", requireLogin, async function (req, res, next) {
  try {
    // ① フォームから送られた値を受け取る（req.body.【name属性】）
    const data = {
      title: readText(req.body.title),
      content: readText(req.body.content),
      author: readText(req.body.author),
      category: readText(req.body.category),
    };

    // ② 必須項目のチェック。ダメならフォームに戻す（登録しない）
    const errors = checkQuestion(data);
    if (errors.length > 0) {
      return res.status(400).render("form", { title: "質問する", question: data, errors: errors, editing: false });
    }

    // ③ DBに保存する。誰の質問かわかるように userId も保存。status は自動で「未解決」
    const question = await prisma.question.create({
      data: {
        title: data.title,
        content: data.content,
        author: data.author,
        category: data.category,
        userId: req.session.userId,
      },
    });

    res.redirect("/questions/" + question.id);
  } catch (error) {
    next(error);
  }
});

/* GET 質問の詳細ページ（回答も一緒に表示） */
router.get("/:id", async function (req, res, next) {
  try {
    const id = parseId(req.params.id);
    await showDetail(req, res, id, [], { author: req.session.userName || "" });
  } catch (error) {
    next(error);
  }
});

/* GET 質問の編集フォーム */
router.get("/:id/edit", requireLogin, async function (req, res, next) {
  try {
    const question = await findQuestion(req.params.id);
    if (!question) return notFound(res, "質問");
    if (question.userId !== req.session.userId) return forbidden(res); // 自分の質問だけ

    res.render("form", { title: "質問を編集", question: question, errors: [], editing: true });
  } catch (error) {
    next(error);
  }
});

/* POST 質問の更新（Update） */
router.post("/:id/edit", requireLogin, async function (req, res, next) {
  try {
    // ① URLの :id で、更新する質問を特定する
    const question = await findQuestion(req.params.id);
    if (!question) return notFound(res, "質問");
    // 他人の質問は、直接リクエストを送っても変更できない
    if (question.userId !== req.session.userId) return forbidden(res);

    // ② フォームの値を受け取ってチェック
    const data = {
      title: readText(req.body.title),
      content: readText(req.body.content),
      category: readText(req.body.category),
    };
    const errors = checkQuestion(data);
    if (errors.length > 0) {
      const editingQuestion = { id: question.id, author: question.author, title: data.title, content: data.content, category: data.category };
      return res.status(400).render("form", { title: "質問を編集", question: editingQuestion, errors: errors, editing: true });
    }

    // ③ DBを更新する（where で対象、data で新しい値）
    await prisma.question.update({
      where: { id: question.id },
      data: data,
    });

    res.redirect("/questions/" + question.id);
  } catch (error) {
    next(error);
  }
});

/* POST 質問の削除（Delete） */
router.post("/:id/delete", requireLogin, async function (req, res, next) {
  try {
    // ① URLの :id で、削除する質問を特定する
    const question = await findQuestion(req.params.id);
    if (!question) return notFound(res, "質問");
    if (question.userId !== req.session.userId) return forbidden(res);

    // ② DBから削除する
    // schema.prisma の onDelete: Cascade により、この質問に紐づく回答も自動で削除される
    await prisma.question.delete({ where: { id: question.id } });

    res.redirect("/");
  } catch (error) {
    next(error);
  }
});

/* POST 解決状態の変更（発展課題G）。未解決 ⇔ 解決済み */
router.post("/:id/status", requireLogin, async function (req, res, next) {
  try {
    const question = await findQuestion(req.params.id);
    if (!question) return notFound(res, "質問");
    if (question.userId !== req.session.userId) return forbidden(res);

    const status = readText(req.body.status);
    if (!statuses.includes(status)) {
      return res.status(400).render("error", { title: "状態が正しくありません", message: "未解決か解決済みを選んでください。" });
    }

    await prisma.question.update({ where: { id: question.id }, data: { status: status } });
    res.redirect("/questions/" + question.id);
  } catch (error) {
    next(error);
  }
});

/* POST ベストアンサーの選択（発展課題C）。もう一度押すと選択を外す */
router.post("/:id/best", requireLogin, async function (req, res, next) {
  try {
    const question = await findQuestion(req.params.id);
    if (!question) return notFound(res, "質問");
    if (question.userId !== req.session.userId) return forbidden(res); // 質問者だけが選べる

    // 選ばれた回答が、この質問への回答か確認する
    const answerId = parseId(req.body.answerId);
    const answer = answerId ? await prisma.answer.findUnique({ where: { id: answerId } }) : null;
    if (!answer || answer.questionId !== question.id) return notFound(res, "回答");

    // すでにベストアンサーなら外す。そうでなければこの回答にする
    const newBestId = question.bestAnswerId === answer.id ? null : answer.id;
    await prisma.question.update({ where: { id: question.id }, data: { bestAnswerId: newBestId } });

    res.redirect("/questions/" + question.id + "#answers");
  } catch (error) {
    next(error);
  }
});

module.exports = router;
