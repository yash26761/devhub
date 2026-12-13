import type { NavItem, NavSection } from '../types/navigation';

export const NAV_SECTIONS: readonly NavSection[] = [
  'Core',
  'Workspace',
  'Intelligence',
  'System',
];

export const NAV_ITEMS: readonly NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    section: 'Core',
    description: 'Overview of your workspace, projects, and daily focus.',
  },
  {
    id: 'toolkit',
    label: 'Developer Toolkit',
    section: 'Workspace',
    description: 'Local utilities for formatting, encoding, and inspection.',
  },
  {
    id: 'code-vault',
    label: 'Code Vault',
    section: 'Workspace',
    description: 'Reusable snippets, patterns, and reference templates.',
  },
  {
    id: 'command-center',
    label: 'Command Center',
    section: 'Workspace',
    description: 'Frequently used CLI commands and workflow shortcuts.',
  },
  {
    id: 'projects',
    label: 'Project Manager',
    section: 'Workspace',
    description: 'Track active repositories, milestones, and deliverables.',
  },
  {
    id: 'focus',
    label: 'Focus Workspace',
    section: 'Workspace',
    description: 'Distraction-free sessions and deep work intervals.',
  },
  {
    id: 'notes',
    label: 'Developer Notes',
    section: 'Workspace',
    description: 'Technical scratchpads, architecture notes, and logs.',
  },
  {
    id: 'learning',
    label: 'Learning Hub',
    section: 'Intelligence',
    description: 'Reading queue, documentation bookmarks, and study tracks.',
  },
  {
    id: 'ai-workspace',
    label: 'AI Workspace',
    section: 'Intelligence',
    description: 'Prompt templates and local assistant workflows.',
  },
  {
    id: 'settings',
    label: 'Settings',
    section: 'System',
    description: 'Appearance, keyboard preferences, and workspace defaults.',
  },
];
