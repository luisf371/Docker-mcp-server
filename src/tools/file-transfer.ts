import { ServerConfig } from "../config.js";
import { transferFiles, ExecResult } from "../ssh.js";

/** Sync local files to the remote server */
export async function syncFiles(
  config: ServerConfig,
  localPath: string,
  remotePath?: string,
  options: {
    delete?: boolean;
    exclude?: string[];
  } = {},
): Promise<ExecResult> {
  const dest = remotePath ?? config.remotePath;
  return transferFiles(localPath, dest, config, options);
}
