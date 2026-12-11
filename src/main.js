import './style.css';
import { Game } from './game/Game.js';

const app = document.querySelector('#app');

if (!(app instanceof HTMLElement)) {
  throw new Error('Elemento principal #app não encontrado.');
}

new Game(app);
