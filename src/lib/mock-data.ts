import {
  Project, Provider, MCPServer, AgentSkill, ChangelogEntry,
  FlowReport, CommandItem, ChatMessage, TodoItem, PlanStep,
  ToolCall, FileChange, FileDiff, WorkspaceFile, TabItem, SupportedProvider,
  Plan, ContextBreakdown, IndexingStatus,
} from './types';

/**
 * Rough, reasonable defaults for common model families. Context window size
 * and reserved-for-response vary per model. These are not API accurate — they
 * exist so the UI can show believable, model-specific numbers.
 */
const MODEL_PROFILES: Record<string, { limit: number; reserved: number; systemBase: number; toolsBase: number; supportsImages: boolean }> = {
  'gpt-4o':            { limit: 128_000, reserved: 16_000, systemBase: 6_800,  toolsBase: 4_200, supportsImages: true  },
  'gpt-4o-mini':       { limit: 128_000, reserved: 16_000, systemBase: 5_400,  toolsBase: 3_600, supportsImages: true  },
  'o1':                { limit: 200_000, reserved: 32_000, systemBase: 7_400,  toolsBase: 4_800, supportsImages: true  },
  'o1-mini':           { limit: 128_000, reserved: 32_000, systemBase: 5_200,  toolsBase: 3_400, supportsImages: false },
  'o3-mini':           { limit: 200_000, reserved: 32_000, systemBase: 6_200,  toolsBase: 4_000, supportsImages: false },
  'claude-sonnet-4-20250514': { limit: 200_000, reserved: 16_000, systemBase: 9_200,  toolsBase: 6_000, supportsImages: true  },
  'claude-haiku-4-20250414':  { limit: 200_000, reserved: 16_000, systemBase: 7_400,  toolsBase: 4_800, supportsImages: true  },
  'claude-opus-4-20250514':   { limit: 200_000, reserved: 16_000, systemBase: 10_200, toolsBase: 6_400, supportsImages: true  },
  'gemini-2.5-pro-preview-03-25':   { limit: 1_000_000, reserved: 16_000, systemBase: 8_000, toolsBase: 5_200, supportsImages: true  },
  'gemini-2.5-flash-preview-04-17': { limit: 1_000_000, reserved: 8_000,  systemBase: 6_200, toolsBase: 4_000, supportsImages: true  },
  'gemini-2.0-flash':               { limit: 1_000_000, reserved: 8_000,  systemBase: 5_800, toolsBase: 3_800, supportsImages: true  },
};

const DEFAULT_PROFILE = MODEL_PROFILES['gpt-4o'];

/**
 * Build a believable context breakdown for a given active `used` value. The
 * split between messages / files / tool results is derived from `used` so the
 * pie stays consistent no matter how busy the session is.
 */
export function getContextBreakdown(model: string, used: number): ContextBreakdown {
  const profile = MODEL_PROFILES[model] || DEFAULT_PROFILE;
  const systemInstructions = profile.systemBase;
  const toolDefinitions = profile.toolsBase;
  const fixed = systemInstructions + toolDefinitions;
  const userTotal = Math.max(0, used - fixed);

  // Distribute userTotal across messages / files / tool results (roughly 15 / 10 / 75).
  const messages = Math.round(userTotal * 0.15);
  const files = Math.round(userTotal * 0.10);
  const toolResults = Math.max(0, userTotal - messages - files);

  return {
    used,
    limit: profile.limit,
    reservedForResponse: profile.reserved,
    systemInstructions,
    toolDefinitions,
    messages,
    files,
    toolResults,
  };
}

export function getModelLimit(model: string): number {
  return (MODEL_PROFILES[model] || DEFAULT_PROFILE).limit;
}

export function modelSupportsImages(model: string): boolean {
  return (MODEL_PROFILES[model] || DEFAULT_PROFILE).supportsImages;
}

// ── Mock indexing status ──
export const mockIndexingStatus: IndexingStatus = {
  state: 'ready',
  totalFiles: 247,
  indexedFiles: 247,
  lastSync: '2 min ago',
  sizeMb: 12.4,
  enabled: true,
  indexGitignored: false,
  message: 'Index is up to date',
};

