/**
 * Scripted scenarios — async generators that yield SimEvent values.
 *
 * Scenarios simulate realistic AI agent flows (clarification, planning,
 * building) with streaming text, progressive tool calls, todo updates,
 * and changelog entries appearing over time.
 */

import { SimEvent, SimContext, streamText, streamThinking, nowStamp, uid } from './simulator';
import {
  mockPlan, mockPlanMarkdownUpdated, fullChangelog, mockBuildToolCalls,
} from './mock-data';
import { ChatMessage, ClarificationQuestion, SubAgent } from './types';

type ScenarioInput = { ctx: SimContext; payload?: unknown };

// Local alias for clarity — the engine's decision bag uses the same values.
type ApprovalDecisionLocal = 'approved' | 'approved-whitelist' | 'denied';

const CLARIFICATION_QUESTIONS: ClarificationQuestion[] = [
  {
    id: 'cq-1',
    question: 'Which authentication strategy do you prefer?',
    options: ['JWT access + refresh tokens', 'Session-based with cookies', 'OAuth2 (Google/GitHub)', 'Magic link / passwordless'],
    multiSelect: false,
    allowOther: true,
  },
  {
    id: 'cq-2',
    question: 'Which features do you need? (select all that apply)',
    options: ['Role-based access control', 'Email verification', 'Password reset flow', 'Two-factor authentication'],
    multiSelect: true,
    allowOther: true,
  },
  {
    id: 'cq-3',
    question: 'What password hashing algorithm should be used?',
    options: ['bcrypt (recommended)', 'argon2', 'scrypt'],
    multiSelect: false,
    allowOther: true,
  },
];

// ── Scenario: intro-clarify ──
// AI thinks, then asks clarification questions before planning. The thinking
// block is shown first (expandable, streaming), then the AI asks its questions.
// This mirrors the Cursor-style agentic loop where the AI's reasoning is
// visible to the user before decisions are made.
export async function* introClarifyScenario(_input: ScenarioInput): AsyncGenerator<SimEvent, void, unknown> {
  const messageId = `msg-${Date.now()}-ai`;

  const aiMsg: ChatMessage = {
    id: messageId,
    role: 'assistant',
    content: '',
    timestamp: nowStamp(),
    isStreaming: true,
  };

  yield { kind: 'wait', ms: 400 };
  yield { kind: 'start_message', message: aiMsg };

  // Show AI thinking — the agent is reasoning about the user's request,
  // checking the codebase, and deciding what clarifications are needed.
  yield* streamThinking(
    messageId,
    `The user wants to add authentication to their Express backend. Let me think about what I need to clarify before drafting a plan.\n\nFirst, I should check the existing codebase structure — what auth-related files already exist, what the User model looks like, and whether there are any existing middleware patterns.\n\nBased on the project structure, I can see:\n- src/middleware/auth.ts exists (likely a stub)\n- src/models/User.ts has a basic schema\n- src/routes/index.ts has a health check route\n\nI need to clarify:\n1. Which auth strategy they prefer (JWT, sessions, OAuth, etc.)\n2. What features they need (RBAC, email verification, 2FA, etc.)\n3. Which password hashing algorithm to use\n\nThis will help me tailor the plan to their exact requirements.`
  );

  // Emit the file reads the agent described in its thinking — these follow the
  // thinking segment and will be rendered as "Inspected during reasoning".
  const thinkingReads = [
    { id: `tc-${uid()}`, target: 'src/middleware/auth.ts', duration: 23 },
    { id: `tc-${uid()}`, target: 'src/models/User.ts', duration: 18 },
    { id: `tc-${uid()}`, target: 'src/routes/index.ts', duration: 31 },
  ];
  for (const r of thinkingReads) {
    yield { kind: 'wait', ms: 120 };
    yield {
      kind: 'add_tool_call', messageId,
      toolCall: { id: r.id, type: 'read_file', status: 'running', target: r.target },
    };
    yield { kind: 'wait', ms: r.duration + 150 };
    yield {
      kind: 'update_tool_call', messageId, toolCallId: r.id,
      patch: { status: 'completed', duration: r.duration },
    };
  }
  yield { kind: 'wait', ms: 200 };
  const intro = `Before I draft the plan, I'd like to confirm a few details to make sure the implementation matches your expectations.`;
  yield* streamText(messageId, intro);

  yield { kind: 'wait', ms: 300 };
  yield { kind: 'clarify', messageId, questions: CLARIFICATION_QUESTIONS };
  yield { kind: 'end_message', messageId };
}

