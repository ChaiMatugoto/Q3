// ログインしていないと使えないページに付けるチェック（ミドルウェア）
function requireLogin(req, res, next) {
  if (req.session.userId) {
    next(); // ログイン済みなら次の処理へ
  } else {
    res.redirect("/login");
  }
}

// 権限がないときに表示するエラー画面
function forbidden(res) {
  res.status(403).render("error", {
    title: "操作できません",
    message: "自分が投稿したものだけ編集・削除できます。",
  });
}

// 質問・回答が見つからないときに表示するエラー画面
function notFound(res, what) {
  res.status(404).render("error", {
    title: what + "が見つかりません",
    message: "質問一覧から選び直してください。",
  });
}

module.exports = { requireLogin, forbidden, notFound };
