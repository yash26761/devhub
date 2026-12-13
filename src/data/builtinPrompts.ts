import type { BuiltinPrompt, PromptCategory } from '../types/aiWorkspace';

export const PROMPT_CATEGORIES: readonly PromptCategory[] = [
  'Code Review',
  'Refactoring',
  'Bug Triage',
  'Test Generation',
  'Architecture Design',
  'Documentation',
  'Custom',
];

export const BUILTIN_PROMPTS: readonly BuiltinPrompt[] = [
  {
    id: 'builtin-prompt-code-review',
    title: 'Senior Code Review',
    category: 'Code Review',
    description:
      'Review a diff or module for correctness, edge cases, security, and maintainability.',
    template:
      'Review the following {{language}} code for correctness, edge-case handling, security risks, and maintainability.\n\nContext: {{context}}\n\nCode:\n```{{language}}\n{{code}}\n```\n\nProvide prioritized findings with concrete fixes.',
    tags: ['review', 'quality', 'security'],
    source: 'builtin',
  },
  {
    id: 'builtin-prompt-refactoring',
    title: 'Focused Refactoring Plan',
    category: 'Refactoring',
    description:
      'Simplify complex functions without changing external behavior.',
    template:
      'Refactor the following {{language}} code to improve readability and reduce duplication while preserving its public API.\n\nConstraints: {{constraints}}\n\nCode:\n```{{language}}\n{{code}}\n```',
    tags: ['refactor', 'clean-code'],
    source: 'builtin',
  },
  {
    id: 'builtin-prompt-bug-triage',
    title: 'Root Cause Bug Triage',
    category: 'Bug Triage',
    description:
      'Diagnose an error message and stack trace to identify the likely root cause.',
    template:
      'Analyze this {{language}} failure and propose the smallest safe fix.\n\nExpected behavior: {{expected}}\nActual error:\n{{error}}\n\nRelevant code:\n```{{language}}\n{{code}}\n```',
    tags: ['debugging', 'triage'],
    source: 'builtin',
  },
  {
    id: 'builtin-prompt-test-gen',
    title: 'Unit Test Suite Generator',
    category: 'Test Generation',
    description:
      'Generate focused unit tests covering happy paths, boundaries, and error states.',
    template:
      'Write unit tests using {{framework}} for the following {{language}} module. Cover success paths, boundary inputs, and failure cases.\n\nCode:\n```{{language}}\n{{code}}\n```',
    tags: ['testing', 'unit-tests'],
    source: 'builtin',
  },
  {
    id: 'builtin-prompt-arch-adr',
    title: 'Architecture Decision Record (ADR)',
    category: 'Architecture Design',
    description:
      'Draft a concise ADR comparing trade-offs for a technical decision.',
    template:
      'Draft an Architecture Decision Record for {{feature}}.\n\nProblem statement: {{problem}}\nConstraints: {{constraints}}\nOptions considered: {{options}}\n\nInclude Context, Decision, Consequences, and Risks.',
    tags: ['architecture', 'adr'],
    source: 'builtin',
  },
  {
    id: 'builtin-prompt-docs',
    title: 'API & Module Documentation',
    category: 'Documentation',
    description:
      'Produce clear usage documentation and parameter notes for a module.',
    template:
      'Write concise developer documentation for {{module_name}}.\n\nAudience: {{audience}}\nSource:\n```\n{{code}}\n```\n\nInclude purpose, key functions, usage example, and limitations.',
    tags: ['docs', 'readme'],
    source: 'builtin',
  },
];

export const BUILTIN_PROMPT_IDS: ReadonlySet<string> = new Set(
  BUILTIN_PROMPTS.map((p) => p.id),
);
