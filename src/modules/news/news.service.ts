import { stripUndefined } from "../../shared/utils/strip-undefined";
import { prisma } from "../../infra/db/prisma";
import { AppError } from "../../shared/errors/AppError";
import type { AuthUser } from "../../shared/auth/auth-middleware";
import type { z } from "zod";
import type { articleSchema, portalSchema, updateArticleSchema, updatePortalSchema } from "./news.schemas";

export async function listPortals() {
  return { portals: await prisma.newsPortal.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }) };
}
export async function listPortalsAdmin() {
  return { portals: await prisma.newsPortal.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }) };
}
export async function createPortal(input: z.infer<typeof portalSchema>) {
  return { portal: await prisma.newsPortal.create({ data: stripUndefined(input) }) };
}
export async function updatePortal(id: string, input: z.infer<typeof updatePortalSchema>) {
  const portal = await prisma.newsPortal.findUnique({ where: { id } });
  if (!portal) throw AppError.notFound("Portal not found");
  return { portal: await prisma.newsPortal.update({ where: { id }, data: stripUndefined(input) }) };
}
export async function deletePortal(id: string) {
  const portal = await prisma.newsPortal.findUnique({ where: { id } });
  if (!portal) throw AppError.notFound("Portal not found");
  await prisma.newsPortal.delete({ where: { id } });
  return { deleted: true };
}
export async function reorderPortals(orderedIds: string[]) {
  await prisma.$transaction(orderedIds.map((id, index) => prisma.newsPortal.update({ where: { id }, data: { sortOrder: index } })));
  return listPortalsAdmin();
}

export async function listArticles(category?: string) {
  return {
    articles: await prisma.newsArticle.findMany({
      where: { status: "PUBLISHED", deletedAt: null, ...(category ? { category } : {}) },
      include: { portal: { select: { id: true, name: true, logoUrl: true } } },
      orderBy: [{ isFeatured: "desc" }, { publishedAt: "desc" }],
      take: 100,
    }),
  };
}
export async function listArticlesAdmin() {
  return {
    articles: await prisma.newsArticle.findMany({
      where: { deletedAt: null },
      include: { portal: { select: { id: true, name: true, logoUrl: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
  };
}
export async function getArticle(id: string) {
  const article = await prisma.newsArticle.findFirst({
    where: { id, status: "PUBLISHED", deletedAt: null },
    include: { portal: { select: { id: true, name: true, logoUrl: true } } },
  });
  if (!article) throw AppError.notFound("Article not found");
  return { article };
}
export async function createArticle(me: AuthUser, input: z.infer<typeof articleSchema>) {
  const article = await prisma.newsArticle.create({
    data: { ...stripUndefined(input), authorId: me.id, publishedAt: input.status === "PUBLISHED" ? new Date() : null },
  });
  return { article };
}
export async function updateArticle(id: string, input: z.infer<typeof updateArticleSchema>) {
  const article = await prisma.newsArticle.findFirst({ where: { id, deletedAt: null } });
  if (!article) throw AppError.notFound("Article not found");
  const publishing = input.status === "PUBLISHED" && article.status !== "PUBLISHED";
  return {
    article: await prisma.newsArticle.update({
      where: { id },
      data: { ...stripUndefined(input), ...(publishing ? { publishedAt: new Date() } : {}) },
    }),
  };
}
export async function deleteArticle(id: string) {
  const article = await prisma.newsArticle.findFirst({ where: { id, deletedAt: null } });
  if (!article) throw AppError.notFound("Article not found");
  await prisma.newsArticle.update({ where: { id }, data: { deletedAt: new Date() } });
  return { deleted: true };
}

export async function bulkCreatePortals(inputs: { name: string; logoUrl?: string; websiteUrl?: string }[]) {
  const created = [];
  for (const input of inputs) {
    created.push(await prisma.newsPortal.create({ data: stripUndefined(input) as never }));
  }
  return { portals: created, count: created.length };
}
