import { useId } from 'react';
import { useApp } from '../../app/state';
import { Icon } from '../../ui/icons';
import { PageHeader } from '../../ui/display';

/** /tools stays reachable for old bookmarks; the navigation links straight to the calculator. */
export function ToolsPage() {
  const { navigate } = useApp();
  const name = useId();
  const text = useId();
  return (
    <>
      <PageHeader title="Werkzeuge" />
      <ul className="tool-list">
        <li>
          <a
            className="tool-list__link"
            href="/tools/nicotine"
            aria-labelledby={name}
            aria-describedby={text}
            onClick={(e) => {
              e.preventDefault();
              navigate('/tools/nicotine');
            }}
          >
            <Icon name="calculator" />
            <span>
              <strong id={name}>Nikotinrechner</strong>
              <span className="muted" id={text}>
                Mischung aus Base, Shot und Aroma berechnen
              </span>
            </span>
          </a>
        </li>
      </ul>
    </>
  );
}
