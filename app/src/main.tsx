import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import './index.css'

// Removido <React.StrictMode> para evitar renderização dupla e conflito com DnD
ReactDOM.createRoot(document.getElementById('root')!).render(
  <App />
)