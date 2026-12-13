import { NAV_ITEMS, NAV_SECTIONS } from '../data/navigation';
import type { NavItemId } from '../types/navigation';
import { BrandMark, CloseIcon, NavIcon } from './Icons';
import styles from './Sidebar.module.css';

interface SidebarProps {
  activeId: NavItemId;
  searchQuery: string;
  isOpen: boolean;
  onSelect: (id: NavItemId) => void;
  onClose: () => void;
}

export function Sidebar({
  activeId,
  searchQuery,
  isOpen,
  onSelect,
  onClose,
}: SidebarProps) {
  const handleSelect = (id: NavItemId) => {
    onSelect(id);
    onClose();
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredItems = normalizedQuery
    ? NAV_ITEMS.filter(
        (item) =>
          item.label.toLowerCase().includes(normalizedQuery) ||
          item.section.toLowerCase().includes(normalizedQuery),
      )
    : NAV_ITEMS;

  return (
    <>
      {isOpen && (
        <div
          className={styles.backdrop}
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`${styles.sidebar} ${isOpen ? styles.sidebarOpen : ''}`}
        aria-label="Primary navigation"
      >
        <div className={styles.brandRow}>
          <div className={styles.brand}>
            <span className={styles.brandIcon}>
              <BrandMark size={17} />
            </span>
            <span className={styles.brandText}>
              <span className={styles.brandName}>DEVHUB</span>
              <span className={styles.brandTag}>Workspace</span>
            </span>
          </div>

          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Close navigation menu"
          >
            <CloseIcon size={17} />
          </button>
        </div>

        <nav className={styles.navScroll}>
          {filteredItems.length === 0 ? (
            <div className={styles.sectionTitle}>No matching modules</div>
          ) : (
            NAV_SECTIONS.map((section) => {
              const items = filteredItems.filter(
                (item) => item.section === section,
              );
              if (items.length === 0) {
                return null;
              }
              return (
                <div key={section} className={styles.section}>
                  <div className={styles.sectionTitle}>{section}</div>
                  {items.map((item) => {
                    const isActive = item.id === activeId;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`${styles.navItem} ${isActive ? styles.navItemActive : ''}`}
                        onClick={() => handleSelect(item.id)}
                        aria-current={isActive ? 'page' : undefined}
                      >
                        <NavIcon id={item.id} size={16} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </nav>

        <div className={styles.footer}>
          <span>Phase 1</span>
          <span>Design Foundation</span>
        </div>
      </aside>
    </>
  );
}
