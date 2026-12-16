var express = require("express");
var router = express.Router();
const prisma = require("../lib/prisma");
const { readText, checkAnswer, parseId } = require("../lib/validation");
const { requireLogin, forbidden, notFound } = require("../lib/auth");
const { showDetail } = require("../lib/detailPage");

router.post("/", requireLogin, async function (req, res, next) {
  try {
    const questionId = parseId(req.body.questionId);
    const question = questionId ? await prisma.question.findUnique({ where: { id: questionId } }) : null;
    if (!question) return notFound(res, "質問");

    const data = {
      author: readText(req.body.author),
      content: readText(req.body.content),
    };
    const errors = checkAnswer(data);
    if (errors.length > 0) {
      return await showDetail(req, res, question.id, errors, data);
    }

    const answer = await prisma.answer.create({
      data: {
        author: data.author,
        content: data.content,
        questionId: question.id,
        userId: req.session.userId,
      },
    });

    if (question.userId !== req.session.userId) {
      await prisma.notification.create({
        data: {
          userId: question.userId,
          questionId: question.id,
          answerId: answer.id,
          message: data.author + "さんが「" + question.title + "」に回答しました",
        },
      });
    }

    res.redirect("/questions/" + question.id + "#answers");
  } catch (error) {
    next(error);
  }
});

router.post("/:id/delete", requireLogin, async function (req, res, next) {
  try {
    const id = parseId(req.params.id);
    const answer = id ? await prisma.answer.findUnique({ where: { id: id } }) : null;
    if (!answer) return notFound(res, "回答");
    if (answer.userId !== req.session.userId) return forbidden(res);

    await prisma.answer.delete({ where: { id: answer.id } });
    res.redirect("/questions/" + answer.questionId + "#answers");
  } catch (error) {
    next(error);
  }
});

router.post("/:id/like", requireLogin, async function (req, res, next) {
  try {
    const id = parseId(req.params.id);
    const answer = id ? await prisma.answer.findUnique({ where: { id: id } }) : null;
    if (!answer) return notFound(res, "回答");

    const like = await prisma.like.findUnique({
      where: { userId_answerId: { userId: req.session.userId, answerId: answer.id } },
    });

    if (like) {
      await prisma.like.delete({ where: { id: like.id } });
    } else {
      try {
        await prisma.like.create({ data: { userId: req.session.userId, answerId: answer.id } });
      } catch (error) {
        if (error.code !== "P2002") throw error;
      }
    }

    res.redirect("/questions/" + answer.questionId + "#answer-" + answer.id);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
