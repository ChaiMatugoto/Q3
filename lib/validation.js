// サーバー側の入力チェック
// （ブラウザの required は消して送れてしまうので、サーバーでも必ず確認する）

const categories = ["授業", "課外活動", "その他"];
const statuses = ["未解決", "解決済み"];

// フォームの値を文字列として取り出し、前後の空白を消す
function readText(value) {
  if (typeof value !== "string") return "";
  return value.trim();
}

// 質問フォームのチェック。エラーメッセージの配列を返す（空ならOK）
function checkQuestion(data) {
  const errors = [];
  if (!data.title || data.title.length > 150) {
    errors.push("タイトルは1〜150文字で入力してください。");
  }
  if (!data.content || data.content.length > 10000) {
    errors.push("質問内容は1〜10000文字で入力してください。");
  }
  if ("author" in data && (!data.author || data.author.length > 50)) {
    errors.push("投稿者名は1〜50文字で入力してください。");
  }
  if (!categories.includes(data.category)) {
    errors.push("カテゴリを選択してください。");
  }
  return errors;
}

// 回答フォームのチェック
function checkAnswer(data) {
  const errors = [];
  if (!data.author || data.author.length > 50) {
    errors.push("回答者名は1〜50文字で入力してください。");
  }
  if (!data.content || data.content.length > 10000) {
    errors.push("回答内容は1〜10000文字で入力してください。");
  }
  return errors;
}

// 新規登録フォームのチェック
function checkUser(name, password) {
  const errors = [];
  if (!name || name.length > 30) {
    errors.push("ユーザー名は1〜30文字で入力してください。");
  }
  if (password.length < 6 || password.length > 72) {
    errors.push("パスワードは6〜72文字で入力してください。");
  }
  return errors;
}

// URLの :id を数字に変換する。数字でなければ null
function parseId(value) {
  if (!/^[1-9]\d{0,9}$/.test(value)) return null;
  const id = Number(value);
  if (id > 2147483647) return null; // DBの Int の上限
  return id;
}

module.exports = { categories, statuses, readText, checkQuestion, checkAnswer, checkUser, parseId };
