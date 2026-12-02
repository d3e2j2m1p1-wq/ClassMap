import { db } from "@/db/localDb";

export async function isTitleSecret(animeId: string): Promise<boolean> {
  const row = await db.secretTitles.get(animeId);
  return Boolean(row);
}

export async function setTitleSecret(
  animeId: string,
  secret: boolean
): Promise<boolean> {
  if (secret) {
    await db.secretTitles.put({ animeId, addedAt: Date.now() });
  } else {
    await db.secretTitles.delete(animeId);
    // out of the folder: it (and its progress) can sync again
    await db.titles.update(animeId, { pendingSync: 1 });
    for (const table of [db.episodeProgress, db.episodeRatings, db.mangaProgress]) {
      await table.where("animeId").equals(animeId).modify({ pendingSync: 1 });
    }
  }
  return secret;
}

export async function toggleTitleSecret(animeId: string): Promise<boolean> {
  const current = await isTitleSecret(animeId);
  return setTitleSecret(animeId, !current);
}
