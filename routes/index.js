// routes/index.js
// 質問一覧（Read）と検索・絞り込み・並べ替え
var express = require("express");
var router = express.Router();
const prisma = require("../lib/prisma");
const { categories, statuses, readText } = require("../lib/validation");

/* GET 質問一覧 */
router.get("/", async function (req, res, next) {
  try {
    // ?keyword=〇〇&category=〇〇&status=〇〇&sort=〇〇 を受け取る（授業#13 の req.query）
    const keyword = readText(req.query.keyword);
    let category = readText(req.query.category);
    let status = readText(req.query.status);
    const sort = req.query.sort === "answers" ? "answers" : "new";

    // 決められた値以外は無視する
    if (!categories.includes(category)) category = "";
    if (!statuses.includes(status)) status = "";

    // 検索条件を組み立てる（授業#19 の where）
    const where = {};
    if (keyword) {
      // タイトル または 質問内容 にキーワードを含む
      where.OR = [
        { title: { contains: keyword, mode: "insensitive" } },
        { content: { contains: keyword, mode: "insensitive" } },
      ];
    }
    if (category) where.category = category; // カテゴリで絞り込み
    if (status) where.status = status; // 発展課題E：解決状態で絞り込み

    // 並べ替え：新しい順 / 回答件数の多い順（発展課題E）
    let orderBy = [{ createdAt: "desc" }, { id: "desc" }];
    if (sort === "answers") {
      orderBy = [{ answers: { _count: "desc" } }, { createdAt: "desc" }];
    }

    const questions = await prisma.question.findMany({
      where: where,
      orderBy: orderBy,
      include: { _count: { select: { answers: true } } }, // 回答件数も一緒に取得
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
