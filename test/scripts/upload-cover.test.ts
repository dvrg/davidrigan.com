import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  buildCoverSnippet,
  buildVercelArgs,
  extractBlobUrl,
  formatBytes,
  loadEnvToken,
  parseArgs,
} from '@/scripts/upload-cover.mjs'

describe('parseArgs', () => {
  it('parses defaults and positional args', () => {
    expect(parseArgs(['./photo.png', 'salak-ii-2180-mdpl'])).toEqual({
      input: './photo.png',
      slug: 'salak-ii-2180-mdpl',
      width: 1200,
      quality: 80,
      format: 'jpeg',
      dryRun: false,
      vercelOptimize: false,
      help: false,
    })
  })

  it('parses custom flags, --dry-run, and --vercel-optimize', () => {
    expect(
      parseArgs([
        'https://example.com/hero.png',
        'my-post',
        '--width',
        '800',
        '--quality=75',
        '--format',
        'webp',
        '--dry-run',
        '--vercel-optimize',
      ]),
    ).toEqual({
      input: 'https://example.com/hero.png',
      slug: 'my-post',
      width: 800,
      quality: 75,
      format: 'webp',
      dryRun: true,
      vercelOptimize: true,
      help: false,
    })
  })

  it('returns help=true without requiring positional args', () => {
    expect(parseArgs(['--help']).help).toBe(true)
  })

  it('rejects invalid slugs', () => {
    expect(() => parseArgs(['./a.jpg', 'Invalid_Slug!'])).toThrow(
      /Invalid slug/,
    )
  })

  it('rejects invalid format', () => {
    expect(() =>
      parseArgs(['./a.jpg', 'valid-slug', '--format', 'png']),
    ).toThrow(/Invalid format/)
  })

  it('rejects remote URLs unless --vercel-optimize is passed', () => {
    expect(() =>
      parseArgs(['https://example.com/photo.jpg', 'valid-slug']),
    ).toThrow(/--vercel-optimize/)
  })
})

describe('loadEnvToken', () => {
  const tempDirs: string[] = []

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()
      if (dir) {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    }
  })

  it('returns BLOB_READ_WRITE_TOKEN from env directly when set', () => {
    expect(
      loadEnvToken('/nonexistent', { BLOB_READ_WRITE_TOKEN: 'env_tok' }),
    ).toBe('env_tok')
  })

  it('reads quoted token from .env.local before .env', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'env-test-'))
    tempDirs.push(dir)
    fs.writeFileSync(
      path.join(dir, '.env.local'),
      '# comment\nBLOB_READ_WRITE_TOKEN="local_tok"\n',
    )
    fs.writeFileSync(path.join(dir, '.env'), 'BLOB_READ_WRITE_TOKEN=fallback\n')

    expect(loadEnvToken(dir, {})).toBe('local_tok')
  })

  it('falls back to .env when .env.local is absent', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'env-test-'))
    tempDirs.push(dir)
    fs.writeFileSync(
      path.join(dir, '.env'),
      "BLOB_READ_WRITE_TOKEN='dot_env'\n",
    )

    expect(loadEnvToken(dir, {})).toBe('dot_env')
  })

  it('returns undefined when no token exists', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'env-test-'))
    tempDirs.push(dir)

    expect(loadEnvToken(dir, {})).toBeUndefined()
  })
})

describe('buildVercelArgs', () => {
  it('builds blob put args with rwToken when provided', () => {
    expect(
      buildVercelArgs({
        filePath: '/tmp/cover.jpg',
        slug: 'salak-ii-2180-mdpl',
        format: 'jpeg',
        width: 1200,
        quality: 80,
        vercelOptimize: false,
        rwToken: 'tok_123',
      }),
    ).toEqual([
      'blob',
      'put',
      '/tmp/cover.jpg',
      '--pathname',
      'blog/salak-ii-2180-mdpl/cover.jpg',
      '--access',
      'public',
      '--add-random-suffix',
      '--rw-token',
      'tok_123',
    ])
  })

  it('builds blob put args without rwToken when omitted', () => {
    expect(
      buildVercelArgs({
        filePath: '/tmp/cover.webp',
        slug: 'my-post',
        format: 'webp',
        width: 1200,
        quality: 80,
        vercelOptimize: false,
      }),
    ).toEqual([
      'blob',
      'put',
      '/tmp/cover.webp',
      '--pathname',
      'blog/my-post/cover.webp',
      '--access',
      'public',
      '--add-random-suffix',
    ])
  })

  it('builds blob put-image args when vercelOptimize is enabled', () => {
    expect(
      buildVercelArgs({
        filePath: 'https://example.com/hero.png',
        slug: 'my-post',
        format: 'webp',
        width: 800,
        quality: 75,
        vercelOptimize: true,
      }),
    ).toEqual([
      'blob',
      'put-image',
      'https://example.com/hero.png',
      '--pathname',
      'blog/my-post/cover.webp',
      '--width',
      '800',
      '--quality',
      '75',
      '--format',
      'webp',
      '--access',
      'public',
      '--add-random-suffix',
      '--json',
    ])
  })
})

describe('extractBlobUrl', () => {
  const url =
    'https://srre0j7eaor7spzn.public.blob.vercel-storage.com/blog/test/cover-abc.jpg'

  it('parses JSON output from put-image', () => {
    expect(extractBlobUrl(JSON.stringify({ url }))).toBe(url)
  })

  it('extracts URL from plain stdout', () => {
    expect(extractBlobUrl(`Success! ${url}\n`)).toBe(url)
  })

  it('falls back to stderr when stdout has no URL', () => {
    expect(extractBlobUrl('', `Uploaded: ${url}\n`)).toBe(url)
  })
})

describe('formatBytes & buildCoverSnippet', () => {
  it('formats B, KB, and MB cleanly', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(2048)).toBe('2.0 KB')
    expect(formatBytes(3417943)).toBe('3.26 MB')
  })

  it('renders MDX <Cover /> and metadata snippet with dimensions', () => {
    const snippet = buildCoverSnippet({
      url: 'https://example.com/cover.jpg',
      slug: 'salak-ii',
      width: 1200,
      height: 1600,
    })
    expect(snippet).toContain('src="https://example.com/cover.jpg"')
    expect(snippet).toContain('width={1200}')
    expect(snippet).toContain('height={1600}')
    expect(snippet).toContain('width: 1200')
    expect(snippet).toContain('height: 1600')
  })
})
