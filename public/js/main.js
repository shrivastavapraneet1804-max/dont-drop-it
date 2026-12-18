import { GameState } from './GameState.js';
import { UIManager } from './UIManager.js';
import { Game } from './Game.js';

function bootGame() {
  const canvasContainer = document.getElementById('game-canvas-container');
  const gameState = new GameState();
  const uiManager = new UIManager(gameState);
  const game = new Game(canvasContainer, gameState, uiManager);
  uiManager.attachGame(game);

  // Expose debug handle for automated verification & developer inspection
  window.__DONT_DROP_IT__ = { game, gameState, uiManager };
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootGame);
} else {
  bootGame();
}
