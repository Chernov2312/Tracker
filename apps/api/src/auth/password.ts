import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const N = 2 ** 15;
const r = 8;
const p = 3;
const hashParameters = ['scrypt', N, r, p].join('$');
const saltSize = 16;
const keySize = 64;

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keySize, { N, r, p, maxmem: 64 * 1024 * 1024 }, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(saltSize);
  const key = await deriveKey(password, salt);
  return [hashParameters, salt.toString('base64url'), key.toString('base64url')].join('$');
}

export async function verifyPassword(password: string, hash: string | null): Promise<boolean> {
  const [algorithm, cost, blockSize, parallelism, encodedSalt, encodedKey, extra] = (hash ?? '').split('$');
  if ([algorithm, cost, blockSize, parallelism].join('$') !== hashParameters || !encodedSalt || !encodedKey || extra !== undefined) {
    await deriveKey(password, Buffer.alloc(saltSize));
    return false;
  }

  const salt = Buffer.from(encodedSalt, 'base64url');
  const key = Buffer.from(encodedKey, 'base64url');
  if (salt.length !== saltSize || key.length !== keySize || salt.toString('base64url') !== encodedSalt || key.toString('base64url') !== encodedKey) {
    await deriveKey(password, Buffer.alloc(saltSize));
    return false;
  }

  return timingSafeEqual(await deriveKey(password, salt), key);
}
