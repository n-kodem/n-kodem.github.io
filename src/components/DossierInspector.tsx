import {
  GRAPH_EDGES,
  GRAPH_ENTITIES,
  type Locale,
  type WorkbenchCopy,
  type WorkspaceView,
} from '../data/graphModel';
import { CopyButton } from './CopyButton';
import {
  ArrowUpRightIcon,
  DownloadIcon,
  GitHubIcon,
  GridIcon,
  ScatterIcon,
  TableIcon,
} from './Icons';

interface DossierInspectorProps {
  locale: Locale;
  copy: WorkbenchCopy;
  selectedId: string;
  onSelectEntity: (id: string) => void;
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
}

export function DossierInspector({
  locale,
  copy,
  selectedId,
  onSelectEntity,
  activeView,
  onSelectView,
}: DossierInspectorProps) {
  const entity = GRAPH_ENTITIES.find((e) => e.id === selectedId) ?? GRAPH_ENTITIES[0];
  const isSubject = entity.id === 'subject';
  const isContact = entity.id === 'contact-node';

  const connections = GRAPH_EDGES.filter(
    (edge) => edge.from === entity.id || edge.to === entity.id
  ).map((edge) => {
    const otherId = edge.from === entity.id ? edge.to : edge.from;
    const other = GRAPH_ENTITIES.find((item) => item.id === otherId)!;
    const dir = edge.from === entity.id ? '→' : '←';
    return { edge, other, dir };
  });

  const headlineText = isSubject
    ? locale === 'en'
      ? 'Hi, I’m Nikodem. I’m a Fullstack Developer.'
      : 'Cześć, jestem Nikodem. Jestem Fullstack Developerem.'
    : entity.title[locale];

  return (
    <aside className="dossier-inspector" aria-label={entity.title[locale]}>
      <div className="dossier-top-row">
        <span className={`dossier-code-badge cat-${entity.category}`}>
          {entity.code[locale]} · {entity.period[locale]}
        </span>
        {!isSubject && (
          <button
            type="button"
            className="dossier-back-btn"
            onClick={() => onSelectEntity('subject')}
          >
            {copy.inspector.backToSubject}
          </button>
        )}
      </div>

      {activeView === 'vat' && (
        <div className="dossier-mode-note">{copy.inspector.vatModeHint}</div>
      )}
      {activeView === 'life' && (
        <div className="dossier-mode-note">{copy.inspector.lifeModeHint}</div>
      )}

      <div className="dossier-scroll">
        <h1 className={isSubject ? 'dossier-h1 is-subject' : 'dossier-h1'}>
          {headlineText}
        </h1>
        <p className="dossier-subtitle">{entity.subtitle[locale]}</p>

        <p className="dossier-summary">{entity.summary[locale]}</p>

        {isSubject && (
          <>
            <div className="dossier-cta-row">
              <a
                className="btn btn-primary hero-primary-cta"
                href={copy.bar.cvHref}
                download={copy.bar.cvFilename}
              >
                <DownloadIcon size={15} />
                <span>{copy.inspector.heroCtaPrimary}</span>
              </a>

              <a
                className="btn"
                href={copy.bar.altCvHref}
                download={copy.bar.altCvFilename}
              >
                <DownloadIcon size={14} />
                <span>{copy.inspector.heroCtaSecondary}</span>
              </a>

              <CopyButton
                value={copy.contact.emailValue}
                label={copy.inspector.heroCopyEmail}
                ariaLabel={copy.contact.copyEmailAria}
                successText={copy.contact.copySuccess}
                failureText={copy.contact.copyFailure}
              />
            </div>

            <dl className="dossier-facts">
              {copy.inspector.facts.map((fact) => (
                <div key={fact.label} className="dossier-fact-row">
                  <dt>{fact.label}</dt>
                  <dd className="tabular">{fact.value}</dd>
                </div>
              ))}
            </dl>
          </>
        )}

        <div className="dossier-narrative">
          {entity.story[locale].map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>

        <div className="dossier-section">
          <h2 className="dossier-section-title">{copy.inspector.highlightsHeading}</h2>
          <ul className="dossier-bullets">
            {entity.highlights[locale].map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </div>

        <div className="dossier-stack-line mono">{entity.stack.join(' · ')}</div>

        {isContact && (
          <div className="dossier-contact-box">
            <div className="dossier-contact-item">
              <a className="dossier-contact-link" href={`mailto:${copy.contact.emailValue}`}>
                {copy.contact.emailValue}
              </a>
              <CopyButton
                value={copy.contact.emailValue}
                label={locale === 'en' ? 'Copy' : 'Kopiuj'}
                ariaLabel={copy.contact.copyEmailAria}
                successText={copy.contact.copySuccess}
                failureText={copy.contact.copyFailure}
                compact
              />
            </div>
          </div>
        )}

        <div className="dossier-actions-row">
          {entity.launchView === 'vat' && activeView !== 'vat' && (
            <button
              type="button"
              className="btn btn-compact btn-primary"
              onClick={() => onSelectView('vat')}
            >
              <ScatterIcon size={14} />
              <span>{copy.inspector.openVatLab}</span>
            </button>
          )}
          {entity.launchView === 'life' && activeView !== 'life' && (
            <button
              type="button"
              className="btn btn-compact btn-primary"
              onClick={() => onSelectView('life')}
            >
              <GridIcon size={14} />
              <span>{copy.inspector.openLifeLab}</span>
            </button>
          )}
          {isSubject && activeView === 'graph' && (
            <button
              type="button"
              className="btn btn-compact"
              onClick={() => onSelectView('life')}
            >
              <GridIcon size={14} />
              <span>{copy.inspector.openLifeLab}</span>
            </button>
          )}
          {isSubject && activeView !== 'dossier' && (
            <button
              type="button"
              className="btn btn-compact"
              onClick={() => onSelectView('dossier')}
            >
              <TableIcon size={14} />
              <span>{copy.inspector.openDossier}</span>
            </button>
          )}
          {entity.repoUrl && (
            <a
              className="btn btn-compact"
              href={entity.repoUrl}
              target="_blank"
              rel="noreferrer noopener"
            >
              <GitHubIcon size={14} />
              <span>{copy.inspector.openRepo}</span>
              <ArrowUpRightIcon size={13} />
            </a>
          )}
          {entity.externalUrl && entity.externalLabel && (
            <a
              className="btn btn-compact"
              href={entity.externalUrl}
              target="_blank"
              rel="noreferrer noopener"
            >
              <span>{entity.externalLabel[locale]}</span>
              <ArrowUpRightIcon size={13} />
            </a>
          )}
        </div>

        {connections.length > 0 && (
          <div className="dossier-section">
            <h2 className="dossier-section-title">{copy.inspector.connectedHeading}</h2>
            <div className="connected-chips">
              {connections.map(({ edge, other, dir }) => (
                <button
                  key={edge.id}
                  type="button"
                  className={`connected-chip cat-${other.category}`}
                  onClick={() => onSelectEntity(other.id)}
                >
                  <span className="mono">
                    {dir} {other.code[locale]}
                  </span>
                  <span>{other.shortLabel[locale]}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
