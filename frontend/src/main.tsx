import ReactDOM from 'react-dom/client';
import App from './App';
import { AppearanceProvider } from './features/settings/AppearanceProvider';
import './style.css';
import appIcon from '../../build/appicon.svg';
import { System } from '@wailsio/runtime';
import './i18n';

const favicon = document.createElement('link');
favicon.rel = 'icon';
favicon.type = 'image/svg+xml';
favicon.href = appIcon;
document.head.appendChild(favicon);
document.documentElement.dataset.platform = System.IsMac() ? 'mac' : 'other';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <AppearanceProvider>
    <App />
  </AppearanceProvider>,
);
