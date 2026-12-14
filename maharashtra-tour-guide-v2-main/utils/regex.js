// Escape user input before using it inside a RegExp (prevents regex injection / ReDoS tricks)
const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

module.exports = { escapeRegex };
