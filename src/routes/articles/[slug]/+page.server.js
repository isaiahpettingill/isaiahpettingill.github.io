import { listEntryRoutes, loadEntryRoute } from '#lib/content/site.server.js';

export const entries = () => listEntryRoutes('articles');
export const load = ({ params }) => loadEntryRoute('articles', params.slug);
