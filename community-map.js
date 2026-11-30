const tabs = [...document.querySelectorAll('.census-tabs [role="tab"]')];
const levels = [...document.querySelectorAll('.community-levels button')];
const select = document.querySelector('#community-area');
const control = document.querySelector('.community-area-control');
const summary = document.querySelector('#community-summary');
const element = document.querySelector('#community-map');
const insets = document.querySelector('.community-insets');
const status = document.querySelector('#community-status');
const legend = document.querySelector('#community-legend');
const organizationPanel = document.querySelector('#community-organizations');
const locale = document.documentElement.lang;
const label = (pt, en) => locale === 'en-US' ? en : pt;
const number = new Intl.NumberFormat(locale);
const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 });
const unavailable = label('Sem estimativa', 'Estimate unavailable');
const colors = ['#fff', '#e0ebf6', '#bdd8ec', '#82b8da', '#428fc4', '#1b60a3', '#08306b'];
const noData = '#9399a1';
const zipScale = [0, 1, 25, 100, 250, 500, 1000];
const stateScale = [0, 1, 1000, 5000, 15000, 35000, 75000];
const remembered = { state: 'ny', borough: 'ny-061' };
const statesInPortuguese = {
  ny: 'Nova York', nj: 'Nova Jersey', nm: 'Novo México', nc: 'Carolina do Norte',
  sc: 'Carolina do Sul', nd: 'Dakota do Norte', sd: 'Dakota do Sul', hi: 'Havaí',
  ca: 'Califórnia', pa: 'Pensilvânia', fl: 'Flórida', va: 'Virgínia', wv: 'Virgínia Ocidental',
  dc: 'Distrito de Colúmbia', la: 'Luisiana', ms: 'Mississippi',
};
const regionalCities = {
  ny: [['Buffalo', 42.89, -78.88], ['Rochester', 43.16, -77.61],
    ['Syracuse', 43.05, -76.15], ['Albany', 42.65, -73.76]],
  nj: [['Newark', 40.74, -74.17], ['Trenton', 40.22, -74.77],
    ['Philadelphia', 39.95, -75.16], ['Atlantic City', 39.36, -74.44]],
  ct: [['Hartford', 41.76, -72.67], ['New Haven', 41.31, -72.92],
    ['Bridgeport', 41.18, -73.19], ['Providence', 41.82, -71.41]],
};
const cache = new Map();
const insetMaps = [];
let map, dataLayer, boundaries, organizationLayer, national, areas, organizations, L, request = 0;
let level = 'country';
const isBorough = ({ properties }) => properties.area.startsWith('ny-');
const areaName = ({ area, name }) => label(statesInPortuguese[area] ?? name, name);
const shade = (estimate, scale) => estimate === null ? noData
  : colors[scale.findLastIndex(min => estimate >= min)];

function getData(file) {
  if (!cache.has(file)) {
    const filename = file.endsWith('.json') ? file + '.gz' : file + '.json.gz';
    cache.set(file, fetch(new URL('community-map-data/' + filename, import.meta.url))
      .then(response => {
        if (!response.ok) throw new Error(response.statusText);
        return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
      })
      .catch(error => { cache.delete(file); throw error; }));
  }
  return cache.get(file);
}

function organizationIcon(kind) {
  const icon = kind.includes('saúde') ? '✚' : kind === 'ONG' ? '♡' : '✦';
  return L.divIcon({ className: 'community-organization-marker', html: `<span>${icon}</span>`, iconSize: [26, 26], iconAnchor: [13, 13] });
}

function organizationPopup(item) {
  const content = document.createElement('div');
  const heading = document.createElement('strong');
  heading.textContent = item.name;
  const kind = document.createElement('div');
  const kindLabels = { 'Igreja': label('Igreja', 'Church'), 'ONG': label('ONG', 'Nonprofit'), 'ONG e saúde': label('ONG e saúde', 'Nonprofit and health service') };
  kind.textContent = kindLabels[item.kind] || item.kind;
  const address = document.createElement('div');
  address.textContent = item.address;
  const link = document.createElement('a');
  link.href = item.url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = label('Abrir fonte', 'Open source');
  content.append(heading, kind, address, link);
  return content;
}

