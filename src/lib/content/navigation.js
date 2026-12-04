import { webUrl } from './model.js';

export function validateNavigation(navigation) {
  function links(list) {
    if (!Array.isArray(list)) throw new Error('Navigation links must be a list.');
    return list.map((link) => {
      const label = typeof link?.label === 'string' ? link.label.trim() : '';
      const href = typeof link?.href === 'string' ? link.href.trim() : '';
      if (!label || !validHref(href)) throw new Error('Every link needs a label and a valid site path, web URL, email link, or telephone link.');
      const icon = link.icon === 'github' ? { icon: 'github' } : {};
      return { label, href, ...icon };
    });
  }

  if (!Array.isArray(navigation?.footer)) throw new Error('Footer sections must be a list.');
  return {
    header: links(navigation.header),
    footer: navigation.footer.map((section) => {
      const title = typeof section?.title === 'string' ? section.title.trim() : '';
      if (!title) throw new Error('Every footer section needs a heading.');
      return { title, links: links(section.links) };
    })
  };
}

function validHref(href) {
  return Boolean(webUrl(href, true))
    || /^#[a-z0-9][a-z0-9_.:-]*$/i.test(href)
    || /^mailto:[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/i.test(href)
    || /^tel:\+?[0-9][0-9().-]*$/i.test(href);
}
