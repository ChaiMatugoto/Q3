var express = require("express");
var router = express.Router();
const prisma = require("../lib/prisma");
const { statuses, readText, checkQuestion, parseId } = require("../lib/validation");
const { requireLogin, forbidden, notFound } = require("../lib/auth");
const { showDetail } = require("../lib/detailPage");

async function findQuestion(idText) {
  const id = parseId(idText);
  if (!id) return null;
  return await prisma.question.findUnique({ where: { id: id } });
}

router.get("/new", requireLogin, function (req, res, next) {
  res.render("form", {
    title: "質問する",
    question: { author: req.session.userName },
    errors: [],
    editing: false,
  });
});

router.post("/", requireLogin, async function (req, res, next) {
  try {
    const data = {
      title: readText(req.body.title),
      content: readText(req.body.content),
      author: readText(req.body.author),
      category: readText(req.body.category),
    };

    const errors = checkQuestion(data);
    if (errors.length > 0) {
      return res.status(400).render("form", { title: "質問する", question: data, errors: errors, editing: false });
    }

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

router.get("/:id", async function (req, res, next) {
  try {
    const id = parseId(req.params.id);
    await showDetail(req, res, id, [], { author: req.session.userName || "" });
  } catch (error) {
    next(error);
  }
});

router.get("/:id/edit", requireLogin, async function (req, res, next) {
  try {
    const question = await findQuestion(req.params.id);
    if (!question) return notFound(res, "質問");
    if (question.userId !== req.session.userId) return forbidden(res);

    res.render("form", { title: "質問を編集", question: question, errors: [], editing: true });
  } catch (error) {
    next(error);
  }
});

router.post("/:id/edit", requireLogin, async function (req, res, next) {
  try {
    const question = await findQuestion(req.params.id);
    if (!question) return notFound(res, "質問");
    if (question.userId !== req.session.userId) return forbidden(res);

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

    await prisma.question.update({
      where: { id: question.id },
      data: data,
    });

    res.redirect("/questions/" + question.id);
  } catch (error) {
    next(error);
  }
});

router.post("/:id/delete", requireLogin, async function (req, res, next) {
  try {
    const question = await findQuestion(req.params.id);
    if (!question) return notFound(res, "質問");
    if (question.userId !== req.session.userId) return forbidden(res);

    await prisma.question.delete({ where: { id: question.id } });

    res.redirect("/");
  } catch (error) {
    next(error);
  }
});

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

router.post("/:id/best", requireLogin, async function (req, res, next) {
  try {
    const question = await findQuestion(req.params.id);
    if (!question) return notFound(res, "質問");
    if (question.userId !== req.session.userId) return forbidden(res);

    const answerId = parseId(req.body.answerId);
    const answer = answerId ? await prisma.answer.findUnique({ where: { id: answerId } }) : null;
    if (!answer || answer.questionId !== question.id) return notFound(res, "回答");

    const newBestId = question.bestAnswerId === answer.id ? null : answer.id;
    await prisma.question.update({ where: { id: question.id }, data: { bestAnswerId: newBestId } });

    res.redirect("/questions/" + question.id + "#answers");
  } catch (error) {
    next(error);
  }
});

module.exports = router;