function addOrganizations() {
  organizationLayer?.remove();
  const visible = level === 'country' ? organizations : organizations.filter(item => {
    if (level === 'borough') return item.area === remembered.borough;
    return item.state === remembered.state;
  });
  organizationLayer = L.layerGroup(visible.map(item => L.marker([item.lat, item.lon], {
    icon: organizationIcon(item.kind), title: item.name, alt: item.name,
  }).bindPopup(() => organizationPopup(item)))).addTo(map);
  organizationPanel.hidden = visible.length === 0;
  organizationPanel.replaceChildren();
  if (visible.length) {
    const heading = document.createElement('strong');
    heading.textContent = label('Organizações brasileiras e serviços em português', 'Brazilian organizations and Portuguese-language services');
    const note = document.createElement('span');
    note.textContent = label('Clique nos pontos para ver o nome, endereço e fonte.', 'Click the points to see the name, address and source.');
    organizationPanel.append(heading, note);
  }
}

// Coordinates are signed, delta-encoded integers with a base-128 variable-length representation.
function unpackArea({ bounds, unit, records, geometry }) {
  const bytes = atob(geometry);
  let offset = 0;
  function read() {
    let result = 0;
    let shift = 0;
    let byte;
    do {
      byte = bytes.charCodeAt(offset++);
      result |= (byte & 127) << shift;
      shift += 7;
    } while (byte & 128);
    return result;
  }
  function delta() {
    const value = read();
    return (value >>> 1) ^ -(value & 1);
  }
  const features = records.map(([zip, ancestry, population]) => {
    const coordinates = Array.from({ length: read() }, () =>
      Array.from({ length: read() }, () => {
        let x = 0;
        let y = 0;
        return Array.from({ length: read() }, () => {
          x += delta();
          y += delta();
          return [x / unit, y / unit];
        });
      }));
    return { type: 'Feature', geometry: { type: 'MultiPolygon', coordinates },
      properties: { zip, ancestry, population } };
  });
  return { type: 'FeatureCollection', bounds, features };
}

function drawLegend(country) {
  const scale = country ? stateScale : zipScale;
  legend.replaceChildren(country ? label('Moradores estimados por estado', 'Estimated residents by state')
    : label('Moradores estimados por ZIP code', 'Estimated residents by ZIP code'));
  function entry(color, text) {
    const item = document.createElement('span');
    const swatch = document.createElement('i');
    swatch.style.backgroundColor = color;
    item.append(swatch, text);
    legend.append(item);
  }
  scale.forEach((min, i) => {
    const max = scale[i + 1] - 1;
    const text = i === scale.length - 1 ? number.format(min) + '+'
      : min === max ? number.format(min) : number.format(min) + '–' + number.format(max);
    entry(colors[i], text);
  });
  entry(noData, unavailable);
}

function figures({ ancestry, population }) {
  const estimate = ancestry === null ? unavailable : number.format(ancestry);
  const ratio = ancestry !== null && population > 0 ? ancestry / population : null;
  const share = ratio === null ? unavailable : ratio > 0 && ratio < .0001
    ? '<' + percent.format(.0001) : percent.format(ratio);
  return { estimate, share };
}

function popup(properties) {
  const { estimate, share } = figures(properties);
  const content = document.createElement('div');
  const heading = document.createElement('strong');
  heading.textContent = 'ZIP code ' + properties.zip;
  const count = document.createElement('div');
  count.textContent = label('Moradores de ascendência brasileira', 'Residents reporting Brazilian ancestry') + ': ' + estimate;
  const proportion = document.createElement('div');
  proportion.textContent = label('Parcela da população local', 'Share of local population') + ': ' + share;
  content.append(heading, count, proportion);
  return content;
}

function showSummary(name, properties) {
  const { estimate, share } = figures(properties);
  const heading = document.createElement('strong');
  heading.textContent = name;
  const stats = document.createElement('span');
  stats.textContent = label('Ascendência brasileira', 'Brazilian ancestry') + ': ' + estimate +
    ' · ' + share + ' ' + label('da população', 'of the population');
  summary.replaceChildren(heading, stats);
}

