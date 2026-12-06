import { getEntry, listEntries } from '#lib/content/site.server.js';

export const load = async () => ({
  entry: await getEntry('pages', 'home'),
  recentProjects: listEntries('projects').slice(0, 3),
  recentPosts: listEntries('articles').slice(0, 3)
});