// ── Tool Call Diffs ──
const authMiddlewareDiff: ToolCall = {
  id: 'tc-3',
  type: 'edit_file',
  status: 'completed',
  target: 'src/middleware/auth.ts',
  diff: {
    path: 'src/middleware/auth.ts',
    lines: [
      { type: 'context', content: 'import { Request, Response, NextFunction } from "express";', lineNumber: 1 },
      { type: 'remove', content: 'export function authMiddleware(req: Request, res: Response, next: NextFunction) {', lineNumber: 2 },
      { type: 'remove', content: '  // TODO: implement authentication', lineNumber: 3 },
      { type: 'remove', content: '  next();', lineNumber: 4 },
      { type: 'remove', content: '}', lineNumber: 5 },
      { type: 'add', content: 'import jwt from "jsonwebtoken";', lineNumber: 2 },
      { type: 'add', content: '', lineNumber: 3 },
      { type: 'add', content: 'interface JWTPayload {', lineNumber: 4 },
      { type: 'add', content: '  userId: string;', lineNumber: 5 },
      { type: 'add', content: '  email: string;', lineNumber: 6 },
      { type: 'add', content: '}', lineNumber: 7 },
      { type: 'add', content: '', lineNumber: 8 },
      { type: 'add', content: 'export function authMiddleware(req: Request, res: Response, next: NextFunction) {', lineNumber: 9 },
      { type: 'add', content: '  const token = req.headers.authorization?.split(" ")[1];', lineNumber: 10 },
      { type: 'add', content: '  if (!token) return res.status(401).json({ error: "Auth required" });', lineNumber: 11 },
      { type: 'add', content: '  try {', lineNumber: 12 },
      { type: 'add', content: '    const payload = jwt.verify(token, process.env.JWT_SECRET!) as JWTPayload;', lineNumber: 13 },
      { type: 'add', content: '    req.user = payload;', lineNumber: 14 },
      { type: 'add', content: '    next();', lineNumber: 15 },
      { type: 'add', content: '  } catch {', lineNumber: 16 },
      { type: 'add', content: '    return res.status(403).json({ error: "Invalid token" });', lineNumber: 17 },
      { type: 'add', content: '  }', lineNumber: 18 },
      { type: 'add', content: '}', lineNumber: 19 },
    ]
  },
  output: '21 lines written',
  duration: 45,
};

const authRoutesCreate: ToolCall = {
  id: 'tc-4',
  type: 'create_file',
  status: 'completed',
  target: 'src/routes/auth.ts',
  diff: {
    path: 'src/routes/auth.ts',
    lines: [
      { type: 'add', content: 'import { Router } from "express";', lineNumber: 1 },
      { type: 'add', content: 'import bcrypt from "bcryptjs";', lineNumber: 2 },
      { type: 'add', content: 'import jwt from "jsonwebtoken";', lineNumber: 3 },
      { type: 'add', content: 'import { User } from "../models/User";', lineNumber: 4 },
      { type: 'add', content: '', lineNumber: 5 },
      { type: 'add', content: 'const router = Router();', lineNumber: 6 },
      { type: 'add', content: 'router.post("/register", async (req, res) => {', lineNumber: 7 },
      { type: 'add', content: '  const { name, email, password } = req.body;', lineNumber: 8 },
      { type: 'add', content: '  const hashed = await bcrypt.hash(password, 12);', lineNumber: 9 },
      { type: 'add', content: '  const user = await User.create({ name, email, password: hashed });', lineNumber: 10 },
      { type: 'add', content: '  const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET!);', lineNumber: 11 },
      { type: 'add', content: '  res.json({ token, user: { id: user._id, name, email } });', lineNumber: 12 },
      { type: 'add', content: '});', lineNumber: 13 },
      { type: 'add', content: 'router.post("/login", async (req, res) => {', lineNumber: 14 },
      { type: 'add', content: '  const { email, password } = req.body;', lineNumber: 15 },
      { type: 'add', content: '  const user = await User.findOne({ email });', lineNumber: 16 },
      { type: 'add', content: '  if (!user || !(await bcrypt.compare(password, user.password))) {', lineNumber: 17 },
      { type: 'add', content: '    return res.status(401).json({ error: "Invalid credentials" });', lineNumber: 18 },
      { type: 'add', content: '  }', lineNumber: 19 },
      { type: 'add', content: '  const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET!);', lineNumber: 20 },
      { type: 'add', content: '  res.json({ token, user: { id: user._id, name: user.name, email } });', lineNumber: 21 },
      { type: 'add', content: '});', lineNumber: 22 },
      { type: 'add', content: 'export default router;', lineNumber: 23 },
    ]
  },
  output: '23 lines created',
  duration: 52,
};

