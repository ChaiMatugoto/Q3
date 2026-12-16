function requireLogin(req, res, next) {
  if (req.session.userId) {
    next();
  } else {
    res.redirect("/login");
  }
}

function forbidden(res) {
  res.status(403).render("error", {
    title: "操作できません",
    message: "自分が投稿したものだけ編集・削除できます。",
  });
}

function notFound(res, what) {
  res.status(404).render("error", {
    title: what + "が見つかりません",
    message: "質問一覧から選び直してください。",
  });
}

module.exports = { requireLogin, forbidden, notFound };
