import { useId, useMemo, useState } from 'react';
import {
  GRAPH_ENTITIES,
  TOOLBOX_GROUPS,
  type EntityCategory,
  type Locale,
  type WorkbenchCopy,
} from '../data/graphModel';
import { CopyButton } from './CopyButton';
import { ArrowUpRightIcon, DownloadIcon, GitHubIcon } from './Icons';

type SortKey = 'code' | 'name' | 'category' | 'period';
type SortDir = 'ascending' | 'descending';

interface DossierTableViewProps {
  locale: Locale;
  copy: WorkbenchCopy;
  visibleIds: Set<string>;
  selectedId: string;
  onSelectEntity: (id: string) => void;
}

const CATEGORY_LABELS: Record<Locale, Record<EntityCategory, string>> = {
  en: {
    subject: 'Profile',
    commercial: 'Experience',
    project: 'Projects',
    education: 'Education',
    dispatch: 'Contact',
  },
  pl: {
    subject: 'Profil',
    commercial: 'Doświadczenie',
    project: 'Projekty',
    education: 'Edukacja',
    dispatch: 'Kontakt',
  },
};

export function DossierTableView({
  locale,
  copy,
  visibleIds,
  selectedId,
  onSelectEntity,
}: DossierTableViewProps) {
  const captionId = useId();
  const [sortKey, setSortKey] = useState<SortKey>('period');
  const [sortDir, setSortDir] = useState<SortDir>('descending');
  const [sortAnnouncement, setSortAnnouncement] = useState('');

  const rows = useMemo(() => {
    const collator = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' });
    const filtered = GRAPH_ENTITIES.filter(
      (e) => e.id !== 'subject' && e.id !== 'contact-node' && visibleIds.has(e.id)
    );
    const factor = sortDir === 'ascending' ? 1 : -1;

    return [...filtered].sort((a, b) => {
      if (sortKey === 'period') {
        const diff = (a.yearStart - b.yearStart) || (a.yearEnd - b.yearEnd);
        if (diff !== 0) return factor * diff;
        return collator.compare(a.code[locale], b.code[locale]);
      }
      if (sortKey === 'code') {
        return factor * collator.compare(a.code[locale], b.code[locale]);
      }
      if (sortKey === 'category') {
        return factor * collator.compare(CATEGORY_LABELS[locale][a.category], CATEGORY_LABELS[locale][b.category]);
      }
      return factor * collator.compare(a.title[locale], b.title[locale]);
    });
  }, [locale, sortDir, sortKey, visibleIds]);

  const handleSort = (key: SortKey, label: string) => {
    const nextDir: SortDir =
      sortKey === key && sortDir === 'ascending' ? 'descending' : 'ascending';
    setSortKey(key);
    setSortDir(nextDir);
    setSortAnnouncement(
      locale === 'en'
        ? `Sorted by ${label}, ${nextDir}, ${rows.length} rows`
        : `Posortowano po: ${label}, ${nextDir === 'ascending' ? 'rosnąco' : 'malejąco'}, ${rows.length} pozycji`
    );
  };

  return (
    <div className="dossier-table-stage">
      <div className="dossier-stage-header">
        <p className="dossier-stage-lead">{copy.table.summaryLead}</p>
        <div className="sr-only" role="status" aria-live="polite">
          {sortAnnouncement}
        </div>
      </div>

      <div
        className="table-scroll-region"
        role="region"
        aria-labelledby={captionId}
        tabIndex={0}
      >
        <table className="analytical-table">
          <caption id={captionId} className="sr-only">
            {copy.table.caption}
          </caption>
          <thead>
            <tr>
              <th scope="col" aria-sort={sortKey === 'code' ? sortDir : undefined}>
                <button
                  type="button"
                  aria-description="Sortable"
                  onClick={() => handleSort('code', copy.table.cols.code)}
                >
                  <span>{copy.table.cols.code}</span>
                  <span className="sort-arrow" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={sortKey === 'name' ? sortDir : undefined}>
                <button
                  type="button"
                  aria-description="Sortable"
                  onClick={() => handleSort('name', copy.table.cols.name)}
                >
                  <span>{copy.table.cols.name}</span>
                  <span className="sort-arrow" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={sortKey === 'category' ? sortDir : undefined}>
                <button
                  type="button"
                  aria-description="Sortable"
                  onClick={() => handleSort('category', copy.table.cols.category)}
                >
                  <span>{copy.table.cols.category}</span>
                  <span className="sort-arrow" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={sortKey === 'period' ? sortDir : undefined}>
                <button
                  type="button"
                  aria-description="Sortable"
                  onClick={() => handleSort('period', copy.table.cols.period)}
                >
                  <span>{copy.table.cols.period}</span>
                  <span className="sort-arrow" aria-hidden="true" />
                </button>
              </th>
              <th scope="col">{copy.table.cols.stack}</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--ink-muted)' }}>
                  {copy.table.emptyNotice}
                </td>
              </tr>
            ) : (
              rows.map((ent) => {
                const isSelected = selectedId === ent.id;
                return (
                  <tr
                    key={ent.id}
                    className={isSelected ? 'is-selected' : undefined}
                    onClick={() => onSelectEntity(ent.id)}
                  >
                    <th scope="row" className="mono tabular">
                      <span className={`table-code cat-${ent.category}`}>{ent.code[locale]}</span>
                    </th>
                    <td data-label={copy.table.cols.name}>
                      <button
                        type="button"
                        className="table-entity-trigger"
                        aria-pressed={isSelected}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectEntity(ent.id);
                        }}
                      >
                        <span className="table-entity-title">{ent.title[locale]}</span>
                      </button>
                      <div className="table-entity-sub">{ent.subtitle[locale]}</div>
                    </td>
                    <td data-label={copy.table.cols.category} className="col-nowrap">
                      <span className="mono" style={{ fontSize: '0.75rem' }}>
                        {CATEGORY_LABELS[locale][ent.category]}
                      </span>
                    </td>
                    <td data-label={copy.table.cols.period} className="mono tabular col-nowrap" data-value={ent.yearStart}>
                      {ent.period[locale]}
                    </td>
                    <td data-label={copy.table.cols.stack} className="mono" style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
                      {ent.stack.slice(0, 5).join(' · ')}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="dossier-subgrid">
        <div>
          <h2 className="sub-ledger-title">{copy.table.toolboxHeading}</h2>
          <div className="toolbox-rows" style={{ marginTop: 0, borderTop: 0 }}>
            {TOOLBOX_GROUPS.map((grp) => (
              <div key={grp.id} className="toolbox-row">
                <div className="toolbox-area">{grp.area[locale]}</div>
                <div className="toolbox-entries">{grp.entries[locale]}</div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <h2 className="sub-ledger-title">{copy.table.contactHeading}</h2>


          <div className="contact-rows">
            <div className="contact-line">
              <div>
                <div className="contact-k">{copy.contact.emailLabel}</div>
                <a className="contact-v" href={`mailto:${copy.contact.emailValue}`}>
                  {copy.contact.emailValue}
                </a>
              </div>
              <CopyButton
                value={copy.contact.emailValue}
                label={locale === 'en' ? 'Copy' : 'Kopiuj'}
                ariaLabel={copy.contact.copyEmailAria}
                successText={copy.contact.copySuccess}
                failureText={copy.contact.copyFailure}
                compact
              />
            </div>

            <div className="contact-line">
              <div>
                <div className="contact-k">{copy.contact.githubLabel}</div>
                <a
                  className="contact-v"
                  href={copy.contact.githubUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  {copy.contact.githubHandle}
                </a>
              </div>

              <a
                className="btn btn-compact"
                href={copy.contact.githubUrl}
                target="_blank"
                rel="noreferrer noopener"
              >
                <GitHubIcon size={14} />
                <span>GitHub</span>
                <ArrowUpRightIcon size={13} />
              </a>
            </div>
            <p className="dossier-stage-lead" style={{ marginTop: '0.75rem', marginBottom: '0.75rem' }}>
              {copy.table.contactLead}
            </p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', marginTop: '1rem' }}>
            <a
              className="btn btn-primary btn-compact"
              href="./cv/Nikodem_Reszka_CV_EN.pdf"
              download="Nikodem_Reszka_CV_EN.pdf"
            >
              <DownloadIcon size={14} />
              <span>{copy.table.cvEnLabel}</span>
            </a>
            <a
              className="btn btn-compact"
              href="./cv/Nikodem_Reszka_CV_PL.pdf"
              download="Nikodem_Reszka_CV_PL.pdf"
            >
              <DownloadIcon size={14} />
              <span>{copy.table.cvPlLabel}</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
