import { useEffect, useRef, type RefObject } from 'react';
import { NAV_ITEMS, NAV_SECTIONS } from '../data/navigation';
import type { NavItemId } from '../types/navigation';
import { BrandMark, CloseIcon, NavIcon } from './Icons';
import styles from './Sidebar.module.css';

interface SidebarProps {
  id: string;
  activeId: NavItemId;
  searchQuery: string;
  isOpen: boolean;
  isMobileViewport: boolean;
  returnFocusRef?: RefObject<HTMLButtonElement | null>;
  onSelect: (id: NavItemId) => void;
  onClose: () => void;
}

export function Sidebar({
  id,
  activeId,
  searchQuery,
  isOpen,
  isMobileViewport,
  returnFocusRef,
  onSelect,
  onClose,
}: SidebarProps) {
  const asideRef = useRef<HTMLElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!isMobileViewport) {
      wasOpenRef.current = false;
      return;
    }

    if (isOpen) {
      wasOpenRef.current = true;
      closeBtnRef.current?.focus();

      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
          return;
        }
        if (event.key !== 'Tab' || !asideRef.current) {
          return;
        }
        const focusable = Array.from(
          asideRef.current.querySelectorAll<HTMLElement>(
            'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!first || !last) return;

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      };

      document.addEventListener('keydown', handleKeyDown);
      return () => {
        document.removeEventListener('keydown', handleKeyDown);
      };
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      returnFocusRef?.current?.focus();
    }
  }, [isMobileViewport, isOpen, onClose, returnFocusRef]);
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
        id={id}
        ref={asideRef}
        className={`${styles.sidebar} ${isOpen ? styles.sidebarOpen : ''}`}
        role={isMobileViewport && isOpen ? 'dialog' : undefined}
        aria-modal={isMobileViewport && isOpen ? true : undefined}
        aria-label={
          isMobileViewport && isOpen
            ? 'Navigation menu'
            : 'Primary navigation'
        }
        inert={isMobileViewport && !isOpen ? true : undefined}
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
            ref={closeBtnRef}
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
          <span>DEVHUB v1.1.0</span>
          <span>Local-first</span>
        </div>
      </aside>
    </>
  );
}
