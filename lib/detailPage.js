const prisma = require("./prisma");
const { notFound } = require("./auth");

async function showDetail(req, res, questionId, errors, answerForm) {
  const question = questionId
    ? await prisma.question.findUnique({
        where: { id: questionId },
        include: {
          answers: {
            orderBy: { createdAt: "asc" },
            include: { _count: { select: { likes: true } } },
          },
        },
      })
    : null;
  if (!question) return notFound(res, "質問");

  const answers = question.answers.slice().sort(function (a, b) {
    if (a.id === question.bestAnswerId) return -1;
    if (b.id === question.bestAnswerId) return 1;
    return 0;
  });

  let likedIds = [];
  if (req.session.userId) {
    const likes = await prisma.like.findMany({
      where: { userId: req.session.userId, answerId: { in: answers.map((a) => a.id) } },
    });
    likedIds = likes.map((like) => like.answerId);
  }

  res.status(errors.length > 0 ? 400 : 200).render("detail", {
    title: question.title,
    question: question,
    answers: answers,
    likedIds: likedIds,
    isOwner: question.userId === req.session.userId,
    errors: errors,
    answer: answerForm,
  });
}

module.exports = { showDetail };
