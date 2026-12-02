import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/shell.css';
import './styles/pages/collection.css';
import './styles/pages/detail.css';
import './styles/pages/editor.css';
import './styles/pages/overview.css';
import './styles/pages/calculator.css';
import './styles/pages/settings.css';
import './styles/pages/auth.css';
const root = createRoot(document.getElementById('root')!);
// The component gallery exists only in the development server: in a production build
// import.meta.env.DEV is false, the branch is removed and the gallery chunk is never emitted.
if (import.meta.env.DEV && location.pathname === '/dev/galerie')
  void import('./dev/Gallery').then(({ GalleryPage }) => root.render(<GalleryPage />));
else root.render(<App />);
