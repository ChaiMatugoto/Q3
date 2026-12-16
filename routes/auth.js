// routes/auth.js
// 新規登録・ログイン・ログアウト（発展課題A）
var express = require("express");
var router = express.Router();
const bcrypt = require("bcryptjs"); // パスワードをハッシュ化するライブラリ
const prisma = require("../lib/prisma");
const { readText, checkUser } = require("../lib/validation");

// ログイン状態をセッションに保存する（授業#14 の req.session）
function saveLogin(req, user, callback) {
  // ログインのたびにセッションIDを作り直す（なりすまし対策）
  req.session.regenerate(function (error) {
    if (error) return callback(error);
    req.session.userId = user.id;
    req.session.userName = user.name;
    req.session.save(callback);
  });
}

/* GET 新規登録フォーム */
router.get("/register", function (req, res, next) {
  res.render("register", { title: "新規登録", errors: [], name: "" });
});

/* POST 新規登録 */
router.post("/register", async function (req, res, next) {
  try {
    const name = readText(req.body.name);
    const password = typeof req.body.password === "string" ? req.body.password : "";

    const errors = checkUser(name, password);
    if (errors.length === 0) {
      const sameName = await prisma.user.findUnique({ where: { name: name } });
      if (sameName) errors.push("そのユーザー名はすでに使われています。");
    }
    if (errors.length > 0) {
      return res.status(400).render("register", { title: "新規登録", errors: errors, name: name });
    }

    // パスワードはそのまま保存せず、ハッシュ化して保存する
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({ data: { name: name, passwordHash: passwordHash } });

    saveLogin(req, user, function (error) {
      if (error) return next(error);
      res.redirect("/");
    });
  } catch (error) {
    next(error);
  }
});

/* GET ログインフォーム */
router.get("/login", function (req, res, next) {
  res.render("login", { title: "ログイン", errors: [], name: "" });
});

/* POST ログイン */
router.post("/login", async function (req, res, next) {
  try {
    const name = readText(req.body.name);
    const password = typeof req.body.password === "string" ? req.body.password : "";

    // ユーザーを探して、入力されたパスワードとハッシュを比べる
    const user = await prisma.user.findUnique({ where: { name: name } });
    const ok = user ? await bcrypt.compare(password, user.passwordHash) : false;
    if (!ok) {
      return res.status(401).render("login", {
        title: "ログイン",
        errors: ["ユーザー名またはパスワードが違います。"],
        name: name,
      });
    }

    saveLogin(req, user, function (error) {
      if (error) return next(error);
      res.redirect("/");
    });
  } catch (error) {
    next(error);
  }
});

/* POST ログアウト */
router.post("/logout", function (req, res, next) {
  // セッションを削除するとログアウトになる
  req.session.destroy(function (error) {
    if (error) return next(error);
    res.clearCookie("connect.sid");
    res.redirect("/");
  });
});

module.exports = router;