// ── Scenario: plan-generate ──
// Single assistant bubble. The AI iterates — talks, reads files, talks again,
// searches, talks, opens the plan — all within one response just like Cursor.
// The bubble only ends after the plan is opened and the loop is done.
export async function* planGenerateScenario(_input: ScenarioInput): AsyncGenerator<SimEvent, void, unknown> {
  const messageId = `msg-${Date.now()}-ai`;

  yield { kind: 'wait', ms: 300 };
  yield {
    kind: 'start_message',
    message: { id: messageId, role: 'assistant', content: '', timestamp: nowStamp(), isStreaming: true },
  };
  yield* streamText(
    messageId,
    `Great choices. Let me examine the current auth surface so the plan fits your codebase.`
  );

  // Read the three most relevant files.
  const reads: Array<{ id: string; target: string; duration: number; output: string }> = [
    { id: `tc-${uid()}`, target: 'src/middleware/auth.ts', duration: 23, output: '5 lines read' },
    { id: `tc-${uid()}`, target: 'src/models/User.ts', duration: 18, output: '5 lines read' },
    { id: `tc-${uid()}`, target: 'src/routes/index.ts', duration: 15, output: '12 lines read' },
  ];
  for (const r of reads) {
    yield { kind: 'wait', ms: 220 };
    yield {
      kind: 'add_tool_call', messageId,
      toolCall: { id: r.id, type: 'read_file', status: 'running', target: r.target },
    };
    yield { kind: 'wait', ms: r.duration + 180 };
    yield {
      kind: 'update_tool_call', messageId, toolCallId: r.id,
      patch: { status: 'completed', duration: r.duration, output: r.output },
    };
  }

  yield { kind: 'wait', ms: 450 };
  yield* streamText(
    messageId,
    `\n\nCurrent middleware is a stub and the User model only has \`email\`. Let me check whether an env example already exists for JWT secrets.`
  );

  const searchId = `tc-${uid()}`;
  yield { kind: 'wait', ms: 250 };
  yield {
    kind: 'add_tool_call', messageId,
    toolCall: { id: searchId, type: 'search_files', status: 'running', target: '*.env*' },
  };
  yield { kind: 'wait', ms: 350 };
  yield {
    kind: 'update_tool_call', messageId, toolCallId: searchId,
    patch: { status: 'completed', duration: 45, output: '2 files found' },
  };

  yield { kind: 'wait', ms: 500 };
  yield* streamText(
    messageId,
    `\n\nI have enough context. I've drafted a four-step plan — opening it now for your review.`
  );

  yield { kind: 'wait', ms: 300 };
  yield {
    kind: 'open_plan',
    plan: mockPlan,
    planRef: { id: mockPlan.id, title: mockPlan.title, autoOpen: true },
  };
  yield { kind: 'set_mode', mode: 'plan' };
  yield {
    kind: 'patch_message',
    messageId,
    patch: { planRef: { id: mockPlan.id, title: mockPlan.title, autoOpen: false } },
  };
  yield { kind: 'end_message', messageId };
  yield { kind: 'set_context', used: 12400 };
  yield {
    kind: 'toast',
    title: 'Plan ready for review',
    description: 'Select any text in the plan to leave an inline comment.',
    variant: 'default',
  };
}

// ── Scenario: plan-review-update ──
// User clicks "Review Plan" after leaving comments; AI updates the plan.
export async function* planReviewUpdateScenario(input: ScenarioInput): AsyncGenerator<SimEvent, void, unknown> {
  const messageId = `msg-${Date.now()}-ai`;
  const payload = (input.payload as { commentCount?: number } | undefined) || {};
  const commentCount = payload.commentCount || 1;

  const aiMsg: ChatMessage = {
    id: messageId,
    role: 'assistant',
    content: '',
    timestamp: nowStamp(),
    isStreaming: true,
  };

  yield { kind: 'wait', ms: 400 };
  yield { kind: 'start_message', message: aiMsg };
  yield* streamText(
    messageId,
    `Got it — I'm updating the plan based on your ${commentCount === 1 ? 'comment' : `${commentCount} comments`}.`
  );

  yield { kind: 'wait', ms: 600 };
  yield { kind: 'update_plan_markdown', markdown: mockPlanMarkdownUpdated };

  yield { kind: 'wait', ms: 400 };
  yield* streamText(messageId, `\n\nThe updated plan is ready. Review and click **Execute Plan** when you're happy.`);

  // Attach an "Open Plan" card so the user can jump back to the updated plan
  // from the chat without hunting for the tab.
  yield {
    kind: 'patch_message',
    messageId,
    patch: {
      planRef: { id: mockPlan.id, title: `${mockPlan.title} (updated)`, autoOpen: false },
    },
  };

  yield { kind: 'end_message', messageId };
  yield {
    kind: 'toast',
    title: 'Plan updated',
    description: `${commentCount} comment${commentCount === 1 ? '' : 's'} applied.`,
    variant: 'default',
  };
}