// ── Mock Tool Calls for AI response ──
const buildToolCalls: ToolCall[] = [
  {
    id: 'tc-1',
    type: 'read_file',
    status: 'completed',
    target: 'src/middleware/auth.ts',
    output: '5 lines read',
    duration: 23,
  },
  {
    id: 'tc-2',
    type: 'read_file',
    status: 'completed',
    target: 'src/models/User.ts',
    output: '5 lines read',
    duration: 18,
  },
  { ...authMiddlewareDiff },
  { ...authRoutesCreate },
  {
    id: 'tc-5',
    type: 'edit_file',
    status: 'completed',
    target: 'src/models/User.ts',
    diff: {
      path: 'src/models/User.ts',
      lines: [
        { type: 'context', content: 'import mongoose from "mongoose";', lineNumber: 1 },
        { type: 'remove', content: 'const UserSchema = new mongoose.Schema({ name: String, email: String });', lineNumber: 2 },
        { type: 'add', content: 'const UserSchema = new mongoose.Schema({', lineNumber: 2 },
        { type: 'add', content: '  name: { type: String, required: true },', lineNumber: 3 },
        { type: 'add', content: '  email: { type: String, required: true, unique: true },', lineNumber: 4 },
        { type: 'add', content: '  password: { type: String, required: true },', lineNumber: 5 },
        { type: 'add', content: '  role: { type: String, enum: ["user", "admin"], default: "user" },', lineNumber: 6 },
        { type: 'add', content: '  createdAt: { type: Date, default: Date.now },', lineNumber: 7 },
        { type: 'add', content: '});', lineNumber: 8 },
      ]
    },
    output: '8 lines written',
    duration: 38,
  },
  {
    id: 'tc-6',
    type: 'run_command',
    status: 'completed',
    target: 'npm install jsonwebtoken bcryptjs @types/jsonwebtoken @types/bcryptjs',
    output: 'added 12 packages in 3.2s',
    duration: 3200,
    requiresApproval: false,
    isWhitelisted: true,
  },
];

// ── Plan Steps ──
export const mockPlanSteps: PlanStep[] = [
  {
    id: 'ps-1', number: 1,
    title: 'Update User Model',
    description: 'Add password, role, and createdAt fields to the User schema. Set up proper validation and unique constraints on the email field.',
    status: 'pending',
    files: [{ path: 'src/models/User.ts', action: 'edit', summary: 'Add password, role, createdAt' }],
  },
  {
    id: 'ps-2', number: 2,
    title: 'Create Auth Routes',
    description: 'Implement /register and /login endpoints with bcrypt password hashing and JWT token generation. Include proper error handling and validation.',
    status: 'pending',
    files: [{ path: 'src/routes/auth.ts', action: 'create', summary: 'POST /register, POST /login' }],
  },
  {
    id: 'ps-3', number: 3,
    title: 'Build JWT Middleware',
    description: 'Create authentication middleware that verifies JWT tokens from the Authorization header. Handle expired and invalid tokens gracefully with proper HTTP status codes.',
    status: 'pending',
    files: [{ path: 'src/middleware/auth.ts', action: 'edit', summary: 'Replace stub with JWT verify' }],
  },
  {
    id: 'ps-4', number: 4,
    title: 'Add Environment Config',
    description: 'Add JWT_SECRET and related environment variables to .env.example. Update the application startup to validate required environment variables are present.',
    status: 'pending',
    files: [{ path: '.env.example', action: 'edit', summary: 'Add JWT_SECRET, JWT_EXPIRES_IN' }],
    callout: 'important',
  },
];

