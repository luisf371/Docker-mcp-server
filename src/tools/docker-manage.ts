import { ServerConfig } from "../config.js";
import { remoteExec, ExecResult } from "../ssh.js";

/** List all containers (optionally only running) */
export async function listContainers(
  config: ServerConfig,
  all: boolean = false,
): Promise<ExecResult> {
  const flag = all ? "-a" : "";
  return remoteExec(
    `docker ps ${flag} --format "table {{.ID}}\\t{{.Names}}\\t{{.Image}}\\t{{.Status}}\\t{{.Ports}}"`,
    config,
  );
}

/** Start a container by name or ID */
export async function startContainer(
  config: ServerConfig,
  container: string,
): Promise<ExecResult> {
  return remoteExec(`docker start ${shellEscape(container)}`, config);
}

/** Stop a container by name or ID */
export async function stopContainer(
  config: ServerConfig,
  container: string,
  timeout: number = 10,
): Promise<ExecResult> {
  return remoteExec(
    `docker stop -t ${timeout} ${shellEscape(container)}`,
    config,
  );
}

/** Restart a container by name or ID */
export async function restartContainer(
  config: ServerConfig,
  container: string,
): Promise<ExecResult> {
  return remoteExec(`docker restart ${shellEscape(container)}`, config);
}

/** Remove a container by name or ID */
export async function removeContainer(
  config: ServerConfig,
  container: string,
  force: boolean = false,
): Promise<ExecResult> {
  const flag = force ? "-f" : "";
  return remoteExec(
    `docker rm ${flag} ${shellEscape(container)}`,
    config,
  );
}

/** Run a new container */
export async function runContainer(
  config: ServerConfig,
  image: string,
  options: {
    name?: string;
    detach?: boolean;
    ports?: string[];
    volumes?: string[];
    env?: string[];
    command?: string;
  } = {},
): Promise<ExecResult> {
  let cmd = "docker run";
  if (options.detach !== false) cmd += " -d";
  if (options.name) cmd += ` --name ${shellEscape(options.name)}`;
  if (options.ports) {
    for (const p of options.ports) cmd += ` -p ${shellEscape(p)}`;
  }
  if (options.volumes) {
    for (const v of options.volumes) cmd += ` -v ${shellEscape(v)}`;
  }
  if (options.env) {
    for (const e of options.env) cmd += ` -e ${shellEscape(e)}`;
  }
  cmd += ` ${shellEscape(image)}`;
  if (options.command) cmd += ` ${options.command}`;
  return remoteExec(cmd, config);
}

/** Build a Docker image */
export async function buildImage(
  config: ServerConfig,
  path: string,
  options: {
    tag?: string;
    dockerfile?: string;
    noCache?: boolean;
  } = {},
): Promise<ExecResult> {
  let cmd = "docker build";
  if (options.tag) cmd += ` -t ${shellEscape(options.tag)}`;
  if (options.dockerfile) cmd += ` -f ${shellEscape(options.dockerfile)}`;
  if (options.noCache) cmd += " --no-cache";
  cmd += ` ${shellEscape(path)}`;
  return remoteExec(cmd, config, 600_000); // 10 min timeout for builds
}

/** Run docker compose commands */
export async function composeCommand(
  config: ServerConfig,
  subcommand: string,
  path?: string,
  options: { file?: string } = {},
): Promise<ExecResult> {
  let cmd = "";
  if (path) cmd += `cd ${shellEscape(path)} && `;
  cmd += "docker compose";
  if (options.file) cmd += ` -f ${shellEscape(options.file)}`;
  cmd += ` ${subcommand}`;
  return remoteExec(cmd, config, 600_000);
}

/** Inspect a container */
export async function inspectContainer(
  config: ServerConfig,
  container: string,
): Promise<ExecResult> {
  return remoteExec(
    `docker inspect ${shellEscape(container)}`,
    config,
  );
}

/** Minimal shell escaping for arguments passed through SSH */
function shellEscape(arg: string): string {
  return `'${arg.replace(/'/g, "'\\''")}'`;
}
