import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const BLOB_URL_REGEX =
  /https:\/\/[^\s"'`]+public\.blob\.vercel-storage\.com[^\s"'`]*/
const GENERIC_URL_REGEX = /https:\/\/[^\s"'`]+/

export const USAGE = `Usage:
  npm run upload-cover -- <file-or-url> <slug> [options]

Options:
  --width <number>     Target max width in pixels (1-8192, default: 1200)
  --quality <number>   Image quality (1-100, default: 80)
  --format <format>    Output format: jpeg or webp (default: jpeg)
  --vercel-optimize    Use \`vercel blob put-image\` instead of local compression
  --dry-run            Compress locally and print the Vercel CLI command without uploading
  --help, -h           Show this help message
`

/**
 * @typedef {'jpeg' | 'webp'} ImageFormat
 */

/**
 * @typedef {object} ParsedArgs
 * @property {string} input
 * @property {string} slug
 * @property {number} width
 * @property {number} quality
 * @property {ImageFormat} format
 * @property {boolean} dryRun
 * @property {boolean} vercelOptimize
 * @property {boolean} help
 */

/**
 * Parse and validate CLI arguments for upload-cover.
 * @param {string[]} argv
 * @returns {ParsedArgs}
 */
export function parseArgs(argv) {
  /** @type {string[]} */
  const positional = []
  let width = 1200
  let quality = 80
  /** @type {ImageFormat} */
  let format = 'jpeg'
  let dryRun = false
  let vercelOptimize = false
  let help = false

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--help' || arg === '-h') {
      help = true
    } else if (arg === '--dry-run') {
      dryRun = true
    } else if (arg === '--vercel-optimize') {
      vercelOptimize = true
    } else if (arg === '--width') {
      const next = argv[++i]
      if (next === undefined) {
        throw new Error('Missing value for --width')
      }
      width = Number(next)
    } else if (arg.startsWith('--width=')) {
      width = Number(arg.slice('--width='.length))
    } else if (arg === '--quality') {
      const next = argv[++i]
      if (next === undefined) {
        throw new Error('Missing value for --quality')
      }
      quality = Number(next)
    } else if (arg.startsWith('--quality=')) {
      quality = Number(arg.slice('--quality='.length))
    } else if (arg === '--format') {
      const next = argv[++i]
      if (next === undefined) {
        throw new Error('Missing value for --format')
      }
      format = /** @type {ImageFormat} */ (next)
    } else if (arg.startsWith('--format=')) {
      format = /** @type {ImageFormat} */ (arg.slice('--format='.length))
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`)
    } else {
      positional.push(arg)
    }
  }

  if (help) {
    return {
      input: positional[0] ?? '',
      slug: positional[1] ?? '',
      width,
      quality,
      format,
      dryRun,
      vercelOptimize,
      help: true,
    }
  }

  if (positional.length < 2) {
    throw new Error('Both <file-or-url> and <slug> are required.')
  }

  const [input, slug] = positional

  if (!SLUG_REGEX.test(slug)) {
    throw new Error(
      `Invalid slug "${slug}". Expected lowercase alphanumeric words separated by hyphens (e.g. salak-ii-2180-mdpl).`,
    )
  }

  if (!Number.isInteger(width) || width < 1 || width > 8192) {
    throw new Error(
      `Invalid width "${width}". Expected an integer between 1 and 8192.`,
    )
  }

  if (!Number.isInteger(quality) || quality < 1 || quality > 100) {
    throw new Error(
      `Invalid quality "${quality}". Expected an integer between 1 and 100.`,
    )
  }

  if (format !== 'jpeg' && format !== 'webp') {
    throw new Error(`Invalid format "${format}". Expected "jpeg" or "webp".`)
  }

  if (/^https?:\/\//i.test(input) && !vercelOptimize) {
    throw new Error(
      'Remote URL inputs require --vercel-optimize (to use `vercel blob put-image`).',
    )
  }

  return {
    input,
    slug,
    width,
    quality,
    format,
    dryRun,
    vercelOptimize,
    help: false,
  }
}

/**
 * Load BLOB_READ_WRITE_TOKEN from process env, `.env.local`, or `.env`.
 * @param {string} cwd
 * @param {Record<string, string | undefined>} [env]
 * @returns {string | undefined}
 */
export function loadEnvToken(cwd, env = process.env) {
  if (env.BLOB_READ_WRITE_TOKEN) {
    return env.BLOB_READ_WRITE_TOKEN
  }

  for (const filename of ['.env.local', '.env']) {
    const filePath = path.join(cwd, filename)
    if (!fs.existsSync(filePath)) {
      continue
    }
    const content = fs.readFileSync(filePath, 'utf8')
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim()
      if (!line || line.startsWith('#')) {
        continue
      }
      const match = line.match(/^BLOB_READ_WRITE_TOKEN\s*=\s*(.+)$/)
      if (!match) {
        continue
      }
      let value = match[1].trim()
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1)
      }
      if (value) {
        return value
      }
    }
  }

  return undefined
}

/**
 * Format a byte count into a human-readable string.
 * @param {number} bytes
 * @returns {string}
 */
export function formatBytes(bytes) {
  if (bytes < 1024) {
    return `${bytes} B`
  }
  const kb = bytes / 1024
  if (kb < 1024) {
    return `${kb.toFixed(1)} KB`
  }
  const mb = kb / 1024
  return `${mb.toFixed(2)} MB`
}

/**
 * Build arguments for the Vercel CLI `blob` command.
 * @param {object} params
 * @param {string} params.filePath
 * @param {string} params.slug
 * @param {ImageFormat} params.format
 * @param {number} params.width
 * @param {number} params.quality
 * @param {boolean} params.vercelOptimize
 * @param {string} [params.rwToken]
 * @returns {string[]}
 */
export function buildVercelArgs({
  filePath,
  slug,
  format,
  width,
  quality,
  vercelOptimize,
  rwToken,
}) {
  const ext = format === 'jpeg' ? 'jpg' : 'webp'
  const pathname = `blog/${slug}/cover.${ext}`

  if (vercelOptimize) {
    return [
      'blob',
      'put-image',
      filePath,
      '--pathname',
      pathname,
      '--width',
      String(width),
      '--quality',
      String(quality),
      '--format',
      format,
      '--access',
      'public',
      '--add-random-suffix',
      '--json',
    ]
  }

  const args = [
    'blob',
    'put',
    filePath,
    '--pathname',
    pathname,
    '--access',
    'public',
    '--add-random-suffix',
  ]

  if (rwToken) {
    args.push('--rw-token', rwToken)
  }

  return args
}

/**
 * Extract the uploaded Vercel Blob URL from Vercel CLI output.
 * @param {string} stdout
 * @param {string} [stderr]
 * @returns {string | undefined}
 */
export function extractBlobUrl(stdout, stderr = '') {
  const trimmed = stdout.trim()
  if (trimmed.startsWith('{')) {
    try {
      const parsed = /** @type {{ url?: unknown }} */ (JSON.parse(trimmed))
      if (typeof parsed.url === 'string' && parsed.url) {
        return parsed.url
      }
    } catch {
      // Fall through to regex matching
    }
  }

  const blobStdoutMatch = stdout.match(BLOB_URL_REGEX)
  if (blobStdoutMatch) {
    return blobStdoutMatch[0]
  }

  const blobStderrMatch = stderr.match(BLOB_URL_REGEX)
  if (blobStderrMatch) {
    return blobStderrMatch[0]
  }

  const genericMatch = stdout.match(GENERIC_URL_REGEX)
  return genericMatch ? genericMatch[0] : undefined
}

/**
 * Build a ready-to-paste MDX <Cover /> and openGraph metadata snippet.
 * @param {object} params
 * @param {string} params.url
 * @param {string} params.slug
 * @param {number} [params.width]
 * @param {number} [params.height]
 * @returns {string}
 */
export function buildCoverSnippet({ url, slug, width, height }) {
  const dimensionLines =
    width !== undefined && height !== undefined
      ? `\n  width={${width}}\n  height={${height}}`
      : ''

  const ogDimensions =
    width !== undefined && height !== undefined
      ? `\n      width: ${width},\n      height: ${height},`
      : ''

  return `<Cover
  src="${url}"
  alt="${slug} cover"
  caption="${slug}"${dimensionLines}
/>

// Metadata snippet:
openGraph: {
  images: [
    {
      url: '${url}',${ogDimensions}
      alt: '${slug} cover',
    },
  ],
},
twitter: {
  card: 'summary_large_image',
  images: ['${url}'],
},`
}

/**
 * Resolve the Vercel CLI binary (`vercel` if on PATH, otherwise `npx --yes vercel@latest`).
 * @returns {{ command: string, prefixArgs: string[] }}
 */
function resolveVercelBin() {
  try {
    execFileSync('which', ['vercel'], { stdio: 'ignore' })
    return { command: 'vercel', prefixArgs: [] }
  } catch {
    return { command: 'npx', prefixArgs: ['--yes', 'vercel@latest'] }
  }
}

/**
 * Read image pixel dimensions using macOS `sips`.
 * @param {string} filePath
 * @returns {{ width: number, height: number } | undefined}
 */
function readDimensionsWithSips(filePath) {
  const res = spawnSync(
    'sips',
    ['-g', 'pixelWidth', '-g', 'pixelHeight', filePath],
    { encoding: 'utf8' },
  )
  if (res.status !== 0) {
    return undefined
  }
  const widthMatch = res.stdout.match(/pixelWidth:\s*(\d+)/)
  const heightMatch = res.stdout.match(/pixelHeight:\s*(\d+)/)
  if (!widthMatch || !heightMatch) {
    return undefined
  }
  return {
    width: Number(widthMatch[1]),
    height: Number(heightMatch[1]),
  }
}

/**
 * Run local optimization and upload via Vercel CLI.
 */
function main() {
  let options
  try {
    options = parseArgs(process.argv.slice(2))
  } catch (err) {
    console.error(`Error: ${err instanceof Error ? err.message : String(err)}`)
    console.error(`\n${USAGE}`)
    process.exit(1)
  }

  if (options.help) {
    console.log(USAGE)
    process.exit(0)
  }

  const cwd = process.cwd()
  const rwToken = loadEnvToken(cwd)
  const vercelBin = resolveVercelBin()

  if (options.vercelOptimize) {
    const cliArgs = buildVercelArgs({
      filePath: options.input,
      slug: options.slug,
      format: options.format,
      width: options.width,
      quality: options.quality,
      vercelOptimize: true,
    })

    if (options.dryRun) {
      console.log(
        `[dry-run] Would run: ${vercelBin.command} ${[...vercelBin.prefixArgs, ...cliArgs].join(' ')}`,
      )
      process.exit(0)
    }

    const result = spawnSync(
      vercelBin.command,
      [...vercelBin.prefixArgs, ...cliArgs],
      { encoding: 'utf8' },
    )
    if (result.status !== 0) {
      console.error(result.stderr || result.stdout || 'Vercel upload failed.')
      process.exit(result.status ?? 1)
    }

    const url = extractBlobUrl(result.stdout, result.stderr)
    if (!url) {
      console.error('Upload succeeded, but could not parse Blob URL:')
      console.error(result.stdout)
      process.exit(1)
    }

    console.log(`\nUploaded URL:\n${url}\n`)
    console.log(buildCoverSnippet({ url, slug: options.slug }))
    return
  }

  const resolvedInput = path.resolve(cwd, options.input)
  if (!fs.existsSync(resolvedInput)) {
    console.error(`Error: Input file not found: ${resolvedInput}`)
    process.exit(1)
  }

  const originalSize = fs.statSync(resolvedInput).size
  const sourceDims = readDimensionsWithSips(resolvedInput)
  if (!sourceDims) {
    console.error(
      `Error: Could not read image dimensions with sips for ${resolvedInput}`,
    )
    process.exit(1)
  }

  const targetWidth = Math.min(sourceDims.width, options.width)
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'upload-cover-'))
  const ext = options.format === 'jpeg' ? 'jpg' : 'webp'
  const tmpOut = path.join(tmpDir, `cover.${ext}`)

  try {
    if (options.format === 'jpeg') {
      const sipsArgs = []
      if (sourceDims.width > targetWidth) {
        sipsArgs.push('--resampleWidth', String(targetWidth))
      }
      sipsArgs.push(
        '-s',
        'format',
        'jpeg',
        '-s',
        'formatOptions',
        String(options.quality),
        resolvedInput,
        '--out',
        tmpOut,
      )
      const res = spawnSync('sips', sipsArgs, { encoding: 'utf8' })
      if (res.status !== 0) {
        console.error(res.stderr || res.stdout || 'sips compression failed.')
        process.exit(res.status ?? 1)
      }
    } else {
      const cwebpArgs = ['-q', String(options.quality)]
      if (sourceDims.width > targetWidth) {
        cwebpArgs.push('-resize', String(targetWidth), '0')
      }
      cwebpArgs.push(resolvedInput, '-o', tmpOut)
      const res = spawnSync('cwebp', cwebpArgs, { encoding: 'utf8' })
      if (res.status !== 0) {
        console.error(res.stderr || res.stdout || 'cwebp compression failed.')
        process.exit(res.status ?? 1)
      }
    }

    const compressedSize = fs.statSync(tmpOut).size
    const outDims =
      options.format === 'jpeg'
        ? readDimensionsWithSips(tmpOut)
        : (readDimensionsWithSips(tmpOut) ?? {
            width: targetWidth,
            height: Math.round(
              sourceDims.height * (targetWidth / sourceDims.width),
            ),
          })

    const finalWidth = outDims?.width ?? targetWidth
    const finalHeight =
      outDims?.height ??
      Math.round(sourceDims.height * (targetWidth / sourceDims.width))

    const deltaPct =
      originalSize > 0
        ? (((compressedSize - originalSize) / originalSize) * 100).toFixed(1)
        : '0.0'
    const signedDelta = Number(deltaPct) > 0 ? `+${deltaPct}%` : `${deltaPct}%`

    console.log(
      `Optimized ${path.basename(resolvedInput)}: ${formatBytes(originalSize)} -> ${formatBytes(compressedSize)} (${signedDelta}) | ${finalWidth}x${finalHeight}`,
    )

    const cliArgs = buildVercelArgs({
      filePath: tmpOut,
      slug: options.slug,
      format: options.format,
      width: finalWidth,
      quality: options.quality,
      vercelOptimize: false,
      rwToken,
    })

    if (options.dryRun) {
      const displayArgs = cliArgs.map((arg, idx) =>
        cliArgs[idx - 1] === '--rw-token' ? '***' : arg,
      )
      console.log(
        `[dry-run] Would run: ${vercelBin.command} ${[...vercelBin.prefixArgs, ...displayArgs].join(' ')}`,
      )
      return
    }

    const uploadResult = spawnSync(
      vercelBin.command,
      [...vercelBin.prefixArgs, ...cliArgs],
      { encoding: 'utf8' },
    )
    if (uploadResult.status !== 0) {
      console.error(
        uploadResult.stderr || uploadResult.stdout || 'Vercel upload failed.',
      )
      process.exit(uploadResult.status ?? 1)
    }

    const url = extractBlobUrl(uploadResult.stdout, uploadResult.stderr)
    if (!url) {
      console.error('Upload succeeded, but could not parse Blob URL:')
      console.error(uploadResult.stdout)
      process.exit(1)
    }

    console.log(`\nUploaded URL:\n${url}\n`)
    console.log(
      buildCoverSnippet({
        url,
        slug: options.slug,
        width: finalWidth,
        height: finalHeight,
      }),
    )
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
}

const isEntrypoint =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href

if (isEntrypoint) {
  main()
}
