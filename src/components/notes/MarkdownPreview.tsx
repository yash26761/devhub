import { Fragment } from 'react';
import { parseMarkdown, type InlineNode } from '../../utils/markdown';
import styles from './DeveloperNotes.module.css';

interface MarkdownPreviewProps {
  content: string;
}

function renderInlines(inlines: readonly InlineNode[]) {
  return inlines.map((node, index) => {
    switch (node.type) {
      case 'bold':
        return <strong key={index}>{node.text}</strong>;
      case 'italic':
        return <em key={index}>{node.text}</em>;
      case 'code':
        return (
          <code key={index} className={styles.mdCode}>
            {node.text}
          </code>
        );
      case 'link':
        return (
          <a
            key={index}
            href={node.href}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.mdLink}
          >
            {node.label}
          </a>
        );
      default:
        return <Fragment key={index}>{node.text}</Fragment>;
    }
  });
}

export function MarkdownPreview({ content }: MarkdownPreviewProps) {
  if (!content.trim()) {
    return (
      <div className={styles.previewBox}>
        <p className={styles.subheading}>
          Nothing to preview yet. Write Markdown in the editor to see a live
          preview.
        </p>
      </div>
    );
  }

  const blocks = parseMarkdown(content);

  return (
    <div className={styles.previewBox}>
      {blocks.map((block, index) => {
        switch (block.type) {
          case 'heading':
            if (block.level === 1) {
              return (
                <h1 key={index} className={styles.mdH1}>
                  {renderInlines(block.inlines)}
                </h1>
              );
            }
            if (block.level === 2) {
              return (
                <h2 key={index} className={styles.mdH2}>
                  {renderInlines(block.inlines)}
                </h2>
              );
            }
            return (
              <h3 key={index} className={styles.mdH3}>
                {renderInlines(block.inlines)}
              </h3>
            );
          case 'paragraph':
            return (
              <p key={index} className={styles.mdP}>
                {renderInlines(block.inlines)}
              </p>
            );
          case 'codeblock':
            return (
              <pre key={index} className={styles.mdPre}>
                <code>{block.code}</code>
              </pre>
            );
          case 'blockquote':
            return (
              <blockquote key={index} className={styles.mdQuote}>
                {renderInlines(block.inlines)}
              </blockquote>
            );
          case 'list':
            return block.ordered ? (
              <ol key={index} className={styles.mdList}>
                {block.items.map((item, itemIdx) => (
                  <li key={itemIdx}>{renderInlines(item)}</li>
                ))}
              </ol>
            ) : (
              <ul key={index} className={styles.mdList}>
                {block.items.map((item, itemIdx) => (
                  <li key={itemIdx}>{renderInlines(item)}</li>
                ))}
              </ul>
            );
          case 'hr':
            return <hr key={index} className={styles.mdHr} />;
        }
      })}
    </div>
  );
}
