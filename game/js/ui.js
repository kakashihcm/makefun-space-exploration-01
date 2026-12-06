// HUD wiring: gauges, the discovery log, wonder banner, dock panel and overlays.
// The log is the game's memory — every charted place lands there with a tag.

const el = (id) => document.getElementById(id);

export function refreshGauges(ship, wondersCharted, systemsKnown, systemsTotal) {
  el('fuel-fill').style.width = Math.max(0, (ship.fuel / ship.fuelMax) * 100) + '%';
  el('fuel-value').textContent = Math.ceil(ship.fuel);
  el('hull-fill').style.width = Math.max(0, (ship.hull / ship.hullMax) * 100) + '%';
  el('hull-value').textContent = Math.ceil(ship.hull);
  el('credits-value').textContent = Math.floor(ship.credits);
  el('data-value').textContent = Math.floor(ship.data);
  el('wonders-value').textContent = wondersCharted + ' / 7';
  el('gauge-fuel').style.color = ship.fuel < 22 ? '#ff9d9d' : '';
  // The objective line carries the survey's progress, so the goal is never out of sight.
  el('objective').textContent = wondersCharted === 0
    ? 'Chart the 7 Wonders · then reach the Beacon'
    : wondersCharted + '/7 wonders · ' + systemsKnown + '/' + systemsTotal +
      ' systems · reach the Beacon';
  el('log-count').textContent = systemsKnown + '/' + systemsTotal + ' systems';
}

const TAG_LABELS = {
  wonder: 'WONDER', planet: 'PLANET', station: 'STATION',
  hazard: 'HAZARD', system: 'SYSTEM', beacon: 'BEACON',
};

export function addLogEntry(kind, title, detail) {
  const list = el('log-list');
  const item = document.createElement('li');
  const tag = document.createElement('span');
  tag.className = 'tag tag-' + (TAG_LABELS[kind] ? kind : 'system');
  tag.textContent = TAG_LABELS[kind] || 'NOTE';
  item.appendChild(tag);
  const bold = document.createElement('b');
  bold.textContent = title;
  item.appendChild(bold);
  if (detail) item.appendChild(document.createTextNode(' — ' + detail));
  list.prepend(item);
  while (list.children.length > 7) list.removeChild(list.lastChild);
}

let bannerTimer = null;
export function showBanner(kicker, title, sub) {
  el('banner-kicker').textContent = kicker;
  el('banner-title').textContent = title;
  el('banner-sub').textContent = sub;
  el('banner').classList.remove('hidden');
  if (bannerTimer) clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el('banner').classList.add('hidden'), 4200);
}

export function hideBanner() {
  el('banner').classList.add('hidden');
}

export function showDock(placeName, rows) {
  el('dock-place').textContent = placeName;
  const holder = el('dock-rows');
  holder.innerHTML = '';
  rows.forEach((row, index) => {
    const div = document.createElement('div');
    div.className = 'dock-row' + (row.fitted ? ' fitted' : row.affordable ? '' : ' cannot');
    const what = document.createElement('span');
    what.className = 'what';
    what.textContent = (index + 1) + '. ' + row.name;
    const small = document.createElement('small');
    small.textContent = row.detail;
    what.appendChild(small);
    const price = document.createElement('span');
    price.className = 'price';
    price.textContent = row.priceLabel;
    div.appendChild(what);
    div.appendChild(price);
    holder.appendChild(div);
  });
  el('dock-panel').classList.remove('hidden');
}

export function hideDock() {
  el('dock-panel').classList.add('hidden');
}

export function showOverlay(title, text, buttonLabel, onButton) {
  el('overlay-title').textContent = title;
  el('overlay-text').textContent = text;
  const button = el('overlay-button');
  button.textContent = buttonLabel;
  button.onclick = () => {
    el('overlay').classList.add('hidden');
    if (onButton) onButton();
  };
  el('overlay').classList.remove('hidden');
}

export function hideOverlay() {
  el('overlay').classList.add('hidden');
}
