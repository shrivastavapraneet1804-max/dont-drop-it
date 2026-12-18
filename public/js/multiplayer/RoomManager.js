/**
 * Client-side lobby state container.
 */
export class ClientRoomManager {
  constructor() {
    this.roomState = null;
    this.localPlayerId = null;
  }

  setLocalPlayerId(id) {
    this.localPlayerId = id;
  }

  update(state) {
    this.roomState = state;
  }

  clear() {
    this.roomState = null;
  }

  isHost() {
    return Boolean(this.roomState && this.roomState.hostId === this.localPlayerId);
  }

  getLocalPlayer() {
    if (!this.roomState || !this.localPlayerId) return null;
    return (this.roomState.players || []).find((p) => p.id === this.localPlayerId) || null;
  }
}
