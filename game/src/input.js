// Moonlit Cove — keyboard + mouse input, translated into plain state that
// main.js samples each frame: hold/pressed/released edges, rod lean, and
// hook-depth intent. Discrete commands (shop, bait, pause…) go via callbacks.
window.MC = window.MC || {};

MC.input = (function makeInput() {
  function attach(canvas, handlers) {
    const state = {
      hold: false,          // Space or mouse button currently down
      pressed: false,       // edge, consumed by main each frame
      released: false,      // edge, consumed by main each frame
      leanKeys: 0,          // -1 / 0 / 1 from ← →
      mouseLean: 0,         // from mouse x while reeling
      mouseDepth: null,     // 0..1 from mouse y, null until the mouse moves
      depthKeys: 0,         // -1 / 0 / 1 from ↑ ↓ (down = deeper)
    };
    const keysDown = new Set();

    function recompute() {
      state.leanKeys = (keysDown.has('ArrowRight') || keysDown.has('KeyD') ? 1 : 0) -
        (keysDown.has('ArrowLeft') || keysDown.has('KeyA') ? 1 : 0);
      state.depthKeys = (keysDown.has('ArrowDown') || keysDown.has('KeyS') ? 1 : 0) -
        (keysDown.has('ArrowUp') || keysDown.has('KeyW') ? 1 : 0);
    }

    function press() {
      if (!state.hold) state.pressed = true;
      state.hold = true;
    }
    function release() {
      if (state.hold) state.released = true;
      state.hold = false;
    }

    window.addEventListener('keydown', (event) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
        event.preventDefault();
      }
      handlers.onAnyKey();
      if (event.repeat) return;
      keysDown.add(event.code);
      recompute();
      switch (event.code) {
        case 'Space': press(); break;
        case 'Enter': handlers.onConfirm(); break;
        case 'KeyB': handlers.onShop(); break;
        case 'Escape': handlers.onEscape(); break;
        case 'KeyP': handlers.onPause(); break;
        case 'KeyM': handlers.onMute(); break;
        case 'KeyR': handlers.onRestart(); break;
        case 'Digit1': handlers.onBait(0); break;
        case 'Digit2': handlers.onBait(1); break;
        case 'Digit3': handlers.onBait(2); break;
        case 'KeyQ': handlers.onBaitCycle(-1); break;
        case 'KeyE': handlers.onBaitCycle(1); break;
        case 'ArrowUp': case 'KeyW': handlers.onMenuMove(-1); break;
        case 'ArrowDown': case 'KeyS': handlers.onMenuMove(1); break;
        default: break;
      }
    });

    window.addEventListener('keyup', (event) => {
      keysDown.delete(event.code);
      recompute();
      if (event.code === 'Space') release();
    });

    function toGameCoords(event) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (event.clientX - rect.left) / rect.width * MC.config.WIDTH,
        y: (event.clientY - rect.top) / rect.height * MC.config.HEIGHT,
      };
    }

    canvas.addEventListener('mousemove', (event) => {
      const p = toGameCoords(event);
      state.mouseLean = Math.max(-1, Math.min(1, (p.x - 640) / 380));
      // Mouse height over the water picks the hook depth.
      state.mouseDepth = Math.max(0.02, Math.min(0.98,
        (p.y - MC.config.WATER_Y - 46) / 322));
      handlers.onMouseMove(p.x, p.y);
    });

    canvas.addEventListener('mousedown', (event) => {
      const p = toGameCoords(event);
      handlers.onAnyKey();
      if (handlers.onClick(p.x, p.y)) return; // UI consumed it
      press();
    });
    window.addEventListener('mouseup', release);
    canvas.addEventListener('touchstart', (event) => {
      event.preventDefault();
      const t = event.changedTouches[0];
      const p = toGameCoords(t);
      handlers.onAnyKey();
      if (handlers.onClick(p.x, p.y)) return;
      press();
    }, { passive: false });
    canvas.addEventListener('touchend', (event) => {
      event.preventDefault();
      release();
    }, { passive: false });

    return state;
  }

  return { attach };
}());
