import { collections } from '../../src/lib/content/model.js';

export const params = {
  collection: {
    '~standard': {
      version: 1,
      vendor: 'portfolio-cms',
      validate(value) {
        return collections.includes(value) ? { value } : { issues: [{ message: 'Unknown CMS collection.' }] };
      }
    }
  }
};
