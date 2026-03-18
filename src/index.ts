#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { loadConfig } from "./config.js";
import {
  listContainers,
  startContainer,
  stopContainer,
  restartContainer,
  removeContainer,
  runContainer,
  buildImage,
  composeCommand,
  inspectContainer,
} from "./tools/docker-manage.js";
import { fetchLogs, fetchComposeLogs } from "./tools/docker-logs.js";
import { syncFiles } from "./tools/file-transfer.js";
import { executeCommand } from "./tools/remote-exec.js";
import { deploy } from "./tools/deploy.js";

const config = loadConfig();

const server = new McpServer({
  name: "mcp-remote-docker",
  version: "1.0.0",
});

// ─── Docker Management Tools ───────────────────────────────────────────

server.tool(
  "docker_list_containers",
  "List Docker containers on the remote server",
  { all: z.boolean().optional().describe("Include stopped containers (default: false)") },
  async ({ all }) => {
    const result = await listContainers(config, all);
    return { content: [{ type: "text" as const, text: result.stdout || result.stderr }] };
  },
);

server.tool(
  "docker_start",
  "Start a Docker container on the remote server",
  { container: z.string().describe("Container name or ID") },
  async ({ container }) => {
    const result = await startContainer(config, container);
    return {
      content: [{ type: "text" as const, text: result.exitCode === 0 ? `Started ${container}` : `Error: ${result.stderr}` }],
    };
  },
);

server.tool(
  "docker_stop",
  "Stop a Docker container on the remote server",
  {
    container: z.string().describe("Container name or ID"),
    timeout: z.number().optional().describe("Seconds to wait before killing (default: 10)"),
  },
  async ({ container, timeout }) => {
    const result = await stopContainer(config, container, timeout);
    return {
      content: [{ type: "text" as const, text: result.exitCode === 0 ? `Stopped ${container}` : `Error: ${result.stderr}` }],
    };
  },
);

server.tool(
  "docker_restart",
  "Restart a Docker container on the remote server",
  { container: z.string().describe("Container name or ID") },
  async ({ container }) => {
    const result = await restartContainer(config, container);
    return {
      content: [{ type: "text" as const, text: result.exitCode === 0 ? `Restarted ${container}` : `Error: ${result.stderr}` }],
    };
  },
);

server.tool(
  "docker_remove",
  "Remove a Docker container on the remote server",
  {
    container: z.string().describe("Container name or ID"),
    force: z.boolean().optional().describe("Force remove running container (default: false)"),
  },
  async ({ container, force }) => {
    const result = await removeContainer(config, container, force);
    return {
      content: [{ type: "text" as const, text: result.exitCode === 0 ? `Removed ${container}` : `Error: ${result.stderr}` }],
    };
  },
);

server.tool(
  "docker_run",
  "Run a new Docker container on the remote server",
  {
    image: z.string().describe("Docker image to run"),
    name: z.string().optional().describe("Container name"),
    detach: z.boolean().optional().describe("Run in background (default: true)"),
    ports: z.array(z.string()).optional().describe("Port mappings, e.g. ['8080:80', '443:443']"),
    volumes: z.array(z.string()).optional().describe("Volume mounts, e.g. ['./data:/data']"),
    env: z.array(z.string()).optional().describe("Environment variables, e.g. ['NODE_ENV=production']"),
    command: z.string().optional().describe("Command to run in the container"),
  },
  async ({ image, name, detach, ports, volumes, env, command }) => {
    const result = await runContainer(config, image, { name, detach, ports, volumes, env, command });
    return {
      content: [{ type: "text" as const, text: result.exitCode === 0 ? `Container started: ${result.stdout.trim()}` : `Error: ${result.stderr}` }],
    };
  },
);

server.tool(
  "docker_build",
  "Build a Docker image on the remote server",
  {
    path: z.string().describe("Build context path on the remote server"),
    tag: z.string().optional().describe("Image tag, e.g. 'myapp:latest'"),
    dockerfile: z.string().optional().describe("Path to Dockerfile (relative to build context)"),
    noCache: z.boolean().optional().describe("Build without cache (default: false)"),
  },
  async ({ path, tag, dockerfile, noCache }) => {
    const result = await buildImage(config, path, { tag, dockerfile, noCache });
    return {
      content: [{ type: "text" as const, text: result.exitCode === 0 ? `Build complete:\n${result.stdout}` : `Build failed:\n${result.stderr}` }],
    };
  },
);

server.tool(
  "docker_compose",
  "Run a docker compose command on the remote server",
  {
    subcommand: z.string().describe("Compose subcommand, e.g. 'up -d', 'down', 'ps', 'build'"),
    path: z.string().optional().describe("Directory containing docker-compose.yml on remote"),
    file: z.string().optional().describe("Compose file name (if not docker-compose.yml)"),
  },
  async ({ subcommand, path, file }) => {
    const result = await composeCommand(config, subcommand, path, { file });
    return {
      content: [{ type: "text" as const, text: result.stdout + (result.stderr ? `\n${result.stderr}` : "") }],
    };
  },
);

