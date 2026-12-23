import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const IS_VERCEL = Boolean(
  process.env.VERCEL ||
    process.env.VERCEL_ENV ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.cwd().startsWith("/var/task")
);

/**
 * Returns a writable directory for runtime data files.
 * - Locally: uses `<project>/data` so existing workbooks are used directly.
 * - On Vercel: `/var/task` is read-only, so uses `/tmp/levroun-saleshub-data`.
 *   Note: `/tmp` on Vercel is ephemeral across cold starts / redeploys.
 */
export function getDataDir(): string {
  if (IS_VERCEL) {
    const dir = path.join(os.tmpdir(), "levroun-saleshub-data");
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    return dir;
  }
  const dir = path.join(process.cwd(), "data");
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

/**
 * Resolves a file path inside the writable data directory.
 * On Vercel, if a bundled copy exists in `<project>/data/<relative>`, it is
 * copied into `/tmp` on first access so read/write routes never hit EROFS.
 */
export function resolveWritableDataFile(relativePath: string): string {
  const target = path.join(getDataDir(), relativePath);
  const targetDir = path.dirname(target);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  if (IS_VERCEL && !fs.existsSync(target)) {
    const bundled = path.join(process.cwd(), "data", relativePath);
    if (fs.existsSync(bundled)) {
      try {
        fs.copyFileSync(bundled, target);
      } catch {
        // leave missing; caller will initialize a fresh file
      }
    }
  }
  return target;
}

export function getProposalUploadsDir(): string {
  const dir = path.join(getDataDir(), "uploads", "proposals");
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}