// ── Plan Markdown (Cursor-style plan document) ──
export const mockPlanMarkdown = `## Summary

I'll add **JWT-based authentication** to the Express backend with refresh tokens, \`bcrypt\` password hashing, and role-based access control (RBAC). The implementation spans four files and introduces two new routes plus a protecting middleware.

> **Important:** Please review each step. Select any text to leave an inline comment — I'll update the plan based on your feedback before we build.

### Architecture

\`\`\`mermaid
flowchart LR
  Client[Client] -->|POST /register| Routes[Auth Routes]
  Client -->|POST /login| Routes
  Routes -->|bcrypt.hash| UserModel[User Model]
  Routes -->|jwt.sign| Client
  Client -->|Bearer token| Middleware[JWT Middleware]
  Middleware -->|verify| ProtectedAPI[Protected Routes]
\`\`\`

### Tech Stack

- **Runtime:** Node.js + Express
- **Auth:** \`jsonwebtoken\` (JWT), \`bcryptjs\` (password hashing)
- **Persistence:** Mongoose models (existing \`User\` schema extended)
- **Env:** New \`JWT_SECRET\`, \`JWT_EXPIRES_IN\`, \`BCRYPT_SALT_ROUNDS\`

## Step 1 — Update User Model

Edit \`src/models/User.ts\`. The existing schema only has \`name\` and \`email\`; we'll extend it:

- Add \`password: { type: String, required: true }\`
- Add \`role: { type: String, enum: ["user", "admin"], default: "user" }\`
- Add \`createdAt: { type: Date, default: Date.now }\`
- Make \`email\` **unique** and **required**

## Step 2 — Create Auth Routes

Create a new file \`src/routes/auth.ts\` with:

1. \`POST /register\` — hashes password with bcrypt, creates user, returns JWT
2. \`POST /login\` — compares password, returns JWT on success, 401 on failure

Both endpoints return \`{ token, user: { id, name, email } }\` on success.

## Step 3 — Build JWT Middleware

Replace the stub in \`src/middleware/auth.ts\`:

- Parse \`Authorization: Bearer <token>\` header
- Verify with \`jwt.verify(token, JWT_SECRET)\`
- Attach decoded payload to \`req.user\`
- Return **401** when missing, **403** when invalid/expired

> **Note:** We'll add the \`JWTPayload\` interface so downstream TypeScript consumers get proper types.

## Step 4 — Add Environment Config

Add to \`.env.example\`:

\`\`\`env
JWT_SECRET=your-super-secret-jwt-key-change-in-production
JWT_EXPIRES_IN=7d
BCRYPT_SALT_ROUNDS=12
\`\`\`

On app startup, validate these are set and throw a fast-fail error if missing.

## Ready to proceed?

Click **Execute Plan** to begin, or leave inline comments and click **Review** to iterate.`;

// ── Updated plan (after review) ──
export const mockPlanMarkdownUpdated = `## Summary

I'll add **JWT-based authentication** to the Express backend with refresh tokens, \`bcrypt\` password hashing, and role-based access control (RBAC). **Updated** per your comments: switched to \`argon2\` for hashing where requested and added a refresh-token rotation route.

> **Updated:** Plan refined based on your inline comments. Changes highlighted inline.

### Architecture

\`\`\`mermaid
flowchart LR
  Client[Client] -->|POST /register| Routes[Auth Routes]
  Client -->|POST /login| Routes
  Client -->|POST /refresh| Routes
  Routes -->|argon2.hash| UserModel[User Model]
  Routes -->|jwt.sign| Client
  Client -->|Bearer token| Middleware[JWT Middleware]
  Middleware -->|verify| ProtectedAPI[Protected Routes]
\`\`\`

## Step 1 — Update User Model

Edit \`src/models/User.ts\`:

- \`password\`, \`role\`, \`createdAt\` as before
- **NEW:** \`refreshTokenHash\` field for refresh-token rotation

## Step 2 — Create Auth Routes

\`src/routes/auth.ts\`:

1. \`POST /register\`
2. \`POST /login\`
3. **NEW:** \`POST /refresh\` — rotates refresh token, returns fresh access token

## Step 3 — Build JWT Middleware

Unchanged from previous plan.

## Step 4 — Add Environment Config

Additional: \`REFRESH_TOKEN_EXPIRES_IN=30d\`.

Ready to execute the updated plan?`;

export const mockPlan: Plan = {
  id: 'plan-auth',
  title: 'User Authentication Implementation Plan',
  markdown: mockPlanMarkdown,
  steps: mockPlanSteps,
};

// ── Todos (initial empty, simulator populates) ──
export const defaultTodos: TodoItem[] = [];

// ── Chat Messages (Plan mode flow) ──
export const mockMessages: ChatMessage[] = [];

// ── Build Tool Calls (exported for simulator) ──
export const mockBuildToolCalls: ToolCall[] = buildToolCalls;

// ── File Changes for Changelog ──
const fileChanges: FileChange[] = [
  { path: 'src/middleware/auth.ts', added: 18, removed: 4, status: 'modified' },
  { path: 'src/models/User.ts', added: 5, removed: 3, status: 'modified' },
  { path: 'src/routes/auth.ts', added: 26, removed: 0, status: 'added' },
  { path: '.env.example', added: 3, removed: 0, status: 'modified' },
];

