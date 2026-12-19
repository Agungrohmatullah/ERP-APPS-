export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  const ts = Date.now().toString(36);
  return `${prefix}-${ts}-${rand}`;
}

export function deterministicId(prefix: string, rawKey: string): string {
  const slug = rawKey
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  let hash = 0;
  for (let i = 0; i < rawKey.length; i++) {
    hash = (hash * 31 + rawKey.charCodeAt(i)) >>> 0;
  }
  return `${prefix}-${slug || 'item'}-${hash.toString(36)}`;
}

export function buildAutoSKU(
  kategori: string,
  modelNama: string,
  existingSkus: string[]
): string {
  const catCode = getPrefixCode(kategori, 'PRD');
  const modCode = getPrefixCode(modelNama, '');
  const prefix = modCode && modCode !== catCode ? `${catCode}-${modCode}` : catCode;
  const existingSet = new Set(existingSkus.map((s) => s.toUpperCase()));
  let seq = 1;
  while (seq < 9999) {
    const candidate = `${prefix}-${String(seq).padStart(3, '0')}`;
    if (!existingSet.has(candidate)) {
      return candidate;
    }
    seq++;
  }
  return `${prefix}-${Date.now().toString().slice(-4)}`;
}

function getPrefixCode(label: string, fallback: string): string {
  const norm = label.toLowerCase().trim();
  if (!norm) return fallback;
  if (norm.includes('tas') && norm.includes('kanvas')) return 'TAS-KNV';
  if (norm.includes('tas')) return 'TAS';
  if (norm.includes('pouch')) return 'PCH';
  if (norm.includes('apron')) return 'APR';
  if (norm.includes('tote')) return 'TOT';
  const words = norm.replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(Boolean);
  if (words.length === 0) return fallback;
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return words
    .slice(0, 2)
    .map((w) => w.slice(0, 3).toUpperCase())
    .join('-');
}
