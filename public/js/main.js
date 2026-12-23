import { GameState } from './GameState.js';
import { UIManager } from './UIManager.js';
import { Game } from './Game.js';
import { initPlaygamaBridge, signalGameReady } from './PlaygamaBridge.js';

async function bootGame() {
  let gameRef = null;
  let audioMuted = false;

  const bridgeState = await initPlaygamaBridge({
    onPauseChange: (paused) => {
      if (gameRef) gameRef.setPlatformPaused(paused);
    },
    onAudioChange: (muted) => {
      audioMuted = muted;
      if (gameRef) gameRef.audio.setPlatformMuted(muted);
    }
  });

  const canvasContainer = document.getElementById('game-canvas-container');
  const gameState = new GameState(bridgeState.profileJson);
  const uiManager = new UIManager(gameState);
  const game = new Game(canvasContainer, gameState, uiManager);
  gameRef = game;
  game.audio.setPlatformMuted(audioMuted);
  uiManager.attachGame(game);

  // Expose debug handle for automated verification & developer inspection
  window.__DONT_DROP_IT__ = { game, gameState, uiManager };

  requestAnimationFrame(() => signalGameReady());
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootGame);
} else {
  bootGame();
}
