/**
 * Configuration for the MCP Remote Docker server.
 * Values are read from environment variables with sensible defaults.
 */

export interface ServerConfig {
  /** SSH connection string, e.g. "deploy@192.168.1.100" */
  sshHost: string;
  /** SSH port (default: 22) */
  sshPort: number;
  /** Path to SSH private key (optional, uses ssh-agent/default if unset) */
  sshKeyPath: string | undefined;
  /** Default remote working directory for Docker/file operations */
  remotePath: string;
  /** SSH connection timeout in seconds */
  sshTimeout: number;
  /** Default number of log lines to tail */
  defaultLogLines: number;
}

export function loadConfig(): ServerConfig {
  return {
    sshHost: process.env.SSH_HOST ?? "user@your-remote-server",
    sshPort: parseInt(process.env.SSH_PORT ?? "22", 10),
    sshKeyPath: process.env.SSH_KEY_PATH || undefined,
    remotePath: process.env.REMOTE_PATH ?? "/home/user/app",
    sshTimeout: parseInt(process.env.SSH_TIMEOUT ?? "30", 10),
    defaultLogLines: parseInt(process.env.DEFAULT_LOG_LINES ?? "100", 10),
  };
}
