export async function savePlanThenArtwork(posts, options) {
  const saved = await options.save(posts);
  if (!Array.isArray(saved) || saved.length !== posts.length || saved.some((post) => !post.id)) {
    throw new Error("The written drafts were not confirmed saved. Artwork has not been started.");
  }
  options.onSaved?.(saved);
  if (!options.withArtwork) return { posts: saved, failed: 0, stopped: false };
  const eligible = saved.filter((post) => !post.media_url && ["facebook", "instagram", "tiktok"].includes(post.platform));
  let failed = 0;
  let stopped = false;
  for (let index = 0; index < eligible.length; index += 1) {
    if (options.shouldStop?.()) { stopped = true; break; }
    const post = eligible[index];
    options.onProgress?.(index + 1, eligible.length, post);
    try {
      const media = await options.generate(post);
      const updated = await options.attach(post, media);
      if (updated) options.onUpdated?.(updated);
    } catch (error) {
      failed += 1;
      options.onFailure?.(post, error);
    }
  }
  return { posts: saved, failed, stopped };
}
