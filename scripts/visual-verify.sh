#!/bin/bash
# Programmatic visual check (model can't see images) — verify computed styles + DOM structure.
set -e
AB="agent-browser"
$AB set viewport 390 844
$AB open "http://127.0.0.1:8099/index.html"
$AB wait 3500
$AB eval "var o=document.getElementById('onboard'); if(o){o.hidden=true; o.remove();}" >/dev/null
$AB wait 2000

echo "=== FIND view: grid columns + card styles ==="
$AB eval "document.querySelector('[data-go=\"find\"]').click()" >/dev/null
$AB wait 1500
$AB eval "(() => {
  const g = document.getElementById('grid');
  const cs = getComputedStyle(g);
  const card = g.querySelector('.card');
  const img = card && card.querySelector('.media img.lpf-img');
  const name = card && card.querySelector('.name');
  const ns = name ? getComputedStyle(name) : null;
  const is = img ? getComputedStyle(img) : null;
  const out = {
    gridColumns: cs.gridTemplateColumns,
    cardCount: g.querySelectorAll('.card').length,
    imgObjectFit: is ? is.objectFit : 'no-img',
    imgInset: is ? is.inset : '',
    nameLineClamp: ns ? ns.webkitLineClamp : '',
    nameMinHeight: ns ? ns.minHeight : '',
    hasCardRm: !!g.querySelector('.card-rm'),
    hasFav: !!g.querySelector('.fav'),
  };
  return JSON.stringify(out, null, 2);
})()"

echo; echo "=== IDENTIFY view: two buttons + inputs ==="
$AB eval "document.querySelector('[data-go=\"identify\"]').click()" >/dev/null
$AB wait 600
$AB eval "(() => {
  const g = document.getElementById('idGalleryBtn');
  const c = document.getElementById('idCameraBtn');
  const f1 = document.getElementById('idFile');
  const f2 = document.getElementById('idFileCam');
  const run = document.getElementById('idRun');
  const retake = document.getElementById('idRetake');
  const box = e => e ? {tag:e.tagName, accept:e.getAttribute('accept'), capture:e.getAttribute('capture'), visible: e.offsetParent!==null} : null;
  return JSON.stringify({
    galleryBtn: box(g), cameraBtn: box(c),
    idFileAccept: f1?f1.getAttribute('accept'):null,
    idFileCamCapture: f2?f2.getAttribute('capture'):null,
    runBtn: box(run), retakeBtn: box(retake),
  }, null, 2);
})()"

echo; echo "=== DETAIL sheet: close btn + grab + similar strip ==="
$AB eval "document.querySelector('[data-go=\"find\"]').click()" >/dev/null
$AB wait 1000
$AB eval "var c=document.querySelector('#grid .card .open'); if(c)c.click();" >/dev/null
$AB wait 1800
$AB eval "(() => {
  const dlg = document.getElementById('dlg');
  const close = document.getElementById('dClose');
  const grab = dlg.querySelector('.grab');
  const head = dlg.querySelector('.sheet-head');
  const sim = document.getElementById('simStrip');
  const pills = sim ? sim.querySelectorAll('.pill-match') : [];
  const partials = sim ? sim.querySelectorAll('.pill-match.partial') : [];
  const infos = sim ? sim.querySelectorAll('.sim-info') : [];
  const cardRm = sim ? sim.querySelectorAll('.card-rm') : [];
  const bdis = sim ? sim.querySelectorAll('.mini bdi') : [];
  return JSON.stringify({
    sheetOpen: dlg.open,
    closeButton: close ? {tag:close.tagName, ariaLabel:close.getAttribute('aria-label'), visible: close.offsetParent!==null} : null,
    sheetHead: !!head,
    grabHandle: !!grab,
    simCardCount: sim ? sim.querySelectorAll('.card').length : 0,
    pillCount: pills.length, partialCount: partials.length, infoIconCount: infos.length,
    cardRmCount: cardRm.length, bdiCount: bdis.length,
  }, null, 2);
})()"
$AB close
