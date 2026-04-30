import {
  FileText,
  FileCode2,
  FileJson,
  FileType,
  Image,
  Settings,
  Package,
  BookOpen,
  FileCog,
  FileTerminal,
  FileLock,
  File,
  Folder,
  FolderOpen,
  GitBranch,
  Database,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { extOf } from "./utils";

const EXT_MAP: Record<string, { Icon: LucideIcon; color: string }> = {
  ts: { Icon: FileCode2, color: "#3178c6" },
  tsx: { Icon: FileCode2, color: "#3178c6" },
  js: { Icon: FileCode2, color: "#f1dd35" },
  jsx: { Icon: FileCode2, color: "#f1dd35" },
  mjs: { Icon: FileCode2, color: "#f1dd35" },
  cjs: { Icon: FileCode2, color: "#f1dd35" },
  json: { Icon: FileJson, color: "#cbcb41" },
  md: { Icon: BookOpen, color: "#83bfff" },
  mdx: { Icon: BookOpen, color: "#83bfff" },
  rs: { Icon: FileCode2, color: "#dea584" },
  py: { Icon: FileCode2, color: "#3572A5" },
  go: { Icon: FileCode2, color: "#00ADD8" },
  rb: { Icon: FileCode2, color: "#cc342d" },
  php: { Icon: FileCode2, color: "#777bb3" },
  java: { Icon: FileCode2, color: "#b07219" },
  kt: { Icon: FileCode2, color: "#a97bff" },
  swift: { Icon: FileCode2, color: "#f05138" },
  c: { Icon: FileCode2, color: "#a8b9cc" },
  cpp: { Icon: FileCode2, color: "#00599c" },
  h: { Icon: FileCode2, color: "#a8b9cc" },
  hpp: { Icon: FileCode2, color: "#00599c" },
  cs: { Icon: FileCode2, color: "#178600" },
  html: { Icon: FileCode2, color: "#e34c26" },
  htm: { Icon: FileCode2, color: "#e34c26" },
  css: { Icon: FileCode2, color: "#563d7c" },
  scss: { Icon: FileCode2, color: "#c6538c" },
  sass: { Icon: FileCode2, color: "#c6538c" },
  less: { Icon: FileCode2, color: "#1d365d" },
  vue: { Icon: FileCode2, color: "#41b883" },
  svelte: { Icon: FileCode2, color: "#ff3e00" },
  yml: { Icon: Settings, color: "#cb171e" },
  yaml: { Icon: Settings, color: "#cb171e" },
  toml: { Icon: Settings, color: "#9c4221" },
  xml: { Icon: FileCode2, color: "#00539c" },
  sh: { Icon: FileTerminal, color: "#89e051" },
  bash: { Icon: FileTerminal, color: "#89e051" },
  zsh: { Icon: FileTerminal, color: "#89e051" },
  ps1: { Icon: FileTerminal, color: "#012456" },
  bat: { Icon: FileTerminal, color: "#C1F12E" },
  cmd: { Icon: FileTerminal, color: "#C1F12E" },
  env: { Icon: FileLock, color: "#ecd53f" },
  sql: { Icon: Database, color: "#e38c00" },
  png: { Icon: Image, color: "#a074c4" },
  jpg: { Icon: Image, color: "#a074c4" },
  jpeg: { Icon: Image, color: "#a074c4" },
  gif: { Icon: Image, color: "#a074c4" },
  webp: { Icon: Image, color: "#a074c4" },
  svg: { Icon: Image, color: "#ffb13b" },
  ico: { Icon: Image, color: "#a074c4" },
  pdf: { Icon: FileType, color: "#d33b3b" },
  txt: { Icon: FileText, color: "#9aa4b2" },
  log: { Icon: FileText, color: "#6b7280" },
};

const NAME_MAP: Record<string, { Icon: LucideIcon; color: string }> = {
  "package.json": { Icon: Package, color: "#cb3837" },
  "package-lock.json": { Icon: Package, color: "#cb3837" },
  "pnpm-lock.yaml": { Icon: Package, color: "#cb3837" },
  "yarn.lock": { Icon: Package, color: "#2188b6" },
  "cargo.toml": { Icon: Package, color: "#dea584" },
  "cargo.lock": { Icon: Package, color: "#dea584" },
  "tsconfig.json": { Icon: FileCog, color: "#3178c6" },
  "vite.config.ts": { Icon: FileCog, color: "#646cff" },
  "vite.config.js": { Icon: FileCog, color: "#646cff" },
  "tauri.conf.json": { Icon: FileCog, color: "#ffc131" },
  "dockerfile": { Icon: FileCog, color: "#2496ed" },
  ".gitignore": { Icon: GitBranch, color: "#f44d27" },
  ".gitattributes": { Icon: GitBranch, color: "#f44d27" },
  "readme.md": { Icon: BookOpen, color: "#83bfff" },
  ".env": { Icon: FileLock, color: "#ecd53f" },
  ".env.example": { Icon: FileLock, color: "#ecd53f" },
  ".env.local": { Icon: FileLock, color: "#ecd53f" },
};

export function getFileIcon(name: string, isDirectory: boolean, isOpen = false): { Icon: LucideIcon; color: string } {
  if (isDirectory) {
    return { Icon: isOpen ? FolderOpen : Folder, color: "#7ab8ff" };
  }
  const lower = name.toLowerCase();
  if (NAME_MAP[lower]) return NAME_MAP[lower];
  const ext = extOf(name);
  if (EXT_MAP[ext]) return EXT_MAP[ext];
  return { Icon: File, color: "#9aa4b2" };
}