function mountMap(neighbors, triState) {
  map = L.map(element, { scrollWheelZoom: false, zoomSnap: .25, zoomControl: false, attributionControl: false });
  for (const [name, zIndex] of [['land', 350], ['borders', 450], ['labels', 460]]) {
    const pane = map.createPane(name);
    pane.style.zIndex = zIndex;
    pane.style.pointerEvents = 'none';
  }
  L.control.zoom({ zoomInTitle: label('Aproximar', 'Zoom in'), zoomOutTitle: label('Afastar', 'Zoom out') }).addTo(map);
  L.geoJSON(neighbors, { pane: 'land', interactive: false, style: {
    fillColor: '#eef0e6', fillOpacity: 1, color: '#83968f', weight: .7,
  } }).addTo(map);

  const states = national.features.filter(feature => !isBorough(feature));
  const detailed = new Map(triState.features.map(feature => [feature.properties.area, feature]));
  L.geoJSON(states.map(feature => detailed.get(feature.properties.area) ?? feature), { pane: 'land', interactive: false, style: {
    fillColor: '#f0f1e9', fillOpacity: 1, color: '#7b8d91', weight: .8,
  } }).addTo(map);
  areas = new Map(national.features.map(feature => [feature.properties.area, feature]));
}

function addLabel(group, text, coordinates, className) {
  const caption = document.createElement('span');
  caption.textContent = text;
  L.marker(coordinates, {
    pane: 'labels', interactive: false, keyboard: false,
    icon: L.divIcon({ className, html: caption, iconSize: [0, 0] }),
  }).addTo(group);
}

function choose(next, area = remembered[next]) {
  level = next;
  if (area) remembered[next] = area;
  if (next === 'borough') remembered.borough = area || remembered.borough;
  if (next === 'state') remembered.state = area || remembered.state;
  for (const button of levels) button.setAttribute('aria-pressed', button.dataset.level === level);
  render();
}

function openInsets() {
  insets.hidden = false;
  if (!insetMaps.length) {
    for (const key of ['ak', 'hi']) {
      const feature = areas.get(key);
      const tile = document.createElement('div');
      tile.className = 'community-inset';
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = areaName(feature.properties);
      button.addEventListener('click', () => choose('state', key));
      const preview = document.createElement('div');
      preview.setAttribute('aria-hidden', 'true');
      tile.append(preview, button);
      insets.append(tile);
      const inset = L.map(preview, {
        zoomControl: false, attributionControl: false, boxZoom: false, keyboard: false,
        dragging: false, touchZoom: false, doubleClickZoom: false, scrollWheelZoom: false, zoomSnap: 0,
      });
      const marker = L.geoJSON(feature, {
        interactive: false,
        style: { fillColor: shade(feature.properties.ancestry, stateScale), fillOpacity: 1, color: '#627d8a', weight: .65 },
      }).addTo(inset);
      insetMaps.push([inset, marker.getBounds()]);
    }
  }
  for (const [inset, bounds] of insetMaps) {
    inset.invalidateSize().fitBounds(bounds, { padding: [5, 4], animate: false });
  }
}

function populateSelect() {
  control.hidden = level === 'country';
  if (control.hidden) return;
  const borough = level === 'borough';
  const features = national.features.filter(feature => isBorough(feature) === borough);
  features.sort((a, b) => areaName(a.properties).localeCompare(areaName(b.properties), locale));
  document.querySelector('#community-area-label').textContent = borough
    ? label('Borough de Nova York', 'NYC borough') : label('Estado ou DC', 'State or DC');
  select.replaceChildren(...features.map(({ properties }) => new Option(areaName(properties), properties.area)));
  select.value = remembered[level];
}

function displayCountry() {
  const states = national.features.filter(feature => !isBorough(feature));
  dataLayer = L.geoJSON(states, {
    style: ({ properties }) => ({
      fillColor: shade(properties.ancestry, stateScale), fillOpacity: 1, color: '#728991', weight: .85,
    }),
    onEachFeature: ({ properties }, path) => {
      const { estimate } = figures(properties);
      const tooltip = document.createElement('span');
      tooltip.textContent = areaName(properties) + ' · ' + estimate;
      path.bindTooltip(tooltip, { sticky: true });
      path.on('click', () => choose('state', properties.area));
    },
  }).addTo(map);
  boundaries = L.layerGroup().addTo(map);
  for (const { properties } of states) {
    addLabel(boundaries, properties.area.toUpperCase(), properties.center, 'community-state-label is-country');
  }
  map.invalidateSize().fitBounds([[24.4, -125], [49.4, -66.8]], { paddingTopLeft: [18, 18], paddingBottomRight: [18, 84], animate: false });
  openInsets();
  showSummary(label('Estados Unidos', 'United States'), national);
}

