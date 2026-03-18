import { ServerConfig } from "../config.js";
import { transferFiles, remoteExec } from "../ssh.js";

export interface DeployResult {
  steps: { name: string; success: boolean; output: string }[];
  overallSuccess: boolean;
}

/**
 * Orchestrated deploy: sync files → build → restart → fetch logs.
 */
export async function deploy(
  config: ServerConfig,
  options: {
    localPath: string;
    remotePath?: string;
    buildCommand?: string;
    restartCommand?: string;
    logLines?: number;
    exclude?: string[];
    composeFile?: string;
  },
): Promise<DeployResult> {
  const remotePath = options.remotePath ?? config.remotePath;
  const steps: DeployResult["steps"] = [];

  // Step 1: Sync files
  const sync = await transferFiles(options.localPath, remotePath, config, {
    exclude: options.exclude,
  });
  steps.push({
    name: "File sync",
    success: sync.exitCode === 0,
    output: sync.stdout + sync.stderr,
  });
  if (sync.exitCode !== 0) {
    return { steps, overallSuccess: false };
  }

  // Step 2: Build (optional)
  if (options.buildCommand) {
    const build = await remoteExec(
      `cd '${remotePath.replace(/'/g, "'\\''")}' && ${options.buildCommand}`,
      config,
      600_000,
    );
    steps.push({
      name: "Build",
      success: build.exitCode === 0,
      output: build.stdout + build.stderr,
    });
    if (build.exitCode !== 0) {
      return { steps, overallSuccess: false };
    }
  }

  // Step 3: Restart
  const restartCmd = options.restartCommand
    ?? `cd '${remotePath.replace(/'/g, "'\\''")}' && docker compose${options.composeFile ? ` -f '${options.composeFile}'` : ""} up -d --build`;
  const restart = await remoteExec(restartCmd, config, 600_000);
  steps.push({
    name: "Restart",
    success: restart.exitCode === 0,
    output: restart.stdout + restart.stderr,
  });
  if (restart.exitCode !== 0) {
    return { steps, overallSuccess: false };
  }

  // Step 4: Fetch logs
  const logLines = options.logLines ?? 50;
  const logCmd = `cd '${remotePath.replace(/'/g, "'\\''")}' && docker compose${options.composeFile ? ` -f '${options.composeFile}'` : ""} logs --tail ${logLines} 2>&1`;
  const logs = await remoteExec(logCmd, config);
  steps.push({
    name: "Fetch logs",
    success: logs.exitCode === 0,
    output: logs.stdout + logs.stderr,
  });

  return {
    steps,
    overallSuccess: steps.every((s) => s.success),
  };
}
