export const searchOptions = {
  idField: 'slug',
  fields: ['title', 'coverTitle', 'overview', 'categories', 'body'],
  searchOptions: { boost: { title: 5, coverTitle: 4, categories: 3, overview: 2 }, prefix: true, fuzzy: 0.2, combineWith: 'AND' }
};
