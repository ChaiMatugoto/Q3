var express = require("express");
var router = express.Router();
const prisma = require("../lib/prisma");
const { categories, statuses, readText } = require("../lib/validation");

router.get("/", async function (req, res, next) {
  try {
    const keyword = readText(req.query.keyword);
    let category = readText(req.query.category);
    let status = readText(req.query.status);
    const sort = req.query.sort === "answers" ? "answers" : "new";

    if (!categories.includes(category)) category = "";
    if (!statuses.includes(status)) status = "";

    const where = {};
    if (keyword) {
      where.OR = [
        { title: { contains: keyword, mode: "insensitive" } },
        { content: { contains: keyword, mode: "insensitive" } },
      ];
    }
    if (category) where.category = category;
    if (status) where.status = status;

    let orderBy = [{ createdAt: "desc" }, { id: "desc" }];
    if (sort === "answers") {
      orderBy = [{ answers: { _count: "desc" } }, { createdAt: "desc" }];
    }

    const questions = await prisma.question.findMany({
      where: where,
      orderBy: orderBy,
      include: { _count: { select: { answers: true } } },
    });

    const searching = keyword !== "" || category !== "" || status !== "";
    res.render("index", {
      title: "質問一覧",
      questions: questions,
      keyword: keyword,
      category: category,
      status: status,
      sort: sort,
      searching: searching,
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