// ── Scenario: build-execute ──
// Single assistant bubble. The AI iterates through the plan — narrates, runs
// tool calls, narrates again — inside one streaming message, the way Cursor
// does. Mid-way the agent pauses to ask for command approval, then resumes.
export async function* buildExecuteScenario(_input: ScenarioInput): AsyncGenerator<SimEvent, void, unknown> {
  yield { kind: 'set_mode', mode: 'build' };

  const todos = [
    { id: 't-1', text: 'Update User model with auth fields', status: 'current' as const },
    { id: 't-2', text: 'Create /register and /login routes', status: 'pending' as const },
    { id: 't-3', text: 'Implement JWT verification middleware', status: 'pending' as const },
    { id: 't-4', text: 'Add JWT env variables to .env.example', status: 'pending' as const },
    { id: 't-5', text: 'Install jsonwebtoken and bcryptjs', status: 'pending' as const },
  ];
  yield { kind: 'set_todos', todos };

  // Start the one-and-only assistant bubble for this response.
  const messageId = `msg-${Date.now()}-ai-build`;
  yield { kind: 'wait', ms: 300 };
  yield {
    kind: 'start_message',
    message: { id: messageId, role: 'assistant', content: '', timestamp: nowStamp(), isStreaming: true },
  };

  // Show AI thinking before starting execution
  yield* streamThinking(
    messageId,
    `The user wants me to implement JWT authentication for an Express backend. Let me think through the approach:\n\n1. First, I need to update the User model to include passwordHash and role fields\n2. Then create registration and login routes with proper password hashing\n3. Implement JWT verification middleware for protected routes\n4. Add the necessary environment variables for JWT secrets\n5. Install the required dependencies\n\nI should start by reading the current User model to understand the existing schema, then work through each step systematically.`
  );

  yield { kind: 'wait', ms: 200 };
  yield* streamText(
    messageId,
    `Executing the plan now. I broke the work into five todos — I'll run them in order.`
  );

  // Inject a todo-snapshot segment into the SAME message bubble so the
  // user sees the plan at a glance without a new avatar/header.
  yield { kind: 'wait', ms: 250 };
  yield {
    kind: 'add_todo_snapshot_message',
    messageId,
    todos: todos.map((t) => ({ ...t, status: 'pending' as const })),
    title: 'Todos created',
  };

  const stepIds = ['ps-1', 'ps-2', 'ps-3', 'ps-4'];

  // ── Step 1: User model ──
  yield { kind: 'wait', ms: 400 };
  yield* streamText(
    messageId,
    `\n\nStarting with the **User model**. Reading the current shape first so I know where to add \`passwordHash\` and \`role\`.`
  );
  yield { kind: 'patch_plan_step', stepId: stepIds[0], patch: { status: 'in-progress' } };

  const tcRead1 = `tc-${uid()}`;
  yield { kind: 'wait', ms: 220 };
  yield {
    kind: 'add_tool_call', messageId,
    toolCall: { id: tcRead1, type: 'read_file', status: 'running', target: 'src/models/User.ts' },
  };
  yield { kind: 'wait', ms: 300 };
  yield {
    kind: 'update_tool_call', messageId, toolCallId: tcRead1,
    patch: { status: 'completed', duration: 18, output: '5 lines read' },
  };

  yield { kind: 'wait', ms: 200 };
  yield* streamText(messageId, ` Got it — adding the fields now.`);

  const tcEdit1 = `tc-${uid()}`;
  const userModelEdit = mockBuildToolCalls.find((t) => t.target === 'src/models/User.ts');
  yield { kind: 'wait', ms: 180 };
  yield {
    kind: 'add_tool_call', messageId,
    toolCall: { id: tcEdit1, type: 'edit_file', status: 'running', target: 'src/models/User.ts' },
  };
  yield { kind: 'wait', ms: 600 };
  yield {
    kind: 'update_tool_call', messageId, toolCallId: tcEdit1,
    patch: { status: 'completed', duration: 38, diff: userModelEdit?.diff, output: '8 lines written' },
  };
  yield {
    kind: 'add_changelog_entry',
    entry: { ...fullChangelog.find((c) => c.filePath === 'src/models/User.ts')!, accepted: null },
  };
  yield { kind: 'patch_plan_step', stepId: stepIds[0], patch: { status: 'completed' } };
  yield { kind: 'update_todo', todoId: 't-1', patch: { status: 'completed' } };
  yield { kind: 'update_todo', todoId: 't-2', patch: { status: 'current' } };
  yield { kind: 'set_context', used: 18200 };

  // ── Step 2: Auth routes ──
  yield { kind: 'wait', ms: 400 };
  yield* streamText(
    messageId,
    `\n\nModel is in shape. Next, creating the \`/register\` and \`/login\` routes with bcrypt hashing and JWT issuance.`
  );
  yield { kind: 'patch_plan_step', stepId: stepIds[1], patch: { status: 'in-progress' } };

  const tcCreate = `tc-${uid()}`;
  const authRoutesCreate = mockBuildToolCalls.find((t) => t.target === 'src/routes/auth.ts');
  yield { kind: 'wait', ms: 250 };
  yield {
    kind: 'add_tool_call', messageId,
    toolCall: { id: tcCreate, type: 'create_file', status: 'running', target: 'src/routes/auth.ts' },
  };
  yield { kind: 'wait', ms: 800 };
  yield {
    kind: 'update_tool_call', messageId, toolCallId: tcCreate,
    patch: { status: 'completed', duration: 52, diff: authRoutesCreate?.diff, output: '23 lines created' },
  };
  yield {
    kind: 'add_changelog_entry',
    entry: { ...fullChangelog.find((c) => c.filePath === 'src/routes/auth.ts')!, accepted: null },
  };
  yield { kind: 'patch_plan_step', stepId: stepIds[1], patch: { status: 'completed' } };
  yield { kind: 'update_todo', todoId: 't-2', patch: { status: 'completed' } };
  yield { kind: 'update_todo', todoId: 't-3', patch: { status: 'current' } };
  yield { kind: 'set_context', used: 24100 };

  // ── Step 3: JWT middleware ──
  yield { kind: 'wait', ms: 400 };
  yield* streamText(
    messageId,
    `\n\nRoutes are in. Now replacing the stub middleware with real JWT verification — reading it first so I keep the exported name.`
  );
  yield { kind: 'patch_plan_step', stepId: stepIds[2], patch: { status: 'in-progress' } };

  const tcRead2 = `tc-${uid()}`;
  yield { kind: 'wait', ms: 220 };
  yield {
    kind: 'add_tool_call', messageId,
    toolCall: { id: tcRead2, type: 'read_file', status: 'running', target: 'src/middleware/auth.ts' },
  };
  yield { kind: 'wait', ms: 250 };
  yield {
    kind: 'update_tool_call', messageId, toolCallId: tcRead2,
    patch: { status: 'completed', duration: 23, output: '5 lines read' },
  };

  const tcEdit3 = `tc-${uid()}`;
  const authMwEdit = mockBuildToolCalls.find((t) => t.target === 'src/middleware/auth.ts');
  yield { kind: 'wait', ms: 180 };
  yield {
    kind: 'add_tool_call', messageId,
    toolCall: { id: tcEdit3, type: 'edit_file', status: 'running', target: 'src/middleware/auth.ts' },
  };
  yield { kind: 'wait', ms: 700 };
  yield {
    kind: 'update_tool_call', messageId, toolCallId: tcEdit3,
    patch: { status: 'completed', duration: 45, diff: authMwEdit?.diff, output: '21 lines written' },
  };
  yield {
    kind: 'add_changelog_entry',
    entry: { ...fullChangelog.find((c) => c.filePath === 'src/middleware/auth.ts')!, accepted: null },
  };
  yield { kind: 'patch_plan_step', stepId: stepIds[2], patch: { status: 'completed' } };
  yield { kind: 'update_todo', todoId: 't-3', patch: { status: 'completed' } };
  yield { kind: 'update_todo', todoId: 't-4', patch: { status: 'current' } };
  yield { kind: 'set_context', used: 31400 };

  // ── Step 4: env.example ──
  yield { kind: 'wait', ms: 400 };
  yield* streamText(
    messageId,
    `\n\nAdding the JWT secrets to \`.env.example\` so new contributors know which vars to set.`
  );
  yield { kind: 'patch_plan_step', stepId: stepIds[3], patch: { status: 'in-progress' } };

  const tcEdit4 = `tc-${uid()}`;
  yield { kind: 'wait', ms: 200 };
  yield {
    kind: 'add_tool_call', messageId,
    toolCall: { id: tcEdit4, type: 'edit_file', status: 'running', target: '.env.example' },
  };
  yield { kind: 'wait', ms: 400 };
  yield {
    kind: 'update_tool_call', messageId, toolCallId: tcEdit4,
    patch: {
      status: 'completed', duration: 18,
      diff: fullChangelog.find((c) => c.filePath === '.env.example')!.diff,
      output: '3 lines written',
    },
  };
  yield {
    kind: 'add_changelog_entry',
    entry: { ...fullChangelog.find((c) => c.filePath === '.env.example')!, accepted: null },
  };
  yield { kind: 'patch_plan_step', stepId: stepIds[3], patch: { status: 'completed' } };
  yield { kind: 'update_todo', todoId: 't-4', patch: { status: 'completed' } };
  yield { kind: 'update_todo', todoId: 't-5', patch: { status: 'current' } };
  yield { kind: 'set_context', used: 35200 };

  // ── Step 5a: Clear npm cache — needs approval ──
  yield { kind: 'wait', ms: 500 };
  yield* streamText(
    messageId,
    `\n\nBefore installing the new packages, I want to clear the npm cache to avoid stale resolutions. This command isn't on your allowlist yet — can I run it?`
  );

  const tcClean = `tc-${uid()}`;
  yield { kind: 'wait', ms: 200 };
  yield {
    kind: 'add_tool_call', messageId,
    toolCall: {
      id: tcClean, type: 'run_command', status: 'pending-approval',
      target: 'rm -rf node_modules/.cache',
      requiresApproval: true, isWhitelisted: false,
    },
  };

  yield { kind: 'await_approval', toolCallId: tcClean };
  const cleanDecision =
    ((_input.ctx.lastApproval && _input.ctx.lastApproval[tcClean]) || 'approved') as ApprovalDecisionLocal;

  if (cleanDecision === 'denied') {
    yield {
      kind: 'update_tool_call', messageId, toolCallId: tcClean,
      patch: { status: 'failed', duration: 0, output: 'Denied by user. Skipping cache clear.' },
    };
    yield { kind: 'wait', ms: 250 };
    yield* streamText(messageId, ` No problem — skipping cache clear and moving on to install.`);
  } else {
    yield {
      kind: 'update_tool_call', messageId, toolCallId: tcClean,
      patch: {
        status: 'running',
        isWhitelisted: cleanDecision === 'approved-whitelist',
      },
    };
    yield { kind: 'wait', ms: 700 };
    yield {
      kind: 'update_tool_call', messageId, toolCallId: tcClean,
      patch: {
        status: 'completed', duration: 680,
        output: 'npm cache cleared',
        stdout:
          '> rm -rf node_modules/.cache\n' +
          'Removed 1 directory, 142 files\n' +
          'Freed 18.4 MB of disk space.',
      },
    };
    if (cleanDecision === 'approved-whitelist') {
      yield {
        kind: 'toast',
        title: 'Added to allowlist',
        description: '“rm -rf node_modules/.cache” will run automatically next time.',
        variant: 'default',
      };
    }
  }

  // ── Step 5b: Install packages (whitelisted — auto-allowed) ──
  yield { kind: 'wait', ms: 400 };
  yield* streamText(
    messageId,
    `\n\nInstalling dependencies now — \`npm install\` is on your allowlist so this runs automatically.`
  );

  const tcInstall = `tc-${uid()}`;
  yield { kind: 'wait', ms: 200 };
  yield {
    kind: 'add_tool_call', messageId,
    toolCall: {
      id: tcInstall, type: 'run_command', status: 'running',
      target: 'npm install jsonwebtoken bcryptjs @types/jsonwebtoken @types/bcryptjs',
      requiresApproval: false, isWhitelisted: true,
    },
  };
  // npm install can be slow — the live "Running… Xs" ticker kicks in
  // automatically thanks to `runningSince` on the tool call.
  yield { kind: 'wait', ms: 3200 };
  yield {
    kind: 'update_tool_call', messageId, toolCallId: tcInstall,
    patch: {
      status: 'completed', duration: 3200,
      output: 'added 12 packages in 3.2s',
      stdout:
        '> npm install jsonwebtoken bcryptjs @types/jsonwebtoken @types/bcryptjs\n' +
        '\n' +
        'added 12 packages, and audited 412 packages in 3s\n' +
        '\n' +
        '  added jsonwebtoken@9.0.2\n' +
        '  added bcryptjs@2.4.3\n' +
        '  added @types/jsonwebtoken@9.0.5\n' +
        '  added @types/bcryptjs@2.4.6\n' +
        '\n' +
        'found 0 vulnerabilities',
    },
  };
  yield { kind: 'update_todo', todoId: 't-5', patch: { status: 'completed' } };

  // ── Wrap-up + build summary ──
  yield { kind: 'wait', ms: 450 };
  yield* streamText(
    messageId,
    `\n\nDone. All four plan steps finished, four files changed, and dependencies installed. Review the changelog panel to accept or reject the individual files.`
  );
  yield { kind: 'set_context', used: 42800 };

  yield { kind: 'wait', ms: 400 };
  yield {
    kind: 'patch_message',
    messageId,
    patch: { buildSummaryRef: { id: 'bs-auth', title: 'Build Summary: Authentication', autoOpen: false } },
  };
  yield { kind: 'end_message', messageId };

  yield { kind: 'wait', ms: 300 };
  yield {
    kind: 'add_todo_snapshot_message',
    messageId,
    todos: todos.map((t) => ({ ...t, status: 'completed' as const })),
    title: 'All todos completed',
  };

  yield {
    kind: 'open_build_summary',
    buildRef: { id: 'bs-auth', title: 'Build Summary: Authentication', autoOpen: true },
  };

  yield {
    kind: 'toast',
    title: 'Build complete',
    description: '4 files changed, 12 packages installed.',
    variant: 'default',
  };
}


