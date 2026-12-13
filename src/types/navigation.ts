export type ThemeMode = 'light' | 'dark';

export type NavItemId =
  | 'dashboard'
  | 'toolkit'
  | 'code-vault'
  | 'command-center'
  | 'projects'
  | 'focus'
  | 'notes'
  | 'learning'
  | 'ai-workspace'
  | 'settings';

export type NavSection = 'Core' | 'Workspace' | 'Intelligence' | 'System';

export interface NavItem {
  id: NavItemId;
  label: string;
  section: NavSection;
  description: string;
}
