import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/manrope';
import './styles.css';

registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(<App />);