// ── Scenario: generic fallback ──
export async function* genericResponseScenario(input: ScenarioInput): AsyncGenerator<SimEvent, void, unknown> {
  const messageId = `msg-${Date.now()}-ai`;
  const payload = (input.payload as { userPrompt?: string } | undefined) || {};
  const prompt = payload.userPrompt || 'your request';
  const aiMsg: ChatMessage = {
    id: messageId,
    role: 'assistant',
    content: '',
    timestamp: nowStamp(),
    isStreaming: true,
  };

  yield { kind: 'wait', ms: 300 };
  yield { kind: 'start_message', message: aiMsg };
  yield* streamText(
    messageId,
    `I'll help you with "${prompt}". In a real session I'd analyze the codebase and draft a plan — this is a UI preview, so responses are scripted.`
  );
  yield { kind: 'end_message', messageId };
}

export const SCENARIOS = {
  'intro-clarify': introClarifyScenario,
  'plan-generate': planGenerateScenario,
  'plan-review-update': planReviewUpdateScenario,
  'build-execute': buildExecuteScenario,
  'generic': genericResponseScenario,
};

// ── Scenario: explain ──
// Agent reads key files and streams a detailed explanation.
export async function* explainScenario(_input: ScenarioInput): AsyncGenerator<SimEvent, void, unknown> {
  const messageId = `msg-${Date.now()}-ai`;
  yield { kind: 'wait', ms: 300 };
  yield {
    kind: 'start_message',
    message: { id: messageId, role: 'assistant', content: '', timestamp: nowStamp(), isStreaming: true },
  };

  yield* streamThinking(
    messageId,
    `The user wants an explanation of the authentication system. I should read the key files to understand the current implementation:\n- src/middleware/auth.ts — the JWT verification middleware\n- src/routes/auth.ts — the registration and login endpoints\n- src/models/User.ts — the data model\n\nThen I'll provide a clear, structured explanation with code references.`
  );

  // Contextual reads — follow the thinking block
  const reads = [
    { id: `tc-${uid()}`, target: 'src/middleware/auth.ts', ms: 23 },
    { id: `tc-${uid()}`, target: 'src/routes/auth.ts', ms: 31 },
    { id: `tc-${uid()}`, target: 'src/models/User.ts', ms: 18 },
  ];
  for (const r of reads) {
    yield { kind: 'wait', ms: 130 };
    yield { kind: 'add_tool_call', messageId, toolCall: { id: r.id, type: 'read_file', status: 'running', target: r.target } };
    yield { kind: 'wait', ms: r.ms + 160 };
    yield { kind: 'update_tool_call', messageId, toolCallId: r.id, patch: { status: 'completed', duration: r.ms, output: 'read ok' } };
  }

  yield { kind: 'wait', ms: 350 };
  yield* streamText(messageId, `Here's how the authentication system works:\n\n`);
  yield* streamText(messageId, `## Overview\n\nThe auth system uses **JWT (JSON Web Tokens)** with a stateless verification model. There are three key files:\n\n`);
  yield* streamText(messageId, `**\`src/models/User.ts\`** — The Mongoose schema stores \`email\`, \`password\` (bcrypt hash), \`role\`, and \`createdAt\`. The email field has a unique index.\n\n`);
  yield* streamText(messageId, `**\`src/routes/auth.ts\`** — Two endpoints:\n- \`POST /register\` hashes the password with bcrypt and signs a JWT on success\n- \`POST /login\` compares the submitted password with the stored hash and returns a fresh JWT\n\n`);
  yield* streamText(messageId, `**\`src/middleware/auth.ts\`** — Validates the \`Authorization: Bearer <token>\` header on each protected route. If the token is missing it returns **401**; if invalid or expired it returns **403**.\n\n`);
  yield* streamText(messageId, `## Token Flow\n\n1. User registers → server returns JWT\n2. Client stores JWT (localStorage or cookie)\n3. On each API call, client sends \`Authorization: Bearer <jwt>\`\n4. Middleware verifies → attaches \`req.user\` → route handler runs\n\nThe token is signed with \`JWT_SECRET\` from env and expires per \`JWT_EXPIRES_IN\`.`);

  yield { kind: 'end_message', messageId };
  yield { kind: 'set_context', used: 11400 };
}

