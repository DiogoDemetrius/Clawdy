// Comportamento do mascote: arrastar, clicar, menu e animações.
const stage = document.getElementById('stage');
const CLICK_TOLERANCE = 5; // px: movimento menor que isso conta como clique

let drag = null;

stage.addEventListener('pointerenter', () => window.clawdy.hover());

stage.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  window.clawdy.hover(); // garante a leitura da janela ativa antes do clique
  stage.setPointerCapture(e.pointerId);
  // offset do ponteiro dentro da janela (para o mascote não "pular" ao arrastar)
  drag = { offX: e.clientX, offY: e.clientY, startX: e.screenX, startY: e.screenY, moved: false };
});

stage.addEventListener('pointermove', (e) => {
  if (!drag) return;
  if (!drag.moved && Math.hypot(e.screenX - drag.startX, e.screenY - drag.startY) < CLICK_TOLERANCE) return;
  drag.moved = true;
  stage.classList.add('dragging');
  window.clawdy.move(e.screenX - drag.offX, e.screenY - drag.offY);
});

function endDrag(e) {
  if (!drag) return;
  const wasClick = !drag.moved;
  drag = null;
  stage.classList.remove('dragging');
  if (stage.hasPointerCapture(e.pointerId)) stage.releasePointerCapture(e.pointerId);
  if (wasClick) window.clawdy.click();
  else window.clawdy.dragEnd();
}
stage.addEventListener('pointerup', endDrag);
stage.addEventListener('pointercancel', endDrag);

stage.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  window.clawdy.menu();
});

// Estados de animação vindos do processo principal.
window.clawdy.onState((state) => {
  stage.classList.remove('idle', 'alert', 'thinking');
  // força o reinício da animação
  void stage.offsetWidth;
  stage.classList.add(state);
});

window.clawdy.onPaused((paused) => stage.classList.toggle('paused', paused));
