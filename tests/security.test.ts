import { beforeAll, describe, expect, it } from 'vitest';

beforeAll(() => {
  process.env.TRACKING_SECRET = 'test-secret-test-secret-test-secret-1234';
});

describe('guest tracking grants', () => {
  it('accepts a fresh grant for the right order only', async () => {
    const { signGrant, verifyGrant } = await import('@/lib/security');
    const grant = signGrant('FH-001001', 60);
    expect(verifyGrant(grant, 'FH-001001')).toBe(true);
    expect(verifyGrant(grant, 'FH-001002')).toBe(false);
  });

  it('rejects tampered, expired and missing grants', async () => {
    const { signGrant, verifyGrant } = await import('@/lib/security');
    const grant = signGrant('FH-001001', 60);
    expect(verifyGrant(grant.slice(0, -2) + 'xx', 'FH-001001')).toBe(false);
    expect(verifyGrant(signGrant('FH-001001', -10), 'FH-001001')).toBe(false);
    expect(verifyGrant(undefined, 'FH-001001')).toBe(false);
    expect(verifyGrant('garbage', 'FH-001001')).toBe(false);
  });
});

describe('file type detection (by content, not name)', () => {
  it('recognises real images and PDFs', async () => {
    const { sniffMime } = await import('@/lib/security');
    const pad = Buffer.alloc(16);
    expect(sniffMime(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), pad]))).toBe('image/jpeg');
    expect(sniffMime(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), pad]))).toBe('image/png');
    expect(sniffMime(Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), pad]))).toBe('image/webp');
    expect(sniffMime(Buffer.concat([Buffer.from('%PDF-1.7'), pad]))).toBe('application/pdf');
  });

  it('rejects anything else, including scripts renamed to .jpg', async () => {
    const { sniffMime } = await import('@/lib/security');
    expect(sniffMime(Buffer.from('<script>alert(1)</script>'))).toBeNull();
    expect(sniffMime(Buffer.from('MZ' + 'x'.repeat(30)))).toBeNull();
    expect(sniffMime(Buffer.alloc(4))).toBeNull();
  });
});

describe('hashing helpers', () => {
  it('safeEqual compares in constant time and handles length differences', async () => {
    const { safeEqual, sha256 } = await import('@/lib/security');
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
    expect(sha256('a')).toHaveLength(64);
  });
});
