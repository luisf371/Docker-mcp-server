import { execFile } from "node:child_process";
import { ServerConfig } from "./config.js";

export interface ExecResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

/**
 * Build the base SSH command arguments for the configured remote host.
 */
function sshArgs(config: ServerConfig): string[] {
  const args: string[] = [
    "-o", "StrictHostKeyChecking=accept-new",
    "-o", `ConnectTimeout=${config.sshTimeout}`,
    "-p", String(config.sshPort),
  ];
  if (config.sshKeyPath) {
    args.push("-i", config.sshKeyPath);
  }
  return args;
}

/**
 * Execute a command on the remote server over SSH.
 */
export function remoteExec(
  command: string,
  config: ServerConfig,
  timeoutMs: number = 120_000,
): Promise<ExecResult> {
  return new Promise((resolve, reject) => {
    const args = [...sshArgs(config), config.sshHost, command];
    const proc = execFile("ssh", args, {
      maxBuffer: 10 * 1024 * 1024, // 10 MB
      timeout: timeoutMs,
    }, (error, stdout, stderr) => {
      if (error && !("code" in error)) {
        reject(error);
        return;
      }
      resolve({
        stdout: stdout ?? "",
        stderr: stderr ?? "",
        exitCode: (error as NodeJS.ErrnoException & { code?: number })?.code
          ? (proc.exitCode ?? 1)
          : (proc.exitCode ?? 0),
      });
    });
  });
}

/**
 * Transfer files to the remote server using rsync over SSH.
 * Falls back to scp if rsync is not available.
 */
export function transferFiles(
  localPath: string,
  remotePath: string,
  config: ServerConfig,
  options: { delete?: boolean; exclude?: string[] } = {},
): Promise<ExecResult> {
  return new Promise((resolve, reject) => {
    const sshCmd = `ssh ${sshArgs(config).join(" ")}`;
    const args: string[] = [
      "-avz",
      "--progress",
      "-e", sshCmd,
    ];
    if (options.delete) {
      args.push("--delete");
    }
    if (options.exclude) {
      for (const pattern of options.exclude) {
        args.push("--exclude", pattern);
      }
    }
    // Ensure trailing slash on localPath for directory contents
    const src = localPath.endsWith("/") ? localPath : `${localPath}/`;
    args.push(src, `${config.sshHost}:${remotePath}`);

    execFile("rsync", args, {
      maxBuffer: 10 * 1024 * 1024,
      timeout: 300_000, // 5 min for file transfer
    }, (error, stdout, stderr) => {
      if (error && (error as NodeJS.ErrnoException).code === "ENOENT") {
        // rsync not found, fall back to scp
        return scpFallback(localPath, remotePath, config)
          .then(resolve)
          .catch(reject);
      }
      resolve({
        stdout: stdout ?? "",
        stderr: stderr ?? "",
        exitCode: error ? 1 : 0,
      });
    });
  });
}

function scpFallback(
  localPath: string,
  remotePath: string,
  config: ServerConfig,
): Promise<ExecResult> {
  return new Promise((resolve, reject) => {
    const args: string[] = [
      "-r",
      "-o", "StrictHostKeyChecking=accept-new",
      "-o", `ConnectTimeout=${config.sshTimeout}`,
      "-P", String(config.sshPort),
    ];
    if (config.sshKeyPath) {
      args.push("-i", config.sshKeyPath);
    }
    args.push(localPath, `${config.sshHost}:${remotePath}`);

    execFile("scp", args, {
      maxBuffer: 10 * 1024 * 1024,
      timeout: 300_000,
    }, (error, stdout, stderr) => {
      if (error && !("code" in error)) {
        reject(error);
        return;
      }
      resolve({
        stdout: stdout ?? "",
        stderr: stderr ?? "",
        exitCode: error ? 1 : 0,
      });
    });
  });
}
