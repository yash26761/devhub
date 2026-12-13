import { useState } from 'react';
import { getTabId, getTabPanelId } from '../../utils/tabIds';
import { Tabs } from '../Tabs';
import { Base64Tool } from './Base64Tool';
import { ColorTool } from './ColorTool';
import { JsonTool } from './JsonTool';
import { RegexTool } from './RegexTool';
import { TimestampTool } from './TimestampTool';
import styles from './Toolkit.module.css';
import { UrlTool } from './UrlTool';
import { UuidTool } from './UuidTool';

type ToolkitTabId =
  | 'json'
  | 'uuid'
  | 'base64'
  | 'url'
  | 'timestamp'
  | 'regex'
  | 'color';

interface ToolkitTab {
  id: ToolkitTabId;
  label: string;
}

const TOOLKIT_TABS: readonly ToolkitTab[] = [
  { id: 'json', label: 'JSON Formatter' },
  { id: 'uuid', label: 'UUID Generator' },
  { id: 'base64', label: 'Base64' },
  { id: 'url', label: 'URL Encoder' },
  { id: 'timestamp', label: 'Timestamp' },
  { id: 'regex', label: 'Regex Tester' },
  { id: 'color', label: 'Color Converter' },
];

export function DeveloperToolkitView() {
  const [activeTab, setActiveTab] = useState<ToolkitTabId>('json');

  return (
    <div className={styles.toolkit}>
      <header className={styles.header}>
        <h2 className={styles.heading}>Developer Toolkit</h2>
        <p className={styles.subheading}>
          Fast, browser-native utilities for formatting, encoding, generation,
          and inspection.
        </p>
      </header>

      <Tabs
        items={TOOLKIT_TABS}
        activeId={activeTab}
        onChange={setActiveTab}
        ariaLabel="Developer tools"
        idPrefix="toolkit"
      />

      <div
        role="tabpanel"
        id={getTabPanelId('toolkit', activeTab)}
        aria-labelledby={getTabId('toolkit', activeTab)}
      >
        {activeTab === 'json' && <JsonTool />}
        {activeTab === 'uuid' && <UuidTool />}
        {activeTab === 'base64' && <Base64Tool />}
        {activeTab === 'url' && <UrlTool />}
        {activeTab === 'timestamp' && <TimestampTool />}
        {activeTab === 'regex' && <RegexTool />}
        {activeTab === 'color' && <ColorTool />}
      </div>
    </div>
  );
}
