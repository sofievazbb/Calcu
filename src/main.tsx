import { createRoot } from 'react-dom/client';
import './ui/styles.css';
import { App } from './App';
import { init } from './store/store';
import { initPwa } from './ui/pwa';

void init();
initPwa();
createRoot(document.getElementById('root')!).render(<App />);