// ── Scenario: review ──
// Agent reads files and streams a code review with categorized issues.
export async function* reviewScenario(_input: ScenarioInput): AsyncGenerator<SimEvent, void, unknown> {
  const messageId = `msg-${Date.now()}-ai`;
  yield { kind: 'wait', ms: 300 };
  yield {
    kind: 'start_message',
    message: { id: messageId, role: 'assistant', content: '', timestamp: nowStamp(), isStreaming: true },
  };

  yield* streamThinking(
    messageId,
    `Code review requested. I'll look at the auth-related files for security issues, missing validation, and code quality concerns. Key areas to check:\n1. Password security — are we using bcrypt correctly?\n2. JWT secret validation at startup\n3. Missing input validation on register/login routes\n4. Error messages that could leak user existence\n5. Rate limiting on auth endpoints`
  );

  const reads = [
    { id: `tc-${uid()}`, target: 'src/routes/auth.ts', ms: 31 },
    { id: `tc-${uid()}`, target: 'src/middleware/auth.ts', ms: 23 },
    { id: `tc-${uid()}`, target: 'src/models/User.ts', ms: 18 },
  ];
  for (const r of reads) {
    yield { kind: 'wait', ms: 110 };
    yield { kind: 'add_tool_call', messageId, toolCall: { id: r.id, type: 'read_file', status: 'running', target: r.target } };
    yield { kind: 'wait', ms: r.ms + 150 };
    yield { kind: 'update_tool_call', messageId, toolCallId: r.id, patch: { status: 'completed', duration: r.ms, output: 'read ok' } };
  }
  const searchId = `tc-${uid()}`;
  yield { kind: 'wait', ms: 140 };
  yield { kind: 'add_tool_call', messageId, toolCall: { id: searchId, type: 'search_files', status: 'running', target: '**/*.ts (rate-limit|helmet|joi|zod)' } };
  yield { kind: 'wait', ms: 280 };
  yield { kind: 'update_tool_call', messageId, toolCallId: searchId, patch: { status: 'completed', duration: 48, output: '0 matches' } };

  yield { kind: 'wait', ms: 400 };
  yield* streamText(messageId, `## Code Review — Auth Module\n\nFound **4 issues** (1 high, 2 medium, 1 low):\n\n`);
  yield* streamText(messageId, `### 🔴 HIGH — User Enumeration via Login Error\n\n\`src/routes/auth.ts:17\` — The login endpoint returns different error messages for "user not found" vs "wrong password". An attacker can probe which emails are registered.\n\n**Fix:** Return a single generic message: \`"Invalid email or password"\`\n\n`);
  yield* streamText(messageId, `### 🟡 MEDIUM — No Input Validation on \`/register\`\n\nThe register route doesn't validate email format, minimum password length, or name length. Malformed data goes straight into bcrypt and Mongoose.\n\n**Fix:** Add Zod or Joi schema validation at the route level before processing.\n\n`);
  yield* streamText(messageId, `### 🟡 MEDIUM — No Rate Limiting on Auth Endpoints\n\nBoth \`/register\` and \`/login\` are unprotected against brute-force attacks. No rate limiting middleware detected in the codebase.\n\n**Fix:** Add \`express-rate-limit\` (e.g. max 5 login attempts per 15 min per IP).\n\n`);
  yield* streamText(messageId, `### 🟢 LOW — JWT Secret Not Validated at Startup\n\n\`process.env.JWT_SECRET\` is used without a startup check. If the variable is unset the server starts but all token operations throw at runtime.\n\n**Fix:** Add a startup guard:\n\`\`\`ts\nif (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is required');\n\`\`\`\n\nOverall the auth structure is solid — these fixes will close the main attack surface.`);

  yield { kind: 'end_message', messageId };
  yield { kind: 'set_context', used: 14800 };
}

