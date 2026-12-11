import './style.css';
import { Game } from './game/Game.js';

const game = new Game(document.querySelector('#game'));

document.querySelector('#camera-toggle').addEventListener('click', () => game.toggleCamera());
document.querySelector('#audio-toggle').addEventListener('click', () => game.toggleAudio());
