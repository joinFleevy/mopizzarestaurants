export function getItemName(item, lang = 'fr') {
  return (lang === 'ar' && item?.name_ar) || item?.name || '';
}

export function getItemDesc(item, lang = 'fr') {
  return (lang === 'ar' && item?.desc_ar) || (lang === 'en' && item?.desc_en) || item?.desc || '';
}

export function formatPrice(priceOrItem, lang = 'fr') {
  const amount =
    typeof priceOrItem === 'object' && priceOrItem !== null
      ? Number(priceOrItem.priceNum)
      : Number(priceOrItem);

  if (!Number.isFinite(amount)) {
    const raw = typeof priceOrItem === 'object' && priceOrItem !== null ? priceOrItem.price : '';
    return lang === 'ar' ? String(raw || '').replace(/\bDA\b/g, 'دج') : String(raw || '');
  }

  const numLocale = lang === 'fr' ? 'fr-FR' : 'en-US';
  const formatted = Math.round(amount).toLocaleString(numLocale);
  return lang === 'ar' ? `${formatted} دج` : `${formatted} DA`;
}

export function formatPoints(points, lang = 'fr', { signed = false, uppercase = false } = {}) {
  const numLocale = lang === 'fr' ? 'fr-FR' : 'en-US';
  const n = Number(points) || 0;
  const abs = Math.abs(n).toLocaleString(numLocale);
  const prefix = signed ? (n >= 0 ? '+' : '-') : n < 0 ? '-' : '';
  return lang === 'ar' ? `${prefix}${abs} نقطة` : `${prefix}${abs} ${uppercase ? 'PTS' : 'pts'}`;
}
