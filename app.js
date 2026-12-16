require("dotenv").config();
var createError = require("http-errors");
var express = require("express");
var path = require("path");
var cookieParser = require("cookie-parser");
var logger = require("morgan");
var session = require("express-session"); // 授業#14 のセッション
var pgSession = require("connect-pg-simple")(session); // セッションをDBに保存する
var { Pool } = require("pg");

var prisma = require("./lib/prisma");
var { categories, statuses } = require("./lib/validation");

var indexRouter = require("./routes/index");
var questionsRouter = require("./routes/questions");
var answersRouter = require("./routes/answers");
var authRouter = require("./routes/auth");
var notificationsRouter = require("./routes/notifications");

var app = express();

// view engine setup
app.set("views", path.join(__dirname, "views"));
app.set("view engine", "ejs");
app.set("trust proxy", 1); // Vercel など https の公開先でセッションCookieを使うため

app.use(logger("dev"));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));

// セッションの設定（授業#14）
// Vercel ではメモリが毎回リセットされるので、セッションの中身はDBの session テーブルに保存する。
var session_opt = {
  store: new pgSession({
    pool: new Pool({ connectionString: process.env.POSTGRES_URL_NON_POOLING || process.env.DATABASE_URL }),
    tableName: "session",
  }),
  secret: process.env.SESSION_SECRET || "manabi-qa-secret-key",
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 1000 * 60 * 60 * 24 * 7, // 7日間ログインを保持
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  },
};
app.use(session(session_opt));

// すべての画面で使う値を用意する（ログイン中のユーザー、未読通知の数など）
app.use(async function (req, res, next) {
  try {
    res.locals.categories = categories;
    res.locals.statuses = statuses;
    res.locals.date = function (value) {
      return new Date(value).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" });
    };
    res.locals.currentUser = null;
    res.locals.unreadCount = 0;
    if (req.session.userId) {
      res.locals.currentUser = { id: req.session.userId, name: req.session.userName };
      res.locals.unreadCount = await prisma.notification.count({
        where: { userId: req.session.userId, isRead: false },
      });
    }
    next();
  } catch (error) {
    next(error);
  }
});

app.use("/", indexRouter);
app.use("/", authRouter); // /login /register /logout
app.use("/questions", questionsRouter);
app.use("/answers", answersRouter);
app.use("/notifications", notificationsRouter);

// catch 404 and forward to error handler
app.use(function (req, res, next) {
  next(createError(404));
});

// error handler（DBの詳しいエラー内容は画面に出さない）
app.use(function (err, req, res, next) {
  console.error(err);
  var status = err.status || 500;
  res.status(status);
  res.render("error", {
    title: status === 404 ? "ページが見つかりません" : "エラーが発生しました",
    message: status === 404 ? "URLを確認するか、質問一覧に戻ってください。" : "しばらくしてから、もう一度お試しください。",
  });
});

module.exports = app;
