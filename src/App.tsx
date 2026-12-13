import { useEffect, useState } from 'react';
import { AiWorkspaceView } from './components/ai/AiWorkspaceView';
import { CommandCenterView } from './components/commands/CommandCenterView';
import { DashboardView } from './components/DashboardView';
import { FocusWorkspaceView } from './components/focus/FocusWorkspaceView';
import { LearningHubView } from './components/learning/LearningHubView';
import { ModulePlaceholder } from './components/ModulePlaceholder';
import { DeveloperNotesView } from './components/notes/DeveloperNotesView';
import { ProjectManagerView } from './components/projects/ProjectManagerView';
import { Sidebar } from './components/Sidebar';
import { SettingsView } from './components/settings/SettingsView';
import { DeveloperToolkitView } from './components/toolkit/DeveloperToolkitView';
import { TopBar } from './components/TopBar';
import { CodeVaultView } from './components/vault/CodeVaultView';
import { NAV_ITEMS } from './data/navigation';
import type { NavItemId, ThemeMode } from './types/navigation';
import type { WorkspacePreferences } from './types/settings';
import {
  loadWorkspacePreferences,
  saveWorkspacePreferences,
} from './utils/workspaceBackup';
import './App.css';

const THEME_STORAGE_KEY = 'devhub-theme';

function getInitialTheme(): ThemeMode {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') {
      return stored;
    }
  } catch {
    // Ignore storage access errors and fall back to default light theme.
  }
  return 'light';
}

export function App() {
  const [preferences, setPreferences] = useState<WorkspacePreferences>(
    loadWorkspacePreferences,
  );
  const [activeNavId, setActiveNavId] = useState<NavItemId>(
    () => loadWorkspacePreferences().defaultModule,
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors.
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.density = preferences.density;
    saveWorkspacePreferences(preferences);
  }, [preferences]);

  useEffect(() => {
    if (!isMobileMenuOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileMenuOpen]);

  const activeItem =
    NAV_ITEMS.find((item) => item.id === activeNavId) ?? NAV_ITEMS[0];

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  return (
    <div className="shell">
      <Sidebar
        activeId={activeNavId}
        searchQuery={searchQuery}
        isOpen={isMobileMenuOpen}
        onSelect={setActiveNavId}
        onClose={() => setIsMobileMenuOpen(false)}
      />

      <div className="workspace">
        <TopBar
          title={activeItem.label}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onOpenMenu={() => setIsMobileMenuOpen(true)}
        />

        <main className="content">
          {activeNavId === 'dashboard' ? (
            <DashboardView onNavigate={setActiveNavId} />
          ) : activeNavId === 'toolkit' ? (
            <DeveloperToolkitView />
          ) : activeNavId === 'code-vault' ? (
            <CodeVaultView />
          ) : activeNavId === 'command-center' ? (
            <CommandCenterView />
          ) : activeNavId === 'projects' ? (
            <ProjectManagerView />
          ) : activeNavId === 'focus' ? (
            <FocusWorkspaceView />
          ) : activeNavId === 'notes' ? (
            <DeveloperNotesView />
          ) : activeNavId === 'learning' ? (
            <LearningHubView />
          ) : activeNavId === 'ai-workspace' ? (
            <AiWorkspaceView />
          ) : activeNavId === 'settings' ? (
            <SettingsView
              theme={theme}
              onChangeTheme={setTheme}
              preferences={preferences}
              onUpdatePreferences={setPreferences}
            />
          ) : (
            <ModulePlaceholder
              item={activeItem}
              onReturnDashboard={() => setActiveNavId('dashboard')}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
