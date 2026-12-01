import { useState } from 'react';
import {
  GRAPH_ENTITIES,
  SKILL_FILTERS,
  type Locale,
  type WorkbenchCopy,
} from '../data/graphModel';
import { ResetIcon, SlidersIcon } from './Icons';

export type CategoryFilter = 'all' | 'commercial' | 'project' | 'education';

interface FilterRailProps {
  locale: Locale;
  copy: WorkbenchCopy;
  category: CategoryFilter;
  onChangeCategory: (next: CategoryFilter) => void;
  maxYear: number;
  onChangeMaxYear: (year: number) => void;
  selectedSkill: string | null;
  onToggleSkill: (skill: string) => void;
  visibleIds: Set<string>;
  selectedId: string;
  onSelectEntity: (id: string) => void;
  onResetAll: () => void;
}

export function FilterRail({
  locale,
  copy,
  category,
  onChangeCategory,
  maxYear,
  onChangeMaxYear,
  selectedSkill,
  onToggleSkill,
  visibleIds,
  selectedId,
  onSelectEntity,
  onResetAll,
}: FilterRailProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const hasActiveFilter = category !== 'all' || maxYear < 2026 || selectedSkill !== null;

  const counts = {
    all: GRAPH_ENTITIES.length,
    commercial: GRAPH_ENTITIES.filter((e) => e.category === 'commercial').length,
    project: GRAPH_ENTITIES.filter((e) => e.category === 'project').length,
    education: GRAPH_ENTITIES.filter((e) => e.category === 'education').length,
  };

  return (
    <aside className={mobileOpen ? 'filter-rail is-open' : 'filter-rail'} aria-label={copy.rail.heading}>
      <div className="rail-mobile-bar">
        <button
          type="button"
          className="btn btn-compact rail-drawer-toggle"
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((v) => !v)}
        >
          <SlidersIcon size={14} />
          <span>{copy.rail.toggleLabel}</span>
          <span className="mono tabular" style={{ fontSize: '0.72rem' }}>
            ({visibleIds.size}/{GRAPH_ENTITIES.length})
          </span>
        </button>

        {hasActiveFilter && (
          <button type="button" className="btn btn-compact" onClick={onResetAll}>
            <ResetIcon size={13} />
            <span>{copy.rail.resetLabel}</span>
          </button>
        )}
      </div>

      <div className="rail-body">
        <div className="rail-head">
          <span className="rail-title">{copy.rail.heading}</span>
          {hasActiveFilter && (
            <button type="button" className="rail-reset-btn" onClick={onResetAll}>
              {copy.rail.resetLabel}
            </button>
          )}
        </div>

        <div className="rail-section">
          <div className="rail-cat-grid" role="group" aria-label={copy.rail.heading}>
            {(['all', 'commercial', 'project', 'education'] as CategoryFilter[]).map((cat) => (
              <button
                key={cat}
                type="button"
                className="rail-cat-btn"
                aria-pressed={category === cat}
                onClick={() => onChangeCategory(cat)}
              >
                <span>{copy.rail.categories[cat]}</span>
                <span className="mono tabular">{counts[cat]}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="rail-section">
          <div className="rail-label-row">
            <label htmlFor="timeline-cutoff" className="rail-sublabel">
              {copy.rail.timelineLabel}
            </label>
            <span className="mono tabular rail-year-readout">2021 – {maxYear}</span>
          </div>
          <input
            id="timeline-cutoff"
            type="range"
            min={2021}
            max={2026}
            step={1}
            value={maxYear}
            onChange={(e) => onChangeMaxYear(Number(e.target.value))}
            className="rail-slider"
          />
          <div className="rail-slider-ticks mono tabular" aria-hidden="true">
            <span>2021</span>
            <span>2023</span>
            <span>2026</span>
          </div>
        </div>

        <div className="rail-section">
          <div className="rail-sublabel">{copy.rail.skillsLabel}</div>
          <div className="rail-skill-grid">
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

        <div className="rail-section rail-index-section">
          <div className="rail-sublabel">
            {copy.rail.entitiesLabel} ·{' '}
            <span className="tabular">
              {visibleIds.size}/{GRAPH_ENTITIES.length}
            </span>
          </div>
          <div className="rail-entity-list">
            {GRAPH_ENTITIES.map((ent) => {
              const active = visibleIds.has(ent.id);
              const selected = selectedId === ent.id;
              return (
                <button
                  key={ent.id}
                  type="button"
                  className={`rail-entity-item cat-${ent.category}${active ? '' : ' is-muted'}`}
                  aria-current={selected ? 'true' : undefined}
                  onClick={() => {
                    onSelectEntity(ent.id);
                    setMobileOpen(false);
                  }}
                >
                  <span className="rail-entity-dot" aria-hidden="true" />
                  <span className="rail-entity-code mono">{ent.code[locale]}</span>
                  <span className="rail-entity-name">{ent.shortLabel[locale]}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
}
