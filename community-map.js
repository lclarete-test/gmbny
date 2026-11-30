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
let map, layer, context, selection = 0;
const stateCodes = { ny: 'NY', nj: 'NJ', ct: 'CT' };
const stateLabels = [
  ['CA', 45.72, -75.18], ['NY', 43.78, -75.28], ['NJ', 39.96, -74.5],
  ['CT', 41.91, -73.05], ['PA', 41.23, -76.72], ['VT', 44.03, -72.72],
  ['MA', 42.38, -72.29], ['RI', 41.76, -71.48], ['NH', 43.61, -71.57],
  ['DE', 39.16, -75.51], ['MD', 39.16, -76.85],
];
const cities = {
  ny: [['Buffalo', 42.89, -78.88], ['Rochester', 43.16, -77.61],
    ['Syracuse', 43.05, -76.15], ['Albany', 42.65, -73.76]],
  nj: [['Newark', 40.74, -74.17], ['Trenton', 40.22, -74.77],
    ['Philadelphia', 39.95, -75.16], ['Atlantic City', 39.36, -74.44]],
  ct: [['Hartford', 41.76, -72.67], ['New Haven', 41.31, -72.92],
    ['Bridgeport', 41.18, -73.19], ['Providence', 41.82, -71.41]],
};

async function fetchGeography(file) {
  const response = await fetch(new URL('community-map-data/' + file + '.json.gz', import.meta.url));
  if (!response.ok) throw new Error(response.statusText);
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
}

function addLabel(L, group, text, latitude, longitude, className) {
  const caption = document.createElement('span');
  caption.textContent = text;
  L.marker([latitude, longitude], {
    pane: 'placeLabels', interactive: false, keyboard: false,
    icon: L.divIcon({ className, html: caption, iconSize: [0, 0] }),
  }).addTo(group);
}

function drawContext(L, data, state) {
  const active = stateCodes[state];
  const background = L.geoJSON(data, {
    pane: 'stateLand', interactive: false,
    style: ({ properties }) => ({
      fillColor: properties.code === active ? '#f9fbfc' : '#eef0e6',
      fillOpacity: 1, stroke: false,
    }),
  });
  const borders = L.geoJSON(data, {
    pane: 'stateBorders', interactive: false,
    style: ({ properties }) => ({
      color: properties.code === active ? '#27485d' : '#778884',
      weight: properties.code === active ? 1.7 : 0.9,
      fill: false,
    }),
  });
  const labels = L.layerGroup();
  const nearbyLabels = {
    nj: { NY: [41.43, -74.08], PA: [40.52, -75.24] },
    ct: { NY: [41.48, -73.96] },
  };
  for (const [code, defaultLat, defaultLng] of stateLabels) {
    const [lat, lng] = nearbyLabels[state]?.[code] ?? [defaultLat, defaultLng];
    const text = code === 'CA' ? label('Canadá', 'Canada')
      : code === active ? stateSelect.selectedOptions[0].text : code;
    addLabel(L, labels, text, lat, lng, 'community-state-label' + (code === active ? ' is-active' : ''));
  }
  for (const [name, lat, lng] of cities[state]) {
    const side = name === 'Philadelphia' ? ' is-west' : '';
    addLabel(L, labels, name, lat, lng, 'community-city-label' + side);
  }
  addLabel(L, labels, label('Nova York (cidade)', 'New York City'), 40.713, -74.006,
    'community-city-label is-nyc' + (state === 'nj' ? ' is-west' : ''));
  return L.layerGroup([background, borders, labels]);
}

function loadMap() {
  return import('./assets/leaflet/leaflet.js').then(({ default: L }) => {
    if (!map) {
      map = L.map(mapElement, { scrollWheelZoom: false, zoomSnap: 0.25, zoomControl: false, attributionControl: false });
      for (const [name, zIndex] of [['stateLand', 350], ['stateBorders', 450], ['placeLabels', 460]]) {
        const pane = map.createPane(name);
        pane.style.zIndex = zIndex;
        pane.style.pointerEvents = 'none';
      }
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
  context?.remove();
  try {
    const L = await loadMap();
    for (const file of [state, 'context']) {
      if (!cache.has(file)) {
        cache.set(file, fetchGeography(file).catch(error => {
          cache.delete(file);
          throw error;
        }));
      }
    }
    const [data, base] = await Promise.all([cache.get(state), cache.get('context')]);
    if (current !== selection) return;
    context = drawContext(L, base, state).addTo(map);
    layer = L.geoJSON(data, {
      style: ({ properties: { ancestry } }) => ({
        fillColor: (ancestry === null ? noData : classes.find(entry => ancestry >= entry.min)).color,
        fillOpacity: 1,
        color: '#7790a2',
        weight: .45,
      }),
      onEachFeature: ({ properties }, area) => area.bindPopup(() => popup(properties)),
    }).addTo(map);
    map.invalidateSize().fitBounds(data.bounds, { padding: [34, 30], animate: false });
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
