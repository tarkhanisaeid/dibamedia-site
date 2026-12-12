// Public content reader. Drafts are deliberately excluded.
export async function publishedContent(db, locale) {
  if (!['fa','en'].includes(locale)) throw new TypeError('Invalid locale');
  const {results} = await db.prepare(
    'SELECT section, published FROM content WHERE locale = ? AND published IS NOT NULL ORDER BY section'
  ).bind(locale).all();
  return results.map(row => ({section:row.section, content:JSON.parse(row.published)}));
}
