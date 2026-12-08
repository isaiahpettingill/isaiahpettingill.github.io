export const load = ({ params }) => ({
  cmsRoute: { kind: 'entry', collection: params.collection, slug: params.slug }
});