// ── Projects ──
export const mockProjects: Project[] = [
  {
    id: 'proj-1',
    name: 'my-saas-app',
    icon: '🚀',
    isExpanded: true,
    sessions: [
      {
        id: 'sess-1', name: 'Add user auth', timestamp: '2 min ago',
        isActive: true, mode: 'build',
        messages: mockMessages,
        todos: defaultTodos,
        planSteps: mockPlanSteps,
        contextUsed: 45200,
        contextLimit: 200000,
      },
      {
        id: 'sess-2', name: 'Fix CORS issues', timestamp: '1 hour ago',
        mode: 'build', messages: [], todos: [], contextUsed: 0, contextLimit: 200000,
      },
      {
        id: 'sess-3', name: 'Database migration', timestamp: 'Yesterday',
        mode: 'plan', messages: [], todos: [], contextUsed: 12300, contextLimit: 200000,
      },
    ],
  },
  {
    id: 'proj-2',
    name: 'api-server',
    icon: '⚡',
    isExpanded: false,
    sessions: [
      {
        id: 'sess-4', name: 'Rate limiting', timestamp: '3 hours ago',
        mode: 'build', messages: [], todos: [], contextUsed: 5600, contextLimit: 200000,
      },
      {
        id: 'sess-5', name: 'WebSocket support', timestamp: 'Yesterday',
        mode: 'plan', messages: [], todos: [], contextUsed: 0, contextLimit: 200000,
      },
    ],
  },
  {
    id: 'proj-3',
    name: 'design-system',
    icon: '🎨',
    isExpanded: false,
    sessions: [
      {
        id: 'sess-6', name: 'Button variants', timestamp: 'Today',
        mode: 'build', messages: [], todos: [], contextUsed: 3200, contextLimit: 200000,
      },
      {
        id: 'sess-7', name: 'Theme tokens', timestamp: '2 days ago',
        mode: 'plan', messages: [], todos: [], contextUsed: 0, contextLimit: 200000,
      },
    ],
  },
];

// ── Supported Providers (built-in list) ──
export const supportedProviders = [
  {
    id: 'openai',
    name: 'OpenAI',
    description: 'GPT-4o, GPT-4o-mini, and o-series reasoning models via the OpenAI API.',
    baseUrl: 'https://api.openai.com/v1',
    models: ['gpt-4o', 'gpt-4o-mini', 'o1', 'o1-mini', 'o3-mini'],
    defaultModel: 'gpt-4o',
    icon: '⬡',
    docsUrl: 'https://platform.openai.com/docs',
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    description: 'Claude Sonnet, Haiku, and Opus models via the Anthropic API (OpenAI-compatible).',
    baseUrl: 'https://api.anthropic.com/v1',
    models: ['claude-sonnet-4-20250514', 'claude-haiku-4-20250414', 'claude-opus-4-20250514'],
    defaultModel: 'claude-sonnet-4-20250514',
    icon: '◈',
    docsUrl: 'https://docs.anthropic.com',
  },
  {
    id: 'google',
    name: 'Google Gemini',
    description: 'Gemini 2.5 Pro, Flash, and other models via the Google AI API (OpenAI-compatible).',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    models: ['gemini-2.5-pro-preview-03-25', 'gemini-2.5-flash-preview-04-17', 'gemini-2.0-flash'],
    defaultModel: 'gemini-2.5-pro-preview-03-25',
    icon: '◆',
    docsUrl: 'https://ai.google.dev/docs',
  }
];

