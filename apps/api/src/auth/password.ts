import { randomBytes, scrypt } from 'node:crypto';

const N = 2 ** 15;
const r = 8;
const p = 3;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N, r, p, maxmem: 64 * 1024 * 1024 }, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });

  return ['scrypt', N, r, p, salt.toString('base64url'), key.toString('base64url')].join('$');
}
