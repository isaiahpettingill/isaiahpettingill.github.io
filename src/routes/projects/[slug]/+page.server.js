import { listEntryRoutes, loadEntryRoute } from '#lib/content/site.server.js';

export const entries = () => listEntryRoutes('projects');
export const load = ({ params }) => loadEntryRoute('projects', params.slug);
