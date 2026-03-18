import { ServerConfig } from "../config.js";
import { remoteExec, ExecResult } from "../ssh.js";

/** Execute an arbitrary command on the remote server */
export async function executeCommand(
  config: ServerConfig,
  command: string,
  workingDir?: string,
  timeoutMs?: number,
): Promise<ExecResult> {
  let cmd = command;
  if (workingDir) {
    cmd = `cd '${workingDir.replace(/'/g, "'\\''")}' && ${command}`;
  }
  return remoteExec(cmd, config, timeoutMs);
}