// ── Configured Providers ──
export const mockProviders: Provider[] = [
  { id: 'prov-1', name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-...xxxx', model: 'gpt-4o', isEnabled: true, isActive: true, type: 'openai', supportedProviderId: 'openai' },
];

// ── MCP Servers (no filesystem — it's a default tool) ──
export const mockMCPServers: MCPServer[] = [
  {
    id: 'mcp-1',
    name: 'github',
    transport: 'sse',
    status: 'connected',
    configPath: '.vscode/mcp.json',
    tools: [
      { name: 'create_issue', description: 'Create a GitHub issue', isEnabled: true, permissions: { read: false, write: true, execute: false } },
      { name: 'search_repos', description: 'Search repositories', isEnabled: true, permissions: { read: true, write: false, execute: false } },
      { name: 'create_pr', description: 'Create pull request', isEnabled: false, permissions: { read: false, write: true, execute: true } },
    ],
  },
  {
    id: 'mcp-2',
    name: 'database',
    transport: 'stdio',
    status: 'connected',
    configPath: '.agora/mcp.json',
    tools: [
      { name: 'query', description: 'Execute SQL queries', isEnabled: true, permissions: { read: true, write: false, execute: true } },
      { name: 'migrate', description: 'Run database migrations', isEnabled: true, permissions: { read: false, write: true, execute: true } },
    ],
  },
];

// ── Agent Skills ──
export const mockAgents: AgentSkill[] = [
  {
    id: 'as-1', name: 'code-reviewer', description: 'Reviews code for best practices and potential issues',
    type: 'agent', source: '.agora/agents/', isEnabled: true,
    content: `# Code Reviewer Agent\n\nThis agent reviews code changes and provides feedback on:\n- Code quality and readability\n- Potential bugs and edge cases\n- Performance considerations\n- Security vulnerabilities\n\n## Configuration\n\n\`\`\`yaml\nmodel: gpt-4o\ntemperature: 0.3\nmax_tokens: 4096\n\`\`\``,
    code: '---\nname: code-reviewer\nmodel: gpt-4o\ntemperature: 0.3\n---\n\nYou are a code reviewer. Analyze the provided code changes and give constructive feedback.',
  },
  {
    id: 'as-2', name: 'test-writer', description: 'Generates unit tests for given code',
    type: 'agent', source: '.agora/agents/', isEnabled: true,
    content: `# Test Writer Agent\n\nGenerates comprehensive unit tests for code files.\n\n## Supported Frameworks\n- Jest\n- Vitest\n- Pytest\n\n## Configuration\n\n\`\`\`yaml\nmodel: gpt-4o\ntemperature: 0.5\n\`\`\``,
    code: '---\nname: test-writer\nmodel: gpt-4o\ntemperature: 0.5\n---\n\nYou are a test writer. Generate comprehensive unit tests for the provided code.',
  },
  {
    id: 'as-3', name: 'debug', description: 'Analyzes errors and suggests fixes',
    type: 'agent', source: '.cursor/', isEnabled: false,
    content: `# Debug Agent\n\nAnalyzes error messages and stack traces to suggest fixes.\n\n\`\`\`yaml\nmodel: gpt-4o\n\`\`\``,
    code: '---\nname: debug\nmodel: gpt-4o\n---\n\nYou are a debugging assistant. Analyze the error and suggest fixes.',
  },
];

export const mockSkills: AgentSkill[] = [
  {
    id: 'sk-1', name: 'refactor', description: 'Refactors code for better maintainability',
    type: 'skill', source: '.agora/skills/', isEnabled: true,
    content: `# Refactor Skill\n\nAnalyzes code structure and suggests/implements refactoring improvements.\n\n## Triggers\n- User asks to "refactor" or "clean up" code\n- Code quality metrics below threshold\n\n## Steps\n1. Analyze current code structure\n2. Identify refactoring opportunities\n3. Apply refactoring patterns\n4. Verify no regressions`,
    code: '---\nname: refactor\ntype: skill\ntriggers: [refactor, clean up, improve structure]\n---\n\n1. Analyze the code structure\n2. Identify refactoring opportunities\n3. Apply changes\n4. Verify functionality',
  },
  {
    id: 'sk-2', name: 'deploy', description: 'Deploys application to cloud providers',
    type: 'skill', source: '.agora/skills/', isEnabled: true,
    content: `# Deploy Skill\n\nHandles deployment to various cloud providers.\n\n## Supported Providers\n- Vercel\n- AWS\n- GCP\n- Railway`,
    code: '---\nname: deploy\ntype: skill\ntriggers: [deploy, ship, release]\n---\n\n1. Build the project\n2. Run pre-deploy checks\n3. Deploy to target environment\n4. Verify deployment',
  },
  {
    id: 'sk-3', name: 'git-workflow', description: 'Manages git operations and PR workflows',
    type: 'skill', source: '.github/', isEnabled: true,
    content: `# Git Workflow Skill\n\nManages git branching, commits, and pull request workflows.`,
    code: '---\nname: git-workflow\ntype: skill\ntriggers: [commit, branch, pr, merge]\n---\n\n1. Stage changes\n2. Create meaningful commit\n3. Push to remote\n4. Create PR if needed',
  },
];

// ── Changelog Entries (initial empty, simulator populates) ──
export const mockChangelog: ChangelogEntry[] = [];

// ── Full Changelog Entries (used by simulator) ──
export const fullChangelog: ChangelogEntry[] = [
  {
    id: 'cl-1', filePath: 'src/middleware/auth.ts', added: 18, removed: 4, status: 'modified', accepted: null,
    diff: authMiddlewareDiff.diff!,
  },
  {
    id: 'cl-2', filePath: 'src/models/User.ts', added: 5, removed: 3, status: 'modified', accepted: null,
    diff: {
      path: 'src/models/User.ts',
      lines: [
        { type: 'context', content: 'import mongoose from "mongoose";', lineNumber: 1 },
        { type: 'remove', content: 'const UserSchema = new mongoose.Schema({ name: String, email: String });', lineNumber: 2 },
        { type: 'add', content: 'const UserSchema = new mongoose.Schema({', lineNumber: 2 },
        { type: 'add', content: '  name: { type: String, required: true },', lineNumber: 3 },
        { type: 'add', content: '  email: { type: String, required: true, unique: true },', lineNumber: 4 },
        { type: 'add', content: '  password: { type: String, required: true },', lineNumber: 5 },
        { type: 'add', content: '  role: { type: String, enum: ["user", "admin"], default: "user" },', lineNumber: 6 },
        { type: 'add', content: '  createdAt: { type: Date, default: Date.now },', lineNumber: 7 },
        { type: 'add', content: '});', lineNumber: 8 },
      ]
    },
  },
  {
    id: 'cl-3', filePath: 'src/routes/auth.ts', added: 26, removed: 0, status: 'added', accepted: null,
    diff: authRoutesCreate.diff!,
  },
  {
    id: 'cl-4', filePath: '.env.example', added: 3, removed: 0, status: 'modified', accepted: null,
    diff: {
      path: '.env.example',
      lines: [
        { type: 'context', content: 'DATABASE_URL=mongodb://localhost:27017/myapp', lineNumber: 1 },
        { type: 'context', content: 'PORT=3001', lineNumber: 2 },
        { type: 'add', content: 'JWT_SECRET=your-super-secret-jwt-key-change-in-production', lineNumber: 3 },
        { type: 'add', content: 'JWT_EXPIRES_IN=7d', lineNumber: 4 },
        { type: 'add', content: 'BCRYPT_SALT_ROUNDS=12', lineNumber: 5 },
      ]
    },
  },
];

// ── Flow Report ──
export const mockFlowReport: FlowReport = {
  id: 'fr-1',
  title: 'User Authentication Implementation',
  steps: [
    { id: 'fs-1', title: 'Read existing auth middleware', description: 'Examined src/middleware/auth.ts — found placeholder implementation', timestamp: '14:23', type: 'tool' },
    { id: 'fs-2', title: 'Read User model', description: 'Examined src/models/User.ts — found basic schema needing auth fields', timestamp: '14:23', type: 'tool' },
    { id: 'fs-3', title: 'Updated auth middleware', description: 'Rewrote src/middleware/auth.ts with JWT verification logic', timestamp: '14:23', type: 'file' },
    { id: 'fs-4', title: 'Created auth routes', description: 'Created src/routes/auth.ts with register and login endpoints', timestamp: '14:23', type: 'file' },
    { id: 'fs-5', title: 'Updated User model', description: 'Added password, role, and createdAt fields', timestamp: '14:23', type: 'file' },
    { id: 'fs-6', title: 'Installed dependencies', description: 'npm install jsonwebtoken bcryptjs @types/jsonwebtoken @types/bcryptjs', timestamp: '14:23', type: 'command' },
  ],
  filesChanged: fileChanges,
  summary: {
    duration: '8.2s',
    filesModified: 4,
    toolsUsed: 6,
    linesAdded: 52,
    linesRemoved: 7,
  },
};

// ── Commands ──
export const mockCommands: CommandItem[] = [
  { id: 'cmd-1', name: '/init',    shortcut: '⌘I', description: 'Read codebase and create AGENTS.md' },
  { id: 'cmd-2', name: '/plan',    shortcut: '⌘P', description: 'Switch to Plan mode and draft a plan' },
  { id: 'cmd-3', name: '/build',   shortcut: '⌘B', description: 'Switch to Build mode and execute' },
  { id: 'cmd-4', name: '/explain', shortcut: '',   description: 'Switch to Explain mode — get a walkthrough of selected code' },
  { id: 'cmd-5', name: '/review',  shortcut: '',   description: 'Switch to Review mode — code quality and security audit' },
  { id: 'cmd-6', name: '/debug',   shortcut: '',   description: 'Switch to Debug mode — trace errors and suggest fixes' },
  { id: 'cmd-7', name: '/agent',   shortcut: '',   description: 'Create a new agent definition in .agora/agents/' },
  { id: 'cmd-8', name: '/compact', shortcut: '⌘K', description: 'Compact conversation to free up context window' },
  { id: 'cmd-9', name: '/undo',    shortcut: '⌘Z', description: 'Undo last file change' },
];

// ── Detected Configs ──
export const mockDetectedConfigs = [
  { path: '.agora/agents/', type: 'agents' as const, exists: true, priority: 1 },
  { path: '.agora/skills/', type: 'skills' as const, exists: true, priority: 1 },
  { path: '.agora/mcp.json', type: 'mcp' as const, exists: true, priority: 1 },
  { path: 'AGENTS.md', type: 'agents' as const, exists: true, priority: 2 },
  { path: '.cursor/', type: 'cursor' as const, exists: true, priority: 3 },
  { path: '.opencode/', type: 'opencode' as const, exists: false, priority: 3 },
  { path: '.github/', type: 'github' as const, exists: true, priority: 4 },
  { path: '.vscode/mcp.json', type: 'mcp' as const, exists: true, priority: 2 },
];

// ── Workspace Files (for @ mention) ──
export const mockWorkspaceFiles: WorkspaceFile[] = [
  {
    id: 'wf-1', name: 'src', path: 'src', type: 'folder',
    children: [
      {
        id: 'wf-2', name: 'middleware', path: 'src/middleware', type: 'folder',
        children: [
          { id: 'wf-3', name: 'auth.ts', path: 'src/middleware/auth.ts', type: 'file' },
        ]
      },
      {
        id: 'wf-4', name: 'models', path: 'src/models', type: 'folder',
        children: [
          { id: 'wf-5', name: 'User.ts', path: 'src/models/User.ts', type: 'file' },
        ]
      },
      {
        id: 'wf-6', name: 'routes', path: 'src/routes', type: 'folder',
        children: [
          { id: 'wf-7', name: 'auth.ts', path: 'src/routes/auth.ts', type: 'file' },
          { id: 'wf-8', name: 'index.ts', path: 'src/routes/index.ts', type: 'file' },
        ]
      },
      { id: 'wf-9', name: 'app.ts', path: 'src/app.ts', type: 'file' },
      { id: 'wf-10', name: 'server.ts', path: 'src/server.ts', type: 'file' },
    ]
  },
  { id: 'wf-11', name: 'package.json', path: 'package.json', type: 'file' },
  { id: 'wf-12', name: '.env.example', path: '.env.example', type: 'file' },
  { id: 'wf-13', name: 'tsconfig.json', path: 'tsconfig.json', type: 'file' },
];

// ── Mock File Contents (before AI edit) ──
export const mockFileContents: Record<string, string> = {
  'src/middleware/auth.ts': `import { Request, Response, NextFunction } from "express";

export function authMiddleware(req: Request, res: Response, next: NextFunction) {
  // TODO: implement authentication
  next();
}
`,
  'src/models/User.ts': `import mongoose from "mongoose";

const UserSchema = new mongoose.Schema({ name: String, email: String });

export const User = mongoose.model("User", UserSchema);
`,
  'src/routes/auth.ts': `import { Router } from "express";

const router = Router();

// TODO: implement auth routes

export default router;
`,
  'src/routes/index.ts': `import { Router } from "express";
import authRoutes from "./auth";

const router = Router();

router.use("/auth", authRoutes);

router.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

export default router;
`,
  'src/app.ts': `import express from "express";
import cors from "cors";
import routes from "./routes";

const app = express();

app.use(cors());
app.use(express.json());

app.use("/api", routes);

export default app;
`,
  'src/server.ts': `import dotenv from "dotenv";
dotenv.config();

import app from "./app";

const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
  console.log(\`Server running on port \${PORT}\`);
});
`,
  'package.json': `{
  "name": "my-saas-app",
  "version": "1.0.0",
  "main": "dist/server.js",
  "scripts": {
    "dev": "ts-node-dev --respawn src/server.ts",
    "build": "tsc",
    "start": "node dist/server.js"
  },
  "dependencies": {
    "cors": "^2.8.5",
    "dotenv": "^16.4.5",
    "express": "^4.19.2",
    "mongoose": "^8.5.1"
  },
  "devDependencies": {
    "@types/cors": "^2.8.17",
    "@types/express": "^4.17.21",
    "ts-node-dev": "^2.0.0",
    "typescript": "^5.5.3"
  }
}
`,
  '.env.example': `DATABASE_URL=mongodb://localhost:27017/myapp
PORT=3001
`,
  'tsconfig.json': `{
  "compilerOptions": {
    "target": "ES2022",
    "module": "commonjs",
    "lib": ["ES2022"],
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist"]
}
`,
};

// ── Default Tabs ──
export const defaultTabs: TabItem[] = [
  { id: 'tab-chat', type: 'chat', title: 'Chat', isClosable: false },
];
