import crypto from 'crypto';
import { describe, expect, it } from 'vitest';
import { decrypt, decryptJson, encrypt, encryptJson, hashIp } from '../../src/lib/crypto';
import { base32Decode, base32Encode, generateRecoveryCodes, normalizeRecoveryCode, totpAt, verifyTotp } from '../../src/lib/totp';

describe('field encryption (AES-256-GCM)', () => {
  it('round-trips text with the current key version', () => {
    const c = encrypt('cerita rahasia ✓');
    expect(c.startsWith('v2:')).toBe(true);
    expect(decrypt(c)).toBe('cerita rahasia ✓');
  });

  it('uses a fresh IV per encryption', () => {
    expect(encrypt('sama')).not.toBe(encrypt('sama'));
  });

  it('still decrypts data written with an older key (rotation)', () => {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', Buffer.alloc(32, 7), iv);
    const ct = Buffer.concat([cipher.update('lama', 'utf8'), cipher.final()]);
    const payload = `v1:${iv.toString('base64')}:${cipher.getAuthTag().toString('base64')}:${ct.toString('base64')}`;
    expect(decrypt(payload)).toBe('lama');
  });

  it('rejects tampered ciphertext', () => {
    const [v, iv, tag, ct] = encrypt('data').split(':');
    const flipped = Buffer.from(ct, 'base64');
    flipped[0] ^= 0xff;
    expect(() => decrypt([v, iv, tag, flipped.toString('base64')].join(':'))).toThrow();
  });

  it('rejects unknown key versions', () => {
    const [, iv, tag, ct] = encrypt('data').split(':');
    expect(() => decrypt(['v9', iv, tag, ct].join(':'))).toThrow();
  });

  it('round-trips JSON', () => {
    expect(decryptJson(encryptJson({ score: 12, answers: [1, 2] }))).toEqual({ score: 12, answers: [1, 2] });
  });

  it('hashes IPs irreversibly and consistently', () => {
    expect(hashIp('1.2.3.4')).toBe(hashIp('1.2.3.4'));
    expect(hashIp('1.2.3.4')).not.toContain('1.2.3.4');
    expect(hashIp(undefined)).toBeNull();
  });
});

describe('TOTP two-step verification (RFC 6238)', () => {
  // RFC 6238 appendix B SHA-1 seed, truncated to the 6 digits authenticator apps show.
  const secret = base32Encode(Buffer.from('12345678901234567890'));

  it('encodes the RFC seed and round-trips base32', () => {
    expect(secret).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(base32Decode(secret).toString()).toBe('12345678901234567890');
  });

  it.each([
    [59, '287082'],
    [1111111109, '081804'],
    [1234567890, '005924'],
    [2000000000, '279037'],
  ])('matches the RFC test vector at T=%i', (t, code) => {
    expect(totpAt(secret, Math.floor(t / 30))).toBe(code);
  });

  it('accepts one step of clock drift, returns the step for replay protection, and rejects the rest', () => {
    const now = 1_234_567_890_000;
    const step = Math.floor(now / 30_000);
    expect(verifyTotp(secret, totpAt(secret, step), now)).toBe(step);
    expect(verifyTotp(secret, totpAt(secret, step - 1), now)).toBe(step - 1);
    expect(verifyTotp(secret, totpAt(secret, step + 2), now)).toBeNull();
    expect(verifyTotp(secret, '12345', now)).toBeNull();
    expect(verifyTotp(secret, 'abcdef', now)).toBeNull();
  });

  it('creates distinct recovery codes that survive casual typing differences', () => {
    const codes = generateRecoveryCodes();
    expect(new Set(codes).size).toBe(10);
    expect(codes[0]).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}$/);
    expect(normalizeRecoveryCode(` ${codes[0].toUpperCase()} `)).toBe(codes[0].replace('-', ''));
  });
});
