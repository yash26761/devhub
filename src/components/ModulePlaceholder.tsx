import type { NavItem } from '../types/navigation';
import { Card } from './Card';
import { EmptyState } from './EmptyState';
import { NavIcon } from './Icons';
import styles from './ModulePlaceholder.module.css';

interface ModulePlaceholderProps {
  item: NavItem;
  onReturnDashboard: () => void;
}

export function ModulePlaceholder({
  item,
  onReturnDashboard,
}: ModulePlaceholderProps) {
  return (
    <div className={styles.container}>
      <Card title={item.label} subtitle={item.section}>
        <div>
          <span className={styles.badge}>Phase 1 · Design Foundation</span>
        </div>
        <EmptyState
          icon={<NavIcon id={item.id} size={18} />}
          title={`${item.label} is not implemented yet`}
          description={`${item.description} This view is a structural placeholder for Phase 1.`}
          action={
            <button
              type="button"
              className={styles.backBtn}
              onClick={onReturnDashboard}
            >
              Return to Dashboard
            </button>
          }
        />
      </Card>
    </div>
  );
}
