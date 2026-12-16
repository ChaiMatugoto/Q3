// 授業#22 の lib/prisma.js と同じ。PrismaClient を1つだけ作ってみんなで使う。
const { PrismaClient } = require("@prisma/client");

const prisma = global.prisma || new PrismaClient();
if (process.env.NODE_ENV !== "production") global.prisma = prisma;

module.exports = prisma;
