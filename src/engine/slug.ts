export const slug = (s: string) =>
  s.toLowerCase().replace(/é/g, 'e').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