function displayArea(key, data) {
  const feature = areas.get(key);
  const borough = isBorough(feature);
  const related = national.features.filter(item => isBorough(item));
  boundaries = L.layerGroup().addTo(map);
  if (borough || key === 'ny') {
    L.geoJSON(related, {
      pane: 'borders', interactive: false, style: ({ properties }) => ({
        color: '#415c6b', weight: properties.area === key ? 2.4 : 1, fill: false,
        dashArray: properties.area === key ? null : '4 3',
      }),
    }).addTo(boundaries);
  }
  if (borough) {
    for (const { properties } of related) {
      addLabel(boundaries, properties.name, properties.center,
        'community-state-label' + (properties.area === key ? ' is-active' : ''));
    }
  }
  if (!borough) {
    for (const { properties } of national.features.filter(item => !isBorough(item))) {
      addLabel(boundaries, properties.area.toUpperCase(), properties.center, 'community-state-label');
    }
    if (regionalCities[key]) {
      for (const [name, lat, lng] of regionalCities[key]) {
        addLabel(boundaries, name, [lat, lng], 'community-city-label' +
          (name === 'Philadelphia' ? ' is-west' : ''));
      }
      addLabel(boundaries, label('Nova York (cidade)', 'New York City'), [40.713, -74.006],
        'community-city-label is-nyc' + (key === 'nj' ? ' is-west' : ''));
    }
  }
  if (!borough) {
    L.geoJSON(feature, { pane: 'borders', interactive: false,
      style: { color: '#2b4d64', weight: 1.6, fill: false },
    }).addTo(boundaries);
  }
  dataLayer = L.geoJSON(data, {
    style: ({ properties }) => ({
      fillColor: shade(properties.ancestry, zipScale), fillOpacity: 1, color: '#7790a2', weight: .55,
    }),
    onEachFeature: ({ properties }, area) => area.bindPopup(() => popup(properties)),
  }).addTo(map);
  map.invalidateSize().fitBounds(data.bounds, { padding: [32, 30], animate: false });
  showSummary(areaName(feature.properties), feature.properties);
}

async function render() {
  const current = ++request;
  const selectedLevel = level;
  const key = remembered[level];
  status.hidden = false;
  status.textContent = label('Carregando o mapa…', 'Loading map…');
  summary.replaceChildren();
  insets.hidden = true;
  dataLayer?.remove();
  boundaries?.remove();
  drawLegend(selectedLevel === 'country');
  if (national) populateSelect();
  try {
    const [leaflet, overview, neighbors, triState, orgData, data] = await Promise.all([
      import('./assets/leaflet/leaflet.js'), getData('national'), getData('neighbors'), getData('tri-state'), getData('organizations.json'),
      key ? getData('area-' + key) : null,
    ]);
    if (current !== request) return;
    L = leaflet.default;
    organizations = orgData;
    national = overview;
    if (!map) mountMap(neighbors, triState);
    populateSelect();
    if (selectedLevel === 'country') displayCountry();
    else displayArea(key, unpackArea(data));
    addOrganizations();
    status.hidden = true;
  } catch (error) {
    if (current !== request) return;
    status.textContent = label('Não foi possível carregar o mapa. Escolha uma vista para tentar novamente.',
      'The map could not load. Choose a view to try again.');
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
  if (tab.id === 'community-tab') render();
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
for (const button of levels) button.addEventListener('click', () => choose(button.dataset.level));
select.addEventListener('change', () => choose(level, select.value));
window.addEventListener('resize', () => {
  if (map && !document.querySelector('#community-panel').hidden) {
    map.invalidateSize();
    if (level === 'country' && !insets.hidden) openInsets();
  }
});
