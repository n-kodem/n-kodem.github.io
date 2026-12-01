import { useId, useMemo, useState } from 'react';
import {
  GRAPH_ENTITIES,
  TOOLBOX_GROUPS,
  type Locale,
  type WorkbenchCopy,
} from '../data/graphModel';
import { CopyButton } from './CopyButton';
import { ArrowUpRightIcon, DownloadIcon } from './Icons';

type SortKey = 'code' | 'name' | 'period';
type SortDir = 'ascending' | 'descending';

interface DossierTableViewProps {
  locale: Locale;
  copy: WorkbenchCopy;
  visibleIds: Set<string>;
  selectedId: string;
  onSelectEntity: (id: string) => void;
  onResetFilters: () => void;
}

export function DossierTableView({
  locale,
  copy,
  visibleIds,
  selectedId,
  onSelectEntity,
  onResetFilters,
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
                <td colSpan={4} className="table-empty-cell">
                  <div className="table-empty-wrap">
                    <span>{copy.table.emptyNotice}</span>
                    <button
                      type="button"
                      className="btn btn-compact table-empty-reset"
                      onClick={onResetFilters}
                    >
                      {copy.rail.resetLabel}
                    </button>
                  </div>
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
                    <td data-label={copy.table.cols.period} className="mono tabular col-nowrap" data-value={ent.yearStart}>
                      {ent.period[locale]}
                    </td>
                    <td data-label={copy.table.cols.stack} className="table-stack-cell mono">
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
          <div className="toolbox-rows">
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
                  className="contact-v contact-v-inline"
                  href={copy.contact.githubUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  <span>{copy.contact.githubHandle}</span>
                  <ArrowUpRightIcon size={13} />
                </a>
              </div>
            </div>
          </div>

          <div className="contact-cv-actions">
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
