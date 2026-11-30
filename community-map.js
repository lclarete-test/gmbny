const tabs = [...document.querySelectorAll('.census-tabs [role="tab"]')];
const stateSelect = document.querySelector('#community-state');
const mapElement = document.querySelector('#community-map');
const status = document.querySelector('#community-status');
const legend = document.querySelector('#community-legend');
const english = document.documentElement.lang === 'en-US';
const locale = document.documentElement.lang;
const label = (pt, en) => english ? en : pt;
const number = new Intl.NumberFormat(locale);
const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 });
const unavailable = label('Sem estimativa', 'Estimate unavailable');
const classes = [
  { min: 1000, color: '#08306b', text: '1,000+' },
  { min: 500, color: '#1764ab', text: '500–999' },
  { min: 250, color: '#3182bd', text: '250–499' },
  { min: 100, color: '#6baed6', text: '100–249' },
  { min: 25, color: '#9ecae1', text: '25–99' },
  { min: 1, color: '#c6dbef', text: '1–24' },
  { min: 0, color: '#ffffff', text: '0' },
];
classes[0].text = number.format(1000) + '+';
const noData = { color: '#a5a7ad', text: unavailable };
const cache = new Map();
let map, layer, selection = 0;

function loadMap() {
  return import('./assets/leaflet/leaflet.js').then(({ default: L }) => {
    if (!map) {
      map = L.map(mapElement, { scrollWheelZoom: false, zoomSnap: 0.25, zoomControl: false, attributionControl: false });
      L.control.zoom({ zoomInTitle: label('Aproximar', 'Zoom in'),
        zoomOutTitle: label('Afastar', 'Zoom out') }).addTo(map);
    }
    return L;
  });
}

legend.append(label('Moradores estimados', 'Estimated residents'));
for (const entry of [...classes].reverse().concat(noData)) {
  const item = document.createElement('span');
  const swatch = document.createElement('i');
  swatch.style.backgroundColor = entry.color;
  item.append(swatch, entry.text);
  legend.append(item);
}

function popup({ zip, ancestry, population }) {
  const content = document.createElement('div');
  const heading = document.createElement('strong');
  heading.textContent = 'ZIP code ' + zip;
  const estimate = document.createElement('div');
  estimate.textContent = label('Moradores de ascendência brasileira', 'Residents reporting Brazilian ancestry') +
    ': ' + (ancestry === null ? unavailable : number.format(ancestry));
  const share = document.createElement('div');
  const ratio = ancestry !== null && population > 0 ? ancestry / population : null;
  const formatted = ratio > 0 && ratio < .0001 ? '<' + percent.format(.0001) : percent.format(ratio);
  share.textContent = label('Parcela da população local', 'Share of local population') +
    ': ' + (ratio === null ? unavailable : formatted);
  content.append(heading, estimate, share);
  return content;
}

async function renderState() {
  const state = stateSelect.value;
  const current = ++selection;
  status.hidden = false;
  status.textContent = label('Carregando o mapa…', 'Loading map…');
  layer?.remove();
  try {
    const L = await loadMap();
    if (!cache.has(state)) {
      cache.set(state, fetch(new URL('community-map-data/' + state + '.json.gz', import.meta.url))
        .then(response => {
          if (!response.ok) throw new Error(response.statusText);
          return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
        })
        .catch(error => {
          cache.delete(state);
          throw error;
        }));
    }
    const data = await cache.get(state);
    if (current !== selection) return;
    layer = L.geoJSON(data, {
      style: ({ properties: { ancestry } }) => ({
        fillColor: (ancestry === null ? noData : classes.find(entry => ancestry >= entry.min)).color,
        fillOpacity: 1,
        color: '#62798a',
        weight: .6,
      }),
      onEachFeature: ({ properties }, area) => area.bindPopup(() => popup(properties)),
    }).addTo(map);
    map.invalidateSize().fitBounds(data.bounds, { padding: [12, 12], animate: false });
    status.hidden = true;
  } catch (error) {
    if (current !== selection) return;
    status.textContent = label('Não foi possível carregar o mapa. Selecione um estado para tentar novamente.',
      'The map could not load. Select a state to try again.');
    console.error(error);
  }
}

function activate(tab) {
  for (const button of tabs) {
    const active = button === tab;
    button.setAttribute('aria-selected', active);
    button.tabIndex = active ? 0 : -1;
    document.getElementById(button.getAttribute('aria-controls')).hidden = !active;
  }
  if (tab.id === 'community-tab') renderState();
}

tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => {
    if (tab.getAttribute('aria-selected') !== 'true') activate(tab);
  });
  tab.addEventListener('keydown', event => {
    const next = { ArrowLeft: 1 - index, ArrowRight: 1 - index, Home: 0, End: 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    tabs[next].focus();
    activate(tabs[next]);
  });
});
stateSelect.addEventListener('change', renderState);
window.addEventListener('resize', () => {
  if (layer && !document.querySelector('#community-panel').hidden) {
    map.invalidateSize();
  }
});