// ── Scenario: debug ──
// Agent traces an error, reads the source, runs a test, finds root cause + fix.
export async function* debugScenario(_input: ScenarioInput): AsyncGenerator<SimEvent, void, unknown> {
  const messageId = `msg-${Date.now()}-ai`;
  yield { kind: 'wait', ms: 300 };
  yield {
    kind: 'start_message',
    message: { id: messageId, role: 'assistant', content: '', timestamp: nowStamp(), isStreaming: true },
  };

  yield* streamThinking(
    messageId,
    `The user is reporting a TypeError in auth middleware. Most likely causes:\n1. req.user is being accessed before middleware runs\n2. JWT_SECRET env var is undefined causing jwt.verify to throw\n3. Authorization header is present but malformed\n\nI'll read the middleware source, run the failing test, and search for where req.user is consumed.`
  );

  const read1Id = `tc-${uid()}`;
  yield { kind: 'wait', ms: 120 };
  yield { kind: 'add_tool_call', messageId, toolCall: { id: read1Id, type: 'read_file', status: 'running', target: 'src/middleware/auth.ts' } };
  yield { kind: 'wait', ms: 220 };
  yield { kind: 'update_tool_call', messageId, toolCallId: read1Id, patch: { status: 'completed', duration: 23, output: 'read ok' } };

  const searchId = `tc-${uid()}`;
  yield { kind: 'wait', ms: 120 };
  yield { kind: 'add_tool_call', messageId, toolCall: { id: searchId, type: 'search_files', status: 'running', target: 'req.user (routes)' } };
  yield { kind: 'wait', ms: 310 };
  yield { kind: 'update_tool_call', messageId, toolCallId: searchId, patch: { status: 'completed', duration: 44, output: '3 usages in src/routes/' } };

  yield { kind: 'wait', ms: 350 };
  yield* streamText(messageId, `Found the issue. Let me run the auth test suite to confirm:\n\n`);

  const runId = `tc-${uid()}`;
  yield { kind: 'wait', ms: 180 };
  yield { kind: 'add_tool_call', messageId, toolCall: { id: runId, type: 'run_command', status: 'running', target: 'npm test -- --testPathPattern=auth', isWhitelisted: true, requiresApproval: false } };
  yield { kind: 'wait', ms: 1200 };
  yield {
    kind: 'update_tool_call', messageId, toolCallId: runId,
    patch: {
      status: 'completed', duration: 1180,
      output: '3 passed, 1 failed',
      stdout: `FAIL src/tests/auth.test.ts\n  ✓ POST /register returns 200 (42ms)\n  ✓ POST /login returns token (38ms)\n  ✓ Protected route allows valid token (29ms)\n  ✗ Protected route rejects missing token\n    TypeError: Cannot read properties of undefined (reading 'role')\n      at authMiddleware (src/middleware/auth.ts:8:17)\n\nTests: 1 failed, 3 passed`,
    },
  };

  yield { kind: 'wait', ms: 300 };
  yield* streamText(messageId, `**Root cause identified.**\n\nIn \`src/middleware/auth.ts\` line 8, \`req.user.role\` is accessed before the \`try/catch\` block runs. When no \`Authorization\` header is present the code throws \`TypeError: Cannot read properties of undefined\` instead of returning 401.\n\n`);
  yield* streamText(messageId, `**Fix:** Move the header-presence check above the destructure:\n\`\`\`ts\n// Before (broken):\nconst { role } = req.user; // ← throws when user is undefined\n\n// After (fixed):\nconst token = req.headers.authorization?.split(' ')[1];\nif (!token) return res.status(401).json({ error: 'Auth required' });\n// …then verify and assign req.user before accessing it\n\`\`\`\n\nShall I apply this fix?`);

  yield { kind: 'end_message', messageId };
  yield { kind: 'set_context', used: 16200 };
}

