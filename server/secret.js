/* Encrypts the Sarvam keys saved on accounts, so the database alone does not reveal them.
   The encryption key comes from KEY_SECRET, or from the database token when that is not set.
   After either one changes, saved keys can no longer be read and people enter theirs again. */
const { randomBytes, hkdfSync, createCipheriv, createDecipheriv } = require('node:crypto');

function cipherKey() {
  const e = process.env;
  const secret = e.KEY_SECRET || e.KV_REST_API_TOKEN || e.UPSTASH_REDIS_REST_TOKEN || 'local development only';
  return Buffer.from(hkdfSync('sha256', secret, '', 'interview-prep saved keys', 32));
}

/* owner ties the result to one account: it cannot be copied to another one. */
function encrypt(text, owner) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', cipherKey(), iv).setAAD(Buffer.from(owner));
  const data = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString('base64');
}

/* '' when it cannot be read */
function decrypt(saved, owner) {
  try {
    const b = Buffer.from(saved, 'base64');
    const d = createDecipheriv('aes-256-gcm', cipherKey(), b.subarray(0, 12), { authTagLength: 16 }).setAAD(Buffer.from(owner)).setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  } catch (e) { return ''; }
}

module.exports = { encrypt, decrypt };
