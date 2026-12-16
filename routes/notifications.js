var express = require("express");
var router = express.Router();
const prisma = require("../lib/prisma");
const { parseId } = require("../lib/validation");
const { requireLogin, notFound } = require("../lib/auth");

async function findMyNotification(req) {
  const id = parseId(req.params.id);
  if (!id) return null;
  const notification = await prisma.notification.findUnique({ where: { id: id } });
  if (!notification || notification.userId !== req.session.userId) return null;
  return notification;
}

router.get("/", requireLogin, async function (req, res, next) {
  try {
    const notifications = await prisma.notification.findMany({
      where: { userId: req.session.userId },
      orderBy: { createdAt: "desc" },
    });
    res.render("notifications", { title: "通知", notifications: notifications });
  } catch (error) {
    next(error);
  }
});

router.get("/:id", requireLogin, async function (req, res, next) {
  try {
    const notification = await findMyNotification(req);
    if (!notification) return notFound(res, "通知");

    await prisma.notification.update({ where: { id: notification.id }, data: { isRead: true } });
    res.redirect("/questions/" + notification.questionId + "#answers");
  } catch (error) {
    next(error);
  }
});

router.post("/:id/toggle", requireLogin, async function (req, res, next) {
  try {
    const notification = await findMyNotification(req);
    if (!notification) return notFound(res, "通知");

    await prisma.notification.update({
      where: { id: notification.id },
      data: { isRead: !notification.isRead },
    });
    res.redirect("/notifications");
  } catch (error) {
    next(error);
  }
});

router.post("/read-all", requireLogin, async function (req, res, next) {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.session.userId, isRead: false },
      data: { isRead: true },
    });
    res.redirect("/notifications");
  } catch (error) {
    next(error);
  }
});

module.exports = router;
