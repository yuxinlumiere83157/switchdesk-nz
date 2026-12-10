import React from 'react';
import { BookOpen, X } from 'lucide-react';
import type { KbArticle } from '../data/kbCatalog';

interface KbModalProps {
  article: KbArticle | null;
  onClose: () => void;
}

function renderInline(text: string): React.ReactNode {
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`')) {
      return <code key={idx}>{part.slice(1, -1)}</code>;
    }
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderSimpleMarkdown(md: string): React.ReactNode {
  const lines = md.split('\n');
  const elements: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trimEnd();

    if (!line.trim() || line.trim() === '---') {
      i += 1;
      continue;
    }

    if (line.startsWith('# ')) {
      elements.push(<h1 key={i}>{renderInline(line.slice(2))}</h1>);
      i += 1;
      continue;
    }
    if (line.startsWith('## ')) {
      elements.push(<h2 key={i}>{renderInline(line.slice(3))}</h2>);
      i += 1;
      continue;
    }
    if (line.startsWith('### ')) {
      elements.push(<h3 key={i}>{renderInline(line.slice(4))}</h3>);
      i += 1;
      continue;
    }

    // Markdown table
    if (line.startsWith('|') && i + 1 < lines.length && lines[i + 1].includes('---')) {
      const headers = line
        .split('|')
        .map((c) => c.trim())
        .filter(Boolean);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(
          lines[i]
            .split('|')
            .map((c) => c.trim())
            .filter(Boolean)
        );
        i += 1;
      }
      elements.push(
        <table key={`tbl-${i}`}>
          <thead>
            <tr>
              {headers.map((h, idx) => (
                <th key={idx}>{renderInline(h)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rIdx) => (
              <tr key={rIdx}>
                {row.map((cell, cIdx) => (
                  <td key={cIdx}>{renderInline(cell)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
      continue;
    }

    // Unordered list
    if (line.startsWith('- ')) {
      const items: string[] = [];
      const start = i;
      while (i < lines.length && (lines[i].trimStart().startsWith('- ') || lines[i].startsWith('  '))) {
        items.push(lines[i].trim().replace(/^- /, ''));
        i += 1;
      }
      elements.push(
        <ul key={`ul-${start}`}>
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s/.test(line)) {
      const items: string[] = [];
      const start = i;
      while (i < lines.length && /^\d+\.\s/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s/, ''));
        i += 1;
      }
      elements.push(
        <ol key={`ol-${start}`}>
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ol>
      );
      continue;
    }

    elements.push(<p key={i}>{renderInline(line)}</p>);
    i += 1;
  }

  return elements;
}

export const KbModal: React.FC<KbModalProps> = ({ article, onClose }) => {
  if (!article) return null;

  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="kb-modal-title"
    >
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <BookOpen size={18} />
            <div>
              <div id="kb-modal-title" style={{ fontWeight: 700, fontSize: 14 }}>
                {article.id} — {article.category}
              </div>
              <div className="mono" style={{ fontSize: 11, color: '#94a3b8' }}>
                Source: {article.repoPath}
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-ghost-dark" onClick={onClose}>
            <X size={15} /> Close
          </button>
        </div>
        <div className="modal-body kb-markdown">{renderSimpleMarkdown(article.content)}</div>
      </div>
    </div>
  );
};
