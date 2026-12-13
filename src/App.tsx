import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { DashboardView } from './components/DashboardView';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { NAV_ITEMS } from './data/navigation';
import type { NavItemId, ThemeMode } from './types/navigation';
import type { WorkspacePreferences } from './types/settings';
import {
  loadWorkspacePreferences,
  saveWorkspacePreferences,
} from './utils/workspaceBackup';
import './App.css';

const AiWorkspaceView = lazy(() =>
  import('./components/ai/AiWorkspaceView').then((m) => ({
    default: m.AiWorkspaceView,
  })),
);
const CommandCenterView = lazy(() =>
  import('./components/commands/CommandCenterView').then((m) => ({
    default: m.CommandCenterView,
  })),
);
const FocusWorkspaceView = lazy(() =>
  import('./components/focus/FocusWorkspaceView').then((m) => ({
    default: m.FocusWorkspaceView,
  })),
);
const LearningHubView = lazy(() =>
  import('./components/learning/LearningHubView').then((m) => ({
    default: m.LearningHubView,
  })),
);
const DeveloperNotesView = lazy(() =>
  import('./components/notes/DeveloperNotesView').then((m) => ({
    default: m.DeveloperNotesView,
  })),
);
const ProjectManagerView = lazy(() =>
  import('./components/projects/ProjectManagerView').then((m) => ({
    default: m.ProjectManagerView,
  })),
);
const SettingsView = lazy(() =>
  import('./components/settings/SettingsView').then((m) => ({
    default: m.SettingsView,
  })),
);
const DeveloperToolkitView = lazy(() =>
  import('./components/toolkit/DeveloperToolkitView').then((m) => ({
    default: m.DeveloperToolkitView,
  })),
);
const CodeVaultView = lazy(() =>
  import('./components/vault/CodeVaultView').then((m) => ({
    default: m.CodeVaultView,
  })),
);

const SIDEBAR_ID = 'devhub-sidebar';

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
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 960px)').matches
      : false,
  );
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);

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
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(max-width: 960px)');
    const handleChange = (event: MediaQueryListEvent) => {
      setIsMobileViewport(event.matches);
      if (!event.matches) {
        setIsMobileMenuOpen(false);
      }
    };
    mq.addEventListener('change', handleChange);
    return () => {
      mq.removeEventListener('change', handleChange);
    };
  }, []);

  const activeItem =
    NAV_ITEMS.find((item) => item.id === activeNavId) ?? NAV_ITEMS[0];

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  return (
    <div className="shell">
      <Sidebar
        id={SIDEBAR_ID}
        activeId={activeNavId}
        searchQuery={searchQuery}
        isOpen={isMobileMenuOpen}
        isMobileViewport={isMobileViewport}
        returnFocusRef={menuButtonRef}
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
          isMenuOpen={isMobileMenuOpen}
          sidebarId={SIDEBAR_ID}
          menuButtonRef={menuButtonRef}
        />

        <main className="content">
          <Suspense
            fallback={
              <div
                style={{
                  padding: '24px',
                  color: 'var(--text-secondary)',
                  fontSize: '14px',
                }}
              >
                Loading module...
              </div>
            }
          >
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
              <DashboardView onNavigate={setActiveNavId} />
            )}
          </Suspense>
        </main>
      </div>
    </div>
  );
}

export default App;
