import { Fragment, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  GRAPH_ENTITIES,
  SKILL_FILTERS,
  TOOLBOX_GROUPS,
  countCategoryRecords,
  type CategoryLens,
  type Locale,
  type WorkbenchCopy,
  type WorkspaceView,
} from '../data/graphModel';
import { CopyButton } from './CopyButton';
import {
  ArrowUpRightIcon,
  ChevronDownIcon,
  DownloadIcon,
  GitHubIcon,
  GridIcon,
  ScatterIcon,
} from './Icons';

type SortKey = 'code' | 'name' | 'period';
type SortDir = 'ascending' | 'descending';

interface DossierTableViewProps {
  locale: Locale;
  copy: WorkbenchCopy;
  category: CategoryLens;
  onChangeCategory: (cat: CategoryLens) => void;
  selectedSkill: string | null;
  onToggleSkill: (skill: string) => void;
  visibleIds: Set<string>;
  selectedId: string;
  onSelectEntity: (id: string) => void;
  onResetFilters: () => void;
  onSelectView: (view: WorkspaceView) => void;
}

export function DossierTableView({
  locale,
  copy,
  category,
  onChangeCategory,
  selectedSkill,
  onToggleSkill,
  visibleIds,
  selectedId,
  onSelectEntity,
  onResetFilters,
  onSelectView,
}: DossierTableViewProps) {
  const captionId = useId();
  const tableRegionRef = useRef<HTMLDivElement | null>(null);
  const lensBtnRefs = useRef<Partial<Record<CategoryLens, HTMLButtonElement | null>>>({});
  const rowTriggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [canScrollX, setCanScrollX] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('period');
  const [sortDir, setSortDir] = useState<SortDir>('descending');
  const [sortAnnouncement, setSortAnnouncement] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const prevSelectedRef = useRef(selectedId);

  useEffect(() => {
    if (selectedId === prevSelectedRef.current) return;
    prevSelectedRef.current = selectedId;
    if (selectedId === 'subject' || selectedId === 'contact-node') {
      setExpandedId(null);
      return;
    }
    setExpandedId(selectedId);
  }, [selectedId]);

  const handleRowClick = (id: string) => {
    if (expandedId === id) {
      setExpandedId(null);
      return;
    }
    prevSelectedRef.current = id;
    setExpandedId(id);
    onSelectEntity(id);
  };

  const rows = useMemo(() => {
    const collator = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' });
    const filtered = GRAPH_ENTITIES.filter(
      (e) => e.id !== 'subject' && e.id !== 'contact-node' && visibleIds.has(e.id)
    );
    const factor = sortDir === 'ascending' ? 1 : -1;

    return [...filtered].sort((a, b) => {
      if (sortKey === 'period') {
        const diff = a.yearStart - b.yearStart || a.yearEnd - b.yearEnd;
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

  useEffect(() => {
    const el = tableRegionRef.current;
    if (!el) return;
    const syncScrollable = () => {
      setCanScrollX(el.scrollWidth > el.clientWidth + 1);
    };
    syncScrollable();
    const ro = new ResizeObserver(syncScrollable);
    ro.observe(el);
    return () => ro.disconnect();
  }, [rows, locale]);

  const lensOrder: CategoryLens[] = ['all', 'commercial', 'project', 'education'];
  const isFiltered = category !== 'all' || selectedSkill !== null;

  const handleLensGroupKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const activeEl = document.activeElement;
    const curIdx = lensOrder.findIndex((k) => lensBtnRefs.current[k] === activeEl);
    if (curIdx < 0) return;
    let nextIdx = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      nextIdx = (curIdx + 1) % lensOrder.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      nextIdx = (curIdx - 1 + lensOrder.length) % lensOrder.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = lensOrder.length - 1;
    }
    if (nextIdx >= 0) {
      e.preventDefault();
      lensBtnRefs.current[lensOrder[nextIdx]]?.focus();
    }
  };

  const handleRowKeyDown = (e: KeyboardEvent<HTMLButtonElement>, rowIdx: number) => {
    if (e.altKey || e.ctrlKey || e.metaKey || rows.length === 0) return;
    let targetIdx = -1;
    if (e.key === 'ArrowDown') {
      targetIdx = (rowIdx + 1) % rows.length;
    } else if (e.key === 'ArrowUp') {
      targetIdx = (rowIdx - 1 + rows.length) % rows.length;
    } else if (e.key === 'Home') {
      targetIdx = 0;
    } else if (e.key === 'End') {
      targetIdx = rows.length - 1;
    } else if (e.key === 'Escape' && expandedId !== null) {
      e.preventDefault();
      setExpandedId(null);
      return;
    }
    if (targetIdx >= 0) {
      e.preventDefault();
      rowTriggerRefs.current[rows[targetIdx].id]?.focus();
    }
  };

  return (
    <div className="dossier-table-stage">
      <header className="dossier-editorial-head">
        <div className="dossier-editorial-title-row">
          <h1 className="dossier-editorial-h1">{copy.table.title}</h1>
          {isFiltered && (
            <button type="button" className="dossier-clear-btn" onClick={onResetFilters}>
              {copy.lenses.resetLabel}
            </button>
          )}
        </div>
        <p className="dossier-stage-lead">{copy.table.summaryLead}</p>

        <div className="dossier-inline-filters">
          <div
            className="lens-pills"
            role="group"
            aria-label={copy.lenses.ariaLabel}
            onKeyDown={handleLensGroupKeyDown}
          >
            {lensOrder.map((lensKey) => {
              const active = category === lensKey;
              return (
                <button
                  key={lensKey}
                  ref={(el) => {
                    lensBtnRefs.current[lensKey] = el;
                  }}
                  type="button"
                  className="lens-pill"
                  aria-pressed={active}
                  onClick={() => onChangeCategory(lensKey)}
                >
                  <span className={`lens-shape lens-shape-${lensKey}`} aria-hidden="true" />
                  <span>{copy.lenses.categories[lensKey]}</span>
                  <span className="lens-count mono tabular">{countCategoryRecords(lensKey)}</span>
                </button>
              );
            })}
          </div>

          <div className="dossier-skill-row" role="group" aria-label={copy.table.skillsLabel}>
            {SKILL_FILTERS.map((skill) => (
              <button
                key={skill}
                type="button"
                className="skill-filter-chip"
                aria-pressed={selectedSkill === skill}
                onClick={() => onToggleSkill(skill)}
              >
                {skill}
              </button>
            ))}
          </div>
        </div>

        <div className="sr-only" role="status" aria-live="polite">
          {sortAnnouncement || `${copy.lenses.announcedPrefix} ${rows.length}`}
        </div>
      </header>

      <div
        ref={tableRegionRef}
        className="table-scroll-region"
        role="region"
        aria-labelledby={captionId}
        tabIndex={canScrollX ? 0 : undefined}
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
                      {copy.lenses.resetLabel}
                    </button>
                  </div>
                </td>
              </tr>
            ) : (
              rows.map((ent, rowIdx) => {
                const isExpanded = expandedId === ent.id;
                const hasRowActions = Boolean(
                  ent.launchView === 'vat' ||
                    ent.launchView === 'life' ||
                    ent.repoUrl ||
                    (ent.externalUrl && ent.externalLabel)
                );
                const rowClass = isExpanded ? 'is-expanded is-selected' : undefined;

                return (
                  <Fragment key={ent.id}>
                    <tr
                      id={`dossier-row-${ent.id}`}
                      className={rowClass}
                      onClick={() => handleRowClick(ent.id)}
                    >
                      <th scope="row" className="mono tabular">
                        <span className={`table-code cat-${ent.category}`}>{ent.code[locale]}</span>
                      </th>
                      <td data-label={copy.table.cols.name}>
                        <button
                          ref={(el) => {
                            rowTriggerRefs.current[ent.id] = el;
                          }}
                          type="button"
                          className="table-entity-trigger"
                          aria-expanded={isExpanded}
                          aria-controls={isExpanded ? `table-detail-${ent.id}` : undefined}
                          onKeyDown={(e) => handleRowKeyDown(e, rowIdx)}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRowClick(ent.id);
                          }}
                        >
                          <span className="table-entity-title">{ent.title[locale]}</span>
                          <span
                            className={isExpanded ? 'table-row-chevron is-open' : 'table-row-chevron'}
                            aria-hidden="true"
                          >
                            <ChevronDownIcon size={15} />
                          </span>
                        </button>
                        <div className="table-entity-sub">{ent.subtitle[locale]}</div>
                      </td>
                      <td
                        data-label={copy.table.cols.period}
                        className="mono tabular col-nowrap"
                        data-value={ent.yearStart}
                      >
                        {ent.period[locale]}
                      </td>
                      <td data-label={copy.table.cols.stack} className="table-stack-cell mono">
                        {ent.stack.slice(0, 5).join(' · ')}
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr
                        id={`table-detail-${ent.id}`}
                        className="table-detail-row"
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.preventDefault();
                            e.stopPropagation();
                            setExpandedId(null);
                            rowTriggerRefs.current[ent.id]?.focus({ preventScroll: true });
                          }
                        }}
                      >
                        <td colSpan={4} className="table-detail-cell">
                          <div className="table-detail-body" onClick={(e) => e.stopPropagation()}>
                            <div className="table-detail-story">
                              {ent.story[locale].map((paragraph) => (
                                <p key={paragraph}>{paragraph}</p>
                              ))}
                            </div>
                            <div className="table-detail-highlights">
                              <h2 className="dossier-section-title">
                                {copy.inspector.highlightsHeading}
                              </h2>
                              <ul className="dossier-bullets">
                                {ent.highlights[locale].map((point) => (
                                  <li key={point}>{point}</li>
                                ))}
                              </ul>
                            </div>
                            <div className="table-detail-stack mono">{ent.stack.join(' · ')}</div>
                            {hasRowActions && (
                              <div className="dossier-actions-row">
                                {ent.launchView === 'vat' && (
                                  <button
                                    type="button"
                                    className="btn btn-compact btn-primary"
                                    onClick={() => onSelectView('vat')}
                                  >
                                    <ScatterIcon size={14} />
                                    <span>{copy.inspector.openVatLab}</span>
                                  </button>
                                )}
                                {ent.launchView === 'life' && (
                                  <button
                                    type="button"
                                    className="btn btn-compact btn-primary"
                                    onClick={() => onSelectView('life')}
                                  >
                                    <GridIcon size={14} />
                                    <span>{copy.inspector.openLifeLab}</span>
                                  </button>
                                )}
                                {ent.repoUrl && (
                                  <a
                                    className="btn btn-compact"
                                    href={ent.repoUrl}
                                    target="_blank"
                                    rel="noreferrer noopener"
                                  >
                                    <GitHubIcon size={14} />
                                    <span>{copy.inspector.openRepo}</span>
                                    <ArrowUpRightIcon size={13} />
                                  </a>
                                )}
                                {ent.externalUrl && ent.externalLabel && (
                                  <a
                                    className="btn btn-compact"
                                    href={ent.externalUrl}
                                    target="_blank"
                                    rel="noreferrer noopener"
                                  >
                                    <span>{ent.externalLabel[locale]}</span>
                                    <ArrowUpRightIcon size={13} />
                                  </a>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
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

      <footer className="dossier-editorial-footer mono">
        <span>{copy.table.footerSignature}</span>
      </footer>
    </div>
  );
}
