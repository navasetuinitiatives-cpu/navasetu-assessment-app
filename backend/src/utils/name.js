// A person's name always starts every word with a capital, whatever was typed ("aarav SHARMA" -> "Aarav Sharma").
export const properName = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().toLowerCase().replace(/(^|[\s\-'.])([a-zÀ-ɏ])/g, (m, a, b) => a + b.toUpperCase());
export default properName;
