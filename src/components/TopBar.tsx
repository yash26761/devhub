import type { ThemeMode } from '../types/navigation';
import { MenuIcon, MoonIcon, SearchIcon, SunIcon } from './Icons';
import styles from './TopBar.module.css';

interface TopBarProps {
  title: string;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenMenu: () => void;
}

export function TopBar({
  title,
  searchQuery,
  onSearchChange,
  theme,
  onToggleTheme,
  onOpenMenu,
}: TopBarProps) {
  const isDark = theme === 'dark';

  return (
    <header className={styles.topbar}>
      <div className={styles.left}>
        <button
          type="button"
          className={styles.menuBtn}
          onClick={onOpenMenu}
          aria-label="Open navigation menu"
        >
          <MenuIcon size={17} />
        </button>
        <h1 className={styles.pageTitle}>{title}</h1>
      </div>

      <div className={styles.actions}>
        <div className={styles.searchWrap}>
          <span className={styles.searchIcon}>
            <SearchIcon size={14} />
          </span>
          <input
            type="search"
            className={styles.searchInput}
            placeholder="Filter navigation..."
            aria-label="Filter navigation modules"
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
          />
        </div>

        <button
          type="button"
          className={styles.themeBtn}
          onClick={onToggleTheme}
          aria-pressed={isDark}
          aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
        >
          {isDark ? <SunIcon size={15} /> : <MoonIcon size={15} />}
          <span className={styles.themeLabel}>{isDark ? 'Light' : 'Dark'}</span>
        </button>
      </div>
    </header>
  );
}
