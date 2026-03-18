import { ServerConfig } from "../config.js";
import { remoteExec, ExecResult } from "../ssh.js";

/** Fetch logs from a container */
export async function fetchLogs(
  config: ServerConfig,
  container: string,
  options: {
    lines?: number;
    since?: string;
    until?: string;
    follow?: boolean;
    timestamps?: boolean;
  } = {},
): Promise<ExecResult> {
  const lines = options.lines ?? config.defaultLogLines;
  let cmd = `docker logs --tail ${lines}`;
  if (options.since) cmd += ` --since '${options.since}'`;
  if (options.until) cmd += ` --until '${options.until}'`;
  if (options.timestamps) cmd += " -t";
  // Note: --follow is not practical over non-interactive SSH, so we cap output
  cmd += ` '${container.replace(/'/g, "'\\''")}'`;

  // Combine stdout and stderr (docker logs outputs to both)
  cmd += " 2>&1";

  return remoteExec(cmd, config);
}

/** Fetch docker compose logs for a project */
export async function fetchComposeLogs(
  config: ServerConfig,
  path: string,
  options: {
    service?: string;
    lines?: number;
    since?: string;
    timestamps?: boolean;
    file?: string;
  } = {},
): Promise<ExecResult> {
  const lines = options.lines ?? config.defaultLogLines;
  let cmd = `cd '${path.replace(/'/g, "'\\''")}'`;
  cmd += " && docker compose";
  if (options.file) cmd += ` -f '${options.file.replace(/'/g, "'\\''")}'`;
  cmd += ` logs --tail ${lines}`;
  if (options.since) cmd += ` --since '${options.since}'`;
  if (options.timestamps) cmd += " -t";
  if (options.service) cmd += ` '${options.service.replace(/'/g, "'\\''")}'`;
  cmd += " 2>&1";
  return remoteExec(cmd, config);
}