server.tool(
  "docker_inspect",
  "Inspect a Docker container on the remote server",
  { container: z.string().describe("Container name or ID") },
  async ({ container }) => {
    const result = await inspectContainer(config, container);
    return { content: [{ type: "text" as const, text: result.stdout || result.stderr }] };
  },
);

// ─── Log Tools ─────────────────────────────────────────────────────────

server.tool(
  "docker_logs",
  "Fetch logs from a Docker container on the remote server",
  {
    container: z.string().describe("Container name or ID"),
    lines: z.number().optional().describe(`Number of lines to tail (default: ${config.defaultLogLines})`),
    since: z.string().optional().describe("Show logs since timestamp or relative, e.g. '10m', '2024-01-01T00:00:00'"),
    until: z.string().optional().describe("Show logs until timestamp or relative"),
    timestamps: z.boolean().optional().describe("Show timestamps (default: false)"),
  },
  async ({ container, lines, since, until, timestamps }) => {
    const result = await fetchLogs(config, container, { lines, since, until, timestamps });
    return { content: [{ type: "text" as const, text: result.stdout || result.stderr || "(no logs)" }] };
  },
);

server.tool(
  "docker_compose_logs",
  "Fetch docker compose logs from the remote server",
  {
    path: z.string().describe("Directory containing docker-compose.yml on remote"),
    service: z.string().optional().describe("Specific service name (omit for all services)"),
    lines: z.number().optional().describe(`Number of lines to tail (default: ${config.defaultLogLines})`),
    since: z.string().optional().describe("Show logs since timestamp or relative"),
    timestamps: z.boolean().optional().describe("Show timestamps (default: false)"),
    file: z.string().optional().describe("Compose file name (if not docker-compose.yml)"),
  },
  async ({ path, service, lines, since, timestamps, file }) => {
    const result = await fetchComposeLogs(config, path, { service, lines, since, timestamps, file });
    return { content: [{ type: "text" as const, text: result.stdout || result.stderr || "(no logs)" }] };
  },
);

// ─── File Transfer Tools ───────────────────────────────────────────────

server.tool(
  "file_sync",
  "Sync files from your local machine to the remote server via rsync/scp",
  {
    localPath: z.string().describe("Local directory or file path to sync"),
    remotePath: z.string().optional().describe(`Remote destination path (default: ${config.remotePath})`),
    delete: z.boolean().optional().describe("Delete remote files not present locally (default: false)"),
    exclude: z.array(z.string()).optional().describe("Patterns to exclude, e.g. ['node_modules', '.git']"),
  },
  async ({ localPath, remotePath, delete: del, exclude }) => {
    const result = await syncFiles(config, localPath, remotePath, { delete: del, exclude });
    return {
      content: [{
        type: "text" as const,
        text: result.exitCode === 0
          ? `Files synced successfully:\n${result.stdout}`
          : `Sync failed:\n${result.stderr}`,
      }],
    };
  },
);

// ─── Remote Execution Tools ────────────────────────────────────────────

server.tool(
  "remote_exec",
  "Execute a command on the remote server via SSH",
  {
    command: z.string().describe("Shell command to execute on the remote server"),
    workingDir: z.string().optional().describe("Working directory on the remote server"),
    timeoutMs: z.number().optional().describe("Command timeout in milliseconds (default: 120000)"),
  },
  async ({ command, workingDir, timeoutMs }) => {
    const result = await executeCommand(config, command, workingDir, timeoutMs);
    const output = [result.stdout, result.stderr].filter(Boolean).join("\n");
    return {
      content: [{
        type: "text" as const,
        text: result.exitCode === 0
          ? output || "(command completed with no output)"
          : `Exit code ${result.exitCode}:\n${output}`,
      }],
    };
  },
);

// ─── Deploy Orchestration ──────────────────────────────────────────────

server.tool(
  "deploy",
  "Full deploy pipeline: sync files → build → restart containers → fetch logs",
  {
    localPath: z.string().describe("Local directory to deploy"),
    remotePath: z.string().optional().describe(`Remote destination path (default: ${config.remotePath})`),
    buildCommand: z.string().optional().describe("Optional build command to run after file sync (e.g. 'npm run build')"),
    restartCommand: z.string().optional().describe("Custom restart command (default: docker compose up -d --build)"),
    logLines: z.number().optional().describe("Number of log lines to fetch after restart (default: 50)"),
    exclude: z.array(z.string()).optional().describe("File patterns to exclude from sync"),
    composeFile: z.string().optional().describe("Compose file name (if not docker-compose.yml)"),
  },
  async ({ localPath, remotePath, buildCommand, restartCommand, logLines, exclude, composeFile }) => {
    const result = await deploy(config, {
      localPath,
      remotePath,
      buildCommand,
      restartCommand,
      logLines,
      exclude,
      composeFile,
    });

    const summary = result.steps
      .map((s) => `${s.success ? "✓" : "✗"} ${s.name}:\n${s.output}`)
      .join("\n\n");

    return {
      content: [{
        type: "text" as const,
        text: `Deploy ${result.overallSuccess ? "succeeded" : "failed"}:\n\n${summary}`,
      }],
    };
  },
);

// ─── Start Server ──────────────────────────────────────────────────────

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