// ── Scenario: init ──
// Reads the codebase and writes AGENTS.md.
export async function* initScenario(_input: ScenarioInput): AsyncGenerator<SimEvent, void, unknown> {
  const messageId = `msg-${Date.now()}-ai`;
  yield { kind: 'wait', ms: 200 };
  yield {
    kind: 'start_message',
    message: { id: messageId, role: 'assistant', content: '', timestamp: nowStamp(), isStreaming: true },
  };

  yield* streamThinking(
    messageId,
    `The user ran /init. I need to read the key project files to build a comprehensive AGENTS.md that will help AI agents understand this codebase:\n- package.json — dependencies and scripts\n- tsconfig.json — TypeScript config\n- src/ structure — main application files\n- README.md if present\n\nThen I'll write AGENTS.md with project overview, conventions, key files, and build commands.`
  );

  yield* streamText(messageId, `Reading the codebase to generate \`AGENTS.md\`…\n\n`);

  const filesToRead = [
    { id: `tc-${uid()}`, target: 'package.json', ms: 14 },
    { id: `tc-${uid()}`, target: 'tsconfig.json', ms: 12 },
    { id: `tc-${uid()}`, target: 'src/app.ts', ms: 19 },
    { id: `tc-${uid()}`, target: 'src/server.ts', ms: 17 },
    { id: `tc-${uid()}`, target: 'src/routes/index.ts', ms: 15 },
    { id: `tc-${uid()}`, target: 'src/models/User.ts', ms: 18 },
    { id: `tc-${uid()}`, target: 'src/middleware/auth.ts', ms: 23 },
  ];
  for (const f of filesToRead) {
    yield { kind: 'wait', ms: 100 };
    yield { kind: 'add_tool_call', messageId, toolCall: { id: f.id, type: 'read_file', status: 'running', target: f.target } };
    yield { kind: 'wait', ms: f.ms + 120 };
    yield { kind: 'update_tool_call', messageId, toolCallId: f.id, patch: { status: 'completed', duration: f.ms } };
  }

  yield { kind: 'wait', ms: 400 };
  yield* streamText(messageId, `Read ${filesToRead.length} files. Writing \`AGENTS.md\`…`);

  const writeId = `tc-${uid()}`;
  yield { kind: 'wait', ms: 220 };
  yield { kind: 'add_tool_call', messageId, toolCall: { id: writeId, type: 'create_file', status: 'running', target: 'AGENTS.md' } };
  yield { kind: 'wait', ms: 650 };
  yield { kind: 'update_tool_call', messageId, toolCallId: writeId, patch: { status: 'completed', duration: 52, output: '68 lines written' } };

  yield { kind: 'wait', ms: 300 };
  yield* streamText(messageId, `\n\n\`AGENTS.md\` created at the project root. It contains:\n- **Project overview** — Express + TypeScript REST API with Mongoose\n- **Build commands** — \`npm run dev\`, \`npm test\`, \`npm run build\`\n- **Key files** — routes, middleware, models, env vars\n- **Conventions** — async/await, bcrypt for passwords, JWT for auth\n- **Test strategy** — Jest with supertest for integration tests\n\nFuture agents will automatically read this file when starting a session in this project.`);

  yield { kind: 'end_message', messageId };
  yield {
    kind: 'toast',
    title: 'AGENTS.md created',
    description: 'AI agents will now load this context on every session.',
    variant: 'default',
  };
  yield { kind: 'set_context', used: 9800 };
}

// ── Scenario: multi-agent ──
// Main agent spawns specialized sub-agents and coordinates their work.
export async function* multiAgentScenario(_input: ScenarioInput): AsyncGenerator<SimEvent, void, unknown> {
  const messageId = `msg-${Date.now()}-ai`;
  yield { kind: 'wait', ms: 300 };
  yield {
    kind: 'start_message',
    message: { id: messageId, role: 'assistant', content: '', timestamp: nowStamp(), isStreaming: true },
  };

  yield* streamThinking(
    messageId,
    `This is a large refactor that touches the data model, API layer, and tests simultaneously. Rather than working linearly I'll coordinate three specialized agents in parallel:\n1. Architect Agent — analyzes the current structure and plans the refactored module boundaries\n2. Coder Agent — implements the changes following the architecture doc\n3. Reviewer Agent — verifies the implementation against the plan and runs tests\n\nThis parallel approach should be significantly faster than sequential execution.`
  );

  yield { kind: 'wait', ms: 200 };
  yield* streamText(
    messageId,
    `This refactor spans multiple layers — I'm coordinating three specialist agents to work this in parallel.\n\n`
  );

  // ── Spawn Architect ──
  const architectId = `agent-${uid()}`;
  const architect: SubAgent = {
    id: architectId, name: 'Architect Agent', type: 'architect',
    task: 'Analyze existing auth module and design the refactored structure with clear module boundaries',
    status: 'running',
  };
  yield { kind: 'wait', ms: 300 };
  yield { kind: 'spawn_agent', messageId, agent: architect };

  // Architect tool calls
  for (const target of ['src/middleware/auth.ts', 'src/routes/auth.ts', 'src/models/User.ts']) {
    const tcId = `tc-${uid()}`;
    yield { kind: 'wait', ms: 120 };
    yield { kind: 'agent_tool_call', messageId, agentId: architectId, toolCall: { id: tcId, type: 'read_file', status: 'running', target } };
    yield { kind: 'wait', ms: 200 };
    yield { kind: 'agent_tool_update', messageId, agentId: architectId, toolCallId: tcId, patch: { status: 'completed', duration: 22 } };
  }
  const archWriteId = `tc-${uid()}`;
  yield { kind: 'wait', ms: 150 };
  yield { kind: 'agent_tool_call', messageId, agentId: architectId, toolCall: { id: archWriteId, type: 'create_file', status: 'running', target: '.agora/ARCH.md' } };
  yield { kind: 'wait', ms: 500 };
  yield { kind: 'agent_tool_update', messageId, agentId: architectId, toolCallId: archWriteId, patch: { status: 'completed', duration: 48 } };
  yield { kind: 'agent_complete', messageId, agentId: architectId, output: 'Architecture doc written to .agora/ARCH.md with 3 refactored modules' };

  // ── Spawn Coder ──
  const coderId = `agent-${uid()}`;
  const coder: SubAgent = {
    id: coderId, name: 'Coder Agent', type: 'coder',
    task: 'Implement the refactored auth module following the architecture plan',
    status: 'running',
  };
  yield { kind: 'wait', ms: 200 };
  yield { kind: 'spawn_agent', messageId, agent: coder };

  const coderFiles = [
    { target: '.agora/ARCH.md', type: 'read_file' as const, ms: 16 },
    { target: 'src/auth/index.ts', type: 'create_file' as const, ms: 420 },
    { target: 'src/auth/jwt.ts', type: 'create_file' as const, ms: 310 },
    { target: 'src/auth/middleware.ts', type: 'create_file' as const, ms: 280 },
    { target: 'src/routes/auth.ts', type: 'edit_file' as const, ms: 350 },
  ];
  for (const f of coderFiles) {
    const tcId = `tc-${uid()}`;
    yield { kind: 'wait', ms: 100 };
    yield { kind: 'agent_tool_call', messageId, agentId: coderId, toolCall: { id: tcId, type: f.type, status: 'running', target: f.target } };
    yield { kind: 'wait', ms: f.ms };
    yield { kind: 'agent_tool_update', messageId, agentId: coderId, toolCallId: tcId, patch: { status: 'completed', duration: f.ms } };
  }
  yield { kind: 'agent_complete', messageId, agentId: coderId, output: 'Created 3 new files, updated 1 existing file — auth module fully refactored' };

  // ── Spawn Reviewer ──
  const reviewerId = `agent-${uid()}`;
  const reviewer: SubAgent = {
    id: reviewerId, name: 'Reviewer Agent', type: 'reviewer',
    task: 'Review refactored code against the architecture plan and run the test suite',
    status: 'running',
  };
  yield { kind: 'wait', ms: 200 };
  yield { kind: 'spawn_agent', messageId, agent: reviewer };

  const reviewFiles = [
    { target: 'src/auth/index.ts', type: 'read_file' as const, ms: 18 },
    { target: 'src/auth/jwt.ts', type: 'read_file' as const, ms: 15 },
    { target: 'src/auth/middleware.ts', type: 'read_file' as const, ms: 16 },
  ];
  for (const f of reviewFiles) {
    const tcId = `tc-${uid()}`;
    yield { kind: 'wait', ms: 100 };
    yield { kind: 'agent_tool_call', messageId, agentId: reviewerId, toolCall: { id: tcId, type: f.type, status: 'running', target: f.target } };
    yield { kind: 'wait', ms: f.ms + 140 };
    yield { kind: 'agent_tool_update', messageId, agentId: reviewerId, toolCallId: tcId, patch: { status: 'completed', duration: f.ms } };
  }
  const testId = `tc-${uid()}`;
  yield { kind: 'wait', ms: 120 };
  yield { kind: 'agent_tool_call', messageId, agentId: reviewerId, toolCall: { id: testId, type: 'run_command', status: 'running', target: 'npm test -- --testPathPattern=auth', isWhitelisted: true } };
  yield { kind: 'wait', ms: 1100 };
  yield { kind: 'agent_tool_update', messageId, agentId: reviewerId, toolCallId: testId, patch: { status: 'completed', duration: 980, output: '4 passed, 0 failed' } };
  yield { kind: 'agent_complete', messageId, agentId: reviewerId, output: 'All 4 tests passing — no issues found' };

  yield { kind: 'wait', ms: 400 };
  yield* streamText(
    messageId,
    `\n\nAll three agents completed successfully:\n- **Architect** created the module boundary design\n- **Coder** implemented the refactor across 4 files\n- **Reviewer** confirmed all 4 tests pass\n\nThe auth module is now split into \`src/auth/index.ts\`, \`src/auth/jwt.ts\`, and \`src/auth/middleware.ts\` with clean separation of concerns. Ready to review the changes?`
  );

  yield { kind: 'end_message', messageId };
  yield { kind: 'set_context', used: 42800 };
}

// ── Extended SCENARIOS map (includes all modes) ──
export const SCENARIOS_EXTENDED = {
  ...SCENARIOS,
  'explain':     explainScenario,
  'review':      reviewScenario,
  'debug':       debugScenario,
  'init':        initScenario,
  'multi-agent': multiAgentScenario,
};

// ── Scenario router ──
// Chooses a scenario based on message content + app state hints.
export function chooseScenario(
  userPrompt: string,
  hints: { hasPlan: boolean; hasAnsweredClarification: boolean; mode?: string }
): string {
  const lower = userPrompt.toLowerCase().trim();

  // Mode-specific scenarios (early exit — user explicitly selected a mode)
  if (hints.mode === 'explain') return 'explain';
  if (hints.mode === 'review') return 'review';
  if (hints.mode === 'debug')  return 'debug';

  // Command-based
  if (lower.startsWith('/init')) return 'init';
  if (lower.startsWith('/explain')) return 'explain';
  if (lower.startsWith('/review'))  return 'review';
  if (lower.startsWith('/debug'))   return 'debug';

  // Natural-language keyword detection — explain
  if (
    lower.includes('explain') ||
    lower.startsWith('how does') ||
    lower.startsWith('what does') ||
    lower.startsWith('what is') ||
    lower.startsWith('how do')
  ) return 'explain';

  // Natural-language keyword detection — review
  if (
    lower.includes('review') ||
    lower.includes('check my code') ||
    lower.includes('look at my code') ||
    lower.includes('give me feedback')
  ) return 'review';

  // Natural-language keyword detection — debug
  if (
    lower.includes('debug') ||
    lower.includes('fix this') ||
    lower.includes('fix the') ||
    lower.includes("why doesn't") ||
    lower.includes("why isn't") ||
    lower.includes('getting an error') ||
    lower.includes('not working')
  ) return 'debug';

  // Natural-language keyword detection — init
  if (
    lower.includes('initialize') ||
    lower.includes('init project') ||
    lower.includes('new project') ||
    lower.includes('scaffold') ||
    lower.includes('bootstrap')
  ) return 'init';

  // Multi-agent trigger keywords
  if (
    lower.includes('refactor all') ||
    lower.includes('entire') ||
    lower.includes('coordinate') ||
    lower.includes('multiple agents') ||
    lower.includes('in parallel')
  ) return 'multi-agent';

  // Build flow
  if (!hints.hasPlan && !hints.hasAnsweredClarification) {
    return 'intro-clarify';
  }
  if (hints.hasAnsweredClarification && !hints.hasPlan) {
    return 'plan-generate';
  }
  if (lower.includes('execute') || lower.includes('build it') || lower.includes('go ahead')) {
    return 'build-execute';
  }
  return 'generic';
}
