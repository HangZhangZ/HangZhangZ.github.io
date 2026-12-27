(function () {
  'use strict';
  const D = window.SHUDE_DATA;
  if (!D || !window.L) { document.getElementById('detail').textContent = '地图资源未加载，请刷新页面。'; return; }
  const state = { mode: 'walk', budget: 3000, sort: 'time', brand: 'all', catalog: 'all', scope: 'core', selected: 'guanghua_avenue', rooms: {}, photos: {} };
  const byId = Object.fromEntries(D.apartments.map(p => [p.id, p]));
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const number = value => new Intl.NumberFormat('zh-CN').format(value);
  const money = value => value === null || value === undefined ? '待询价' : '¥' + number(value);
  const rent = r => r.rentMin === null ? '价格待询' : r.priceIsFrom || r.rentMax === null ? money(r.rentMin)+'起' : r.rentMin === r.rentMax ? money(r.rentMin) : `${money(r.rentMin)}–${number(r.rentMax)}`;
  const kindLabel = p => p.category === 'qualified' ? '保租公寓 · 需资格' : '品牌长租 · 可预约';
  const preferredRoom = p => Math.max(0,p.rooms.findIndex(r=>r.rentMin===p.priceFrom));
  const chosenRoom = p => p.rooms[state.rooms[p.id] ?? preferredRoom(p)] || p.rooms[0];
  const photoUrl = photo => typeof photo === 'string' ? photo : photo?.localUrl || photo?.url;
  const urlState = new URLSearchParams(location.search);
  if (byId[urlState.get('apartment')]) state.selected = urlState.get('apartment');
  if (['walk','bike','metro'].includes(urlState.get('mode'))) state.mode = urlState.get('mode');
  if (urlState.get('brand') === 'guanyu') state.brand = 'guanyu';
  $('brand-filter').value = state.brand;
  async function copyText(value) {
    try { await navigator.clipboard.writeText(value); toast('链接已复制'); }
    catch { window.prompt('复制此链接后，可在浏览器中打开：', value); }
  }
  function toast(message) { $('toast').textContent=message; $('toast').hidden=false; setTimeout(()=>$('toast').hidden=true,2400); }
  const modeNames = { walk: '步行', bike: '骑行', metro: '步行＋地铁' };
  const ranges = metric => metric ? `${metric.min}–${metric.max}` : '待核实';
  const selectedMetric = (p, mode = state.mode) => {
    const m = p.metrics[mode];
    return m.notRecommended ? { ...p.metrics.walk, displayMode: 'walk', fallback: true } : { ...m, displayMode: mode };
  };
  function navUrl(p, mode = state.mode) {
    const metric = selectedMetric(p, mode);
    const params = new URLSearchParams({
      from: `${p.gcj.lng},${p.gcj.lat},${p.name}`,
      to: `${D.school.gcj.lng},${D.school.gcj.lat},${D.school.name}`,
      mode: { walk: 'walk', bike: 'ride', metro: 'bus' }[metric.displayMode],
      policy: '1', src: 'shude_guanghua_apartments', callnative: '1'
    });
    return `https://uri.amap.com/navigation?${params}`;
  }
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const map = L.map('map', { zoomControl: false, zoomSnap: 0.25, minZoom: 11, maxZoom: 19, zoomAnimation: !reducedMotion, fadeAnimation: !reducedMotion });
  L.control.zoom({ position: 'bottomright' }).addTo(map);
  L.control.scale({ position: 'bottomleft', imperial: false }).addTo(map);
  map.attributionControl.setPrefix('<a href="https://leafletjs.com/">Leaflet</a>');
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, keepBuffer: 1,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · <a href="https://www.openstreetmap.org/fixthemap">纠错</a>'
  }).addTo(map);
  let tileErrors = 0;
  tiles.on('tileerror', () => { if (++tileErrors >= 3) $('tile-status').hidden = false; });
  tiles.on('tileload', () => { tileErrors = 0; $('tile-status').hidden = true; });
  const stationLayer = L.layerGroup().addTo(map);
  const apartmentLayer = L.layerGroup().addTo(map);
  map.createPane('apartmentLabels');
  map.getPane('apartmentLabels').style.zIndex = '670';
  const routeLayer = L.layerGroup().addTo(map);
  const circleLayer = L.layerGroup();
  const schoolLatLng = [D.school.wgs.lat, D.school.wgs.lng];
  if (D.campusBoundary) {
    L.geoJSON(D.campusBoundary, { style: { color: '#bb344a', weight: 2, fillColor: '#bb344a', fillOpacity: 0.09 } })
      .addTo(map).bindPopup('<h3>树德中学光华校区</h3><p>校区范围来自OpenStreetMap。通勤终点为红色校门标记，不是校园内部。</p><a href="https://www.openstreetmap.org/way/443396509">查看校区边界来源</a>');
  }
  const schoolMarker = L.marker(schoolLatLng, {
    icon: L.divIcon({ className: 'school-icon', html: '<div class="school-pin" aria-hidden="true">校</div>', iconSize: [0, 0], iconAnchor: [0, 0] }),
    title: D.school.name, zIndexOffset: 1200
  }).addTo(map).bindTooltip('树德光华 · 东门', { permanent: true, direction: 'right', offset: [22, 0], className: 'school-label' });
  schoolMarker.bindPopup(`<h3>${esc(D.school.name)}</h3><p>${esc(D.school.address)}</p><p>所有通勤以此门为终点。实际开放时间、是否为你使用的校门仍需确认。</p><a href="${esc(D.school.source)}">查看学校地图位置</a>`);
  if (D.campus) {
    L.circleMarker([D.campus.wgs.lat, D.campus.wgs.lng], { radius: 5, color: '#bb344a', weight: 2, fillOpacity: 0.15 }).addTo(map)
      .bindPopup('<h3>树德中学光华校区</h3><p>校区中心点；通勤计算使用东门，不使用校园中心。</p>');
  }
  L.circle(schoolLatLng, { radius: 1000, color: '#bb344a', weight: 1, dashArray: '5 6', fillColor: '#bb344a', fillOpacity: 0.035, interactive: false }).addTo(circleLayer);
  const lineColors = { 4: '#168362', 9: '#b87727', 13: '#a4549a',17:'#0d8595' };
  D.metroLines.forEach(line => {
    const points = line.stationIds.map(id => D.stations[id]).filter(Boolean).map(s => [s.wgs.lat, s.wgs.lng]);
    L.polyline(points, { color: lineColors[line.line], weight: 3, opacity: 0.4, dashArray: '6 7', interactive: false }).addTo(stationLayer);
  });
  Object.values(D.stations).filter(s => s.show !== false).forEach(s => {
    L.circleMarker([s.wgs.lat, s.wgs.lng], { radius: 5, color: '#687f99', weight: 1.5, fillColor: '#fff', fillOpacity: 1 }).addTo(stationLayer)
      .bindTooltip(s.name, { permanent: true, direction: 'right', offset: [6, 0], className: 'station-label' })
      .bindPopup(`<h3>${esc(s.name)}</h3><p>${esc(s.lines.join(' / '))}号线 · 图中线路为站间示意，非轨道精确形状。</p><a href="${esc(s.source)}">高德站点</a>`);
  });
  let currentVisible = D.apartments.slice();
  function visibleProperties() {
    const list = D.apartments.filter(p => (state.budget === 3000 || (p.priceFrom!==null && p.priceFrom <= state.budget)) &&
      (state.brand === 'all' || p.brand === '龙湖冠寓') &&
      (state.scope === 'all' || p.scope !== 'extended') &&
      (state.catalog === 'all' || (state.catalog === 'new' ? p.openedYear >= 2025 : state.catalog==='dated' ? !!p.openedSource : (p.category || 'commercial') === state.catalog)));
    return list.sort((a, b) => state.sort === 'price' ? (a.priceFrom??Infinity)-(b.priceFrom??Infinity) : state.sort==='new' ? (b.openedYear||0)-(a.openedYear||0) : state.sort === 'distance' ? a.straightKm - b.straightKm : selectedMetric(a).min - selectedMetric(b).min);
  }
  function card(p) {
    const m = selectedMetric(p);
    const active = state.selected === p.id;
    const r = p.rooms[preferredRoom(p)];
    const image = photoUrl(r?.photos?.[0]);
    return `<button type="button" class="property-card${active ? ' selected' : ''}" data-property="${p.id}" aria-pressed="${active}">
      ${image ? `<div class="card-cover"><img src="${esc(image)}" alt="${esc(p.shortName+' · '+r.title)}" loading="lazy" referrerpolicy="no-referrer"><span>${esc(r.area)} · ${esc(r.title)}</span></div>` : ''}
      <div class="card-top"><div><h3>${esc(p.shortName)}</h3><p class="card-brand">${esc(p.brand)} · ${esc(p.areaName)}</p></div>${active ? '<span class="card-selected">已选</span>' : ''}</div>
      <div class="badges"><span class="badge ${p.category==='qualified'?'qualified':''}">${kindLabel(p)}</span>${p.openedYear ? `<span class="badge fresh">${p.openedYear}年开业</span>` : ''}${p.scope==='extended'?'<span class="badge">扩展备选</span>':''}</div>
      <div class="card-price"><strong>${money(p.priceFrom)}</strong>${p.priceFrom!==null?'<span>/月起</span>':''}<em>${esc(p.areaLabel)}</em></div>
      <div class="card-bottom"><span class="card-time">${ranges(m)} 分<small>估算</small></span><span class="card-note">${m.fallback ? '直接步行更合适' : state.mode === 'metro' ? esc(p.metrics.metro.lineLabel) : `${modeNames[state.mode]}约 ${m.km.toFixed(1)} km`}</span></div>
    </button>`;
  }
  function renderList() {
    $('result-count').textContent = currentVisible.length;
    $('catalog-summary').textContent = state.brand === 'guanyu' ? `只看龙湖冠寓 · 当前符合条件${currentVisible.length}家` : `${D.apartments.length}家已核实 · 另有${D.research?.leads?.length || 0}条补充线索`;
    $('research-summary').hidden = state.brand !== 'all';
    $('property-list').innerHTML = currentVisible.length ? currentVisible.map(card).join('') : `<div class="empty-state">${state.catalog==='new' ? '暂未核实到符合范围、2025年起开业且不属于已知保租房项目的商业公寓。开业年份未知的项目仍保留在全部选择中。' : '当前条件下暂无已核实公寓。'}<br><button class="button" id="reset-budget">恢复全部公寓</button></div>`;
    $('property-list').querySelectorAll('[data-property]').forEach(el => el.addEventListener('click', () => selectProperty(el.dataset.property, true)));
    const reset = $('reset-budget');
    if (reset) reset.addEventListener('click', () => { state.budget = 3000; state.brand='all'; state.catalog='all';state.scope='all'; $('budget').value = 3000; $('brand-filter').value='all'; $('catalog-filter').value='all';$('scope-filter').value='all'; update(); syncBrandUrl(); fitAll(); });
  }
  const labelLines = L.layerGroup().addTo(map);
  let apartmentMarkers = [];
  let mapReady = false;
  function layoutMarkers() {
    if (!mapReady) return;
    labelLines.clearLayers();
    const size = map.getSize();
    const schoolPoint = map.latLngToContainerPoint(schoolLatLng);
    const placed = [{ x: schoolPoint.x - 23, y: schoolPoint.y - 24, w: 180, h: 48 }];
    const overlap = (a, b) => Math.max(0, Math.min(a.x+a.w+7,b.x+b.w)-Math.max(a.x-7,b.x)) * Math.max(0,Math.min(a.y+a.h+7,b.y+b.h)-Math.max(a.y-7,b.y));
    apartmentMarkers.slice().sort((a,b) => Number(b.p.id===state.selected)-Number(a.p.id===state.selected) || b.p.wgs.lat-a.p.wgs.lat).forEach(({p,marker}) => {
      const element = marker.getElement();
      const button = element?.querySelector('button');
      if (!button) return;
      const point = map.latLngToContainerPoint(marker.getLatLng());
      const outside = point.x < -12 || point.y < -12 || point.x > size.x+12 || point.y > size.y+12;
      element.style.display = outside ? 'none' : '';
      if (outside) return;
      const w = button.offsetWidth, h = button.offsetHeight;
      const candidates = [];
      for (const dy of [-h-12,12,-h*2-24,h+24,-h/2,-h*3-36,h*2+36]) {
        for (const dx of [-w/2,-w-16,16]) {
          const x = Math.max(8,Math.min(size.x-w-8,point.x+dx));
          const y = Math.max(85,Math.min(size.y-h-106,point.y+dy));
          const rect = {x,y,w,h};
          const collision = placed.reduce((sum,r)=>sum+overlap(rect,r),0);
          const distance = Math.hypot(x+w/2-point.x,y+h/2-point.y);
          const edgeDistance = Math.hypot(Math.max(x-point.x,0,point.x-x-w),Math.max(y-point.y,0,point.y-y-h));
          candidates.push({...rect,score:collision*100+distance+(edgeDistance>80?1e8:0)});
        }
      }
      candidates.sort((a,b)=>a.score-b.score);
      const box = candidates[0];
      placed.push(box);
      button.style.transform = `translate(${box.x-point.x}px,${box.y-point.y}px)`;
      const end = L.point(Math.max(box.x+5,Math.min(box.x+w-5,point.x)),Math.max(box.y+5,Math.min(box.y+h-5,point.y)));
      const leader = [marker.getLatLng(),map.containerPointToLatLng(end)];
      L.polyline(leader, {color:'#fff',weight:4.5,opacity:0.95,interactive:false}).addTo(labelLines);
      L.polyline(leader, {color:p.id===state.selected?'#235ad4':'#526c8e',weight:1.8,opacity:0.95,interactive:false}).addTo(labelLines);
    });
  }
  map.whenReady(() => { mapReady = true; layoutMarkers(); });
  map.on('zoomend moveend resize', layoutMarkers);
  function renderMarkers() {
    apartmentLayer.clearLayers();
    labelLines.clearLayers();
    apartmentMarkers = [];
    currentVisible.forEach(p => {
      const m = selectedMetric(p);
      const html = `<button class="apt-pin${p.id === state.selected ? ' selected' : ''}${p.category==='qualified'?' qualified-pin':''}" data-marker-id="${p.id}" type="button" aria-label="${esc(p.name)}，${money(p.priceFrom)}每月起，${ranges(m)}分钟估算"><span class="pin-name">${esc(p.mapName)}</span><strong>${money(p.priceFrom)}</strong><small>${ranges(m)}分</small></button>`;
      const marker = L.marker([p.wgs.lat, p.wgs.lng], { pane: 'apartmentLabels', icon: L.divIcon({ className: 'apt-icon', html, iconSize: [0, 0], iconAnchor: [0, 0] }), keyboard: false, zIndexOffset: p.id === state.selected ? 1000 : 200 });
      marker.on('click', () => selectProperty(p.id, false));
      marker.addTo(apartmentLayer);
      L.circleMarker([p.wgs.lat,p.wgs.lng],{radius:p.id===state.selected?7:5,color:p.id===state.selected?'#235ad4':'#58769a',weight:2,fillColor:'#fff',fillOpacity:1,interactive:false}).addTo(apartmentLayer);
      apartmentMarkers.push({p,marker});
      const button = marker.getElement()?.querySelector('button');
      if (button) button.addEventListener('click', e => { e.stopPropagation(); selectProperty(p.id, false); });
    });
    layoutMarkers();
  }
  function routePoints(geometry) {
    if (!geometry || !geometry.coordinates) return [];
    return geometry.coordinates.map(c => [c[1], c[0]]);
  }
  function drawPath(geometry, options = {}) {
    const points = routePoints(geometry);
    if (points.length < 2) return;
    const base = { weight: 4, opacity: 0.92, color: '#235ad4', interactive: false, lineCap: 'round', ...options };
    L.polyline(points, { ...base, color: '#fff', weight: base.weight + 4, opacity: 0.85 }).addTo(routeLayer);
    L.polyline(points, base).addTo(routeLayer);
  }
  function drawRoute(p) {
    routeLayer.clearLayers();
    if (!p) return;
    const m = selectedMetric(p);
    if (m.displayMode !== 'metro') {
      drawPath(m.geometry, m.geometryKind === 'schematic' ? { dashArray: '5 7' } : {});
    } else {
      m.steps.forEach(step => {
        if (step.geometry) drawPath(step.geometry, step.type === 'train' ? { color: '#b87727', dashArray: '8 6', weight: 4.5 } : { color: '#235ad4', weight: 3.5 });
      });
    }
  }
  function getRouteCaption(p, m) {
    if (m.fallback) return '这家与学校在同一片区，绕乘地铁不划算；当前显示直接步行估算。';
    if (m.displayMode === 'metro') return `${p.metrics.metro.lineLabel}；总时间包含两端步行、进出站和候车，向外取整至5分钟。列车段只是其中一部分。`;
    return `路网距离约 ${m.km.toFixed(2)} km，${m.displayMode === 'bike' ? '按城市骑行约15 km/h测算' : '按步速约4.5 km/h测算'}，另预留出入楼、过街及路线误差。`;
  }
  function renderDetail() {
    const p = byId[state.selected];
    if (!p) { $('detail').innerHTML = '<div class="details-empty">调整筛选后，点击公寓查看房型、照片与预约入口。</div>'; return; }
    const m = selectedMetric(p), room = chosenRoom(p);
    const roomIndex = p.rooms.indexOf(room);
    const photos = room.photos || [];
    const selectedPhoto = photos[state.photos[p.id] || 0] || photos[0];
    const bookingUrl = room.bookingUrl || room.source || p.priceSourceUrl || p.sources[0].url;
    const bookingLabel = room.bookingLabel || (p.category === 'qualified' ? '查看申请 / 登记入口' : '打开房型 · 预约租住');
    const roomChoices = p.rooms.map((r,i) => `<button class="room-choice${i===roomIndex?' active':''}" data-room-index="${i}" type="button" aria-pressed="${i===roomIndex}"><span>${esc(r.title)}</span><strong>${rent(r)}</strong><small>${esc(r.area)} · ${esc(r.status)}</small></button>`).join('');
    const steps = m.displayMode === 'metro' ? m.steps : [{ label: modeNames[m.displayMode]+'到学校东门',min:m.min,max:m.max,type:'walk',detail:`${m.km.toFixed(2)} km 路网参考；已预留楼门接驳与误差` }];
    $('detail').innerHTML = `
      <p class="detail-kicker">${esc(p.brand)} · ${kindLabel(p)}</p>
      <h2>${esc(p.shortName)}</h2>
      <p class="detail-address">${esc(p.address)}</p>
      <div class="badges">${p.openedYear?`<span class="badge fresh">${p.openedYear}年开业</span>`:''}${p.category==='qualified'?'<span class="badge qualified">需保租房资格</span>':''}${p.scope==='extended'?'<span class="badge">超出原两站范围</span>':''}</div>
      <p class="detail-tagline">${esc(p.summary)}</p>
      <div class="room-gallery">${selectedPhoto?`<button class="hero-photo" id="open-room-photo" aria-label="放大${esc(room.title)}房型照片"><img src="${esc(photoUrl(selectedPhoto))}" alt="${esc(room.title+' · '+room.area+' · '+rent(room))}" referrerpolicy="no-referrer"><span>查看大图 · 对应下方所选房型</span></button>`:'<div class="no-photo">该房型暂无可核实的室内图片<br><small>可通过下方官方入口查看或索取实拍</small></div>'}
      ${photos.length>1?`<div class="photo-thumbnails">${photos.map((ph,i)=>`<button data-photo-index="${i}" aria-label="查看第${i+1}张房型照片"><img src="${esc(photoUrl(ph))}" alt="${esc(ph.caption||room.title)}" loading="lazy" referrerpolicy="no-referrer"></button>`).join('')}</div>`:''}</div>
      <p class="photo-note">${esc(room.photoNote || (photos.length?'图片来自同一房型来源页，实际朝向、软装和空房可能不同。':'价格和房型以原始房源页为准。'))}</p>
      <h3 class="section-title room-section-title">选择房型 <span class="minor-label">价格与图片一起切换</span></h3>
      <div class="room-choices">${roomChoices}</div>
      <div class="detail-price"><strong>${rent(room)}</strong>${room.rentMin!==null?' /月':''}<small>${esc(room.title)} · ${esc(room.area)} · ${esc(room.status)}</small></div>
      <div class="booking-box"><a class="button primary book-room" href="${esc(bookingUrl)}">${esc(bookingLabel)}</a><button class="button copy-room-link" data-copy-url="${esc(bookingUrl)}">复制房源链接</button>
      <p>${esc(room.bookingNote || p.bookingNote || (p.category==='qualified'?'先核对申请资格和当前登记批次，余房以运营方确认为准。':'进入运营方页面预约看房或联系管家；确定入住日、房号和最终费用后再签约。'))}</p>
      <details><summary>查看完整房源地址</summary><a class="raw-source-url" href="${esc(bookingUrl)}">${esc(bookingUrl)}</a></details>
      ${p.phone?`<a class="phone-link" href="tel:${esc(p.phone)}">联系${p.phoneNote?'品牌客服':'门店'}：${esc(p.phone)}</a>`:''}</div>
      <p class="accuracy-note">${esc(p.feesNote)}</p>
      <div class="opening-note"><strong>新旧信息</strong><span>${esc(p.openedLabel||'开业 / 翻新年份待确认')}${p.openedSource?` · <a href="${esc(p.openedSource)}">核实依据</a>`:''}</span></div>
      ${p.eligibilityNote?`<div class="eligibility-note"><strong>申请条件与供应状态</strong><p>${esc(p.eligibilityNote)}</p></div>`:''}
      <hr class="detail-separator">
      <h3 class="section-title">到学校东门 <span class="minor-label">门到门估算</span></h3>
      <div class="time-grid">${['walk','bike','metro'].map(mode=>`<button class="time-tile${state.mode===mode?' selected':''}" data-detail-mode="${mode}" type="button" aria-pressed="${state.mode===mode}">${modeNames[mode]}<strong>${p.metrics[mode].notRecommended?'步行优先':ranges(p.metrics[mode])}</strong><small>${p.metrics[mode].notRecommended?'无需绕乘':'分钟 · 估算'}</small></button>`).join('')}</div>
      <p class="route-caption">${esc(getRouteCaption(p,m))}</p>
      <div class="route-steps">${steps.map(s=>`<div class="route-step${s.type==='train'?' train':''}"><span class="step-dot"></span><div>${esc(s.label)}${s.detail?`<small>${esc(s.detail)}</small>`:''}</div><strong>${s.min===s.max?s.min:s.min+'–'+s.max} 分</strong></div>`).join('')}</div>
      <a href="${esc(navUrl(p))}" class="button full-width">高德实时导航到校</a>
      <hr class="detail-separator"><h3 class="section-title">居住配套</h3>
      ${p.amenities.map(a=>`<div class="amenity-row"><span>${esc(a.label)}</span><span>${esc(a.value)}</span></div>`).join('')}
      <div class="amenity-row"><span>住客</span><span>${esc(p.residentNote||'长租产品已核实；整栋是否纯长租、是否与日租分层尚未核实。')}</span></div>
      <hr class="detail-separator"><h3 class="section-title">核实来源 <span class="minor-label">2026.12.27</span></h3>
      <div class="source-links">${p.sources.map(s=>`<a href="${esc(s.url)}">${esc(s.label)}</a>`).join('')}</div>
      <p class="accuracy-note">${esc(p.pointNote||'点位来自品牌官网或地图POI，具体楼门未经实测。')} 到校直线距离 ${p.straightKm.toFixed(2)} km，仅用于位置比较。请核对实际校门开放与道路情况。</p>`;
    $('detail').querySelectorAll('[data-detail-mode]').forEach(el=>el.addEventListener('click',()=>setMode(el.dataset.detailMode)));
    $('detail').querySelectorAll('[data-room-index]').forEach(el=>el.addEventListener('click',()=>{state.rooms[p.id]=Number(el.dataset.roomIndex);state.photos[p.id]=0;renderDetail();}));
    $('detail').querySelectorAll('[data-photo-index]').forEach(el=>el.addEventListener('click',()=>{state.photos[p.id]=Number(el.dataset.photoIndex);renderDetail();}));
    $('detail').querySelectorAll('[data-copy-url]').forEach(el=>el.addEventListener('click',()=>copyText(el.dataset.copyUrl)));
    $('open-room-photo')?.addEventListener('click',()=>{
      $('photo-title').textContent=p.shortName+' · '+room.title;
      $('photo-full').src=photoUrl(selectedPhoto);$('photo-full').alt=room.title+' · '+room.area;
      $('photo-caption').innerHTML=`${esc(room.area)} · ${rent(room)} /月<br>${esc(room.photoNote||'同房型参考图，具体房号以实际确认为准。')}<br><a href="${esc(selectedPhoto.sourceUrl||room.source||bookingUrl)}">图片与房型原始页面</a>`;
      $('photo-dialog').showModal();
    });
  }
  function selectProperty(id, focusMap) {
    if (!byId[id] || !currentVisible.some(p => p.id === id)) return;
    state.selected = id;
    const url = new URL(location.href); url.searchParams.set('apartment',id); url.searchParams.set('mode',state.mode); history.replaceState(null,'',url);
    renderList(); renderMarkers(); renderDetail(); drawRoute(byId[id]);
    if (focusMap) {
      const p = byId[id];
      const bounds = L.latLngBounds([[p.wgs.lat, p.wgs.lng], schoolLatLng]);
      const geometry = selectedMetric(p).geometry;
      if (geometry) routePoints(geometry).forEach(point => bounds.extend(point));
      map.fitBounds(bounds, { paddingTopLeft: [75, 110], paddingBottomRight: [75, 100], maxZoom: 15.75, animate: !reducedMotion });
      if (matchMedia('(max-width:760px)').matches) document.querySelector('.map-panel').scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
    }
  }
  function fitAll() {
    const points = currentVisible.map(p => [p.wgs.lat, p.wgs.lng]).concat([schoolLatLng]);
    map.fitBounds(L.latLngBounds(points), { paddingTopLeft: [78, 110], paddingBottomRight: [85, 110], maxZoom: 15.5, animate: !reducedMotion });
  }
  function setMode(mode) {
    state.mode = mode;
    document.querySelectorAll('[data-mode]').forEach(btn => { const active = btn.dataset.mode === mode; btn.classList.toggle('active', active); btn.setAttribute('aria-pressed', String(active)); });
    update();
  }
  function update() {
    currentVisible = visibleProperties();
    if (!currentVisible.some(p => p.id === state.selected)) state.selected = currentVisible[0]?.id || null;
    $('budget-value').textContent = state.budget === 3000 ? '不限' : '¥' + number(state.budget);
    renderList(); renderMarkers(); renderDetail(); drawRoute(byId[state.selected]);
  }
  function syncBrandUrl() {
    const url = new URL(location.href);
    if (state.brand === 'guanyu') url.searchParams.set('brand', 'guanyu');
    else url.searchParams.delete('brand');
    if (state.selected) url.searchParams.set('apartment', state.selected);
    else url.searchParams.delete('apartment');
    url.searchParams.set('mode', state.mode);
    history.replaceState(null, '', url);
  }
  function renderCompare() {
    $('compare-title').textContent = `${D.apartments.length}家公寓，一起比较`;
    $('compare-table').innerHTML = `<table><thead><tr><th>公寓</th><th>展示月租</th><th>步行估算</th><th>骑行估算</th><th>地铁通勤估算</th><th>房型范围</th></tr></thead><tbody>${D.apartments.map(p => `<tr><td><button type="button" data-compare-id="${p.id}">${esc(p.shortName)}</button><small>${esc(p.areaName)}</small></td><td class="number">${money(p.priceFrom)}起<small>基础月租</small></td><td class="number">${ranges(p.metrics.walk)} 分<small>${p.metrics.walk.km.toFixed(2)} km路网</small></td><td class="number">${ranges(p.metrics.bike)} 分<small>${p.metrics.bike.km.toFixed(2)} km路网</small></td><td class="number">${p.metrics.metro.notRecommended ? '直接步行优先' : ranges(p.metrics.metro) + ' 分'}<small>${esc(p.metrics.metro.lineLabel)}</small></td><td class="number">${esc(p.areaLabel)}</td></tr>`).join('')}</tbody></table>`;
    $('compare-table').querySelectorAll('[data-compare-id]').forEach(el => el.addEventListener('click', () => { $('compare-dialog').close(); state.budget = 3000; state.brand='all'; state.catalog='all'; state.scope='all'; $('budget').value = 3000; $('brand-filter').value='all'; $('catalog-filter').value='all'; $('scope-filter').value='all'; update(); syncBrandUrl(); selectProperty(el.dataset.compareId, true); }));
  }
  function renderMethod() {
    $('method-content').innerHTML = `
      <h3>筛选范围</h3><p>展示本轮核实的${D.apartments.length}家品牌商业长租公寓，已排除有明确保租房资料的建融家园、光华云境自如寓及有巢等项目。普通住宅散租、合租卧室和酒店住宿产品不纳入。公开商业招租不等于每个房号均取得未纳保的行政证明，签约前可向门店确认具体房号是否需住房资格审核。部分品牌门店兼营日租，整栋住客结构尚未核实。</p>
      <h3>本轮搜索与复核</h3><p>补查中坝、万家湾、培风、蔡桥、成都西站／青羊万达及机投桥、武青南路周边，保留豆宝·容居公寓、芙深公寓两条本地运营线索。金楠天街因当前官网未列出、现运营状态未确认，已从当前推荐移至历史待核实记录。可从“补充公寓”查看逐项证据。待核实项目不计入当前数量、价格筛选或通勤排序，也不在地图上标点。没有检索到保租房资料不能作为“非保租房”的证明。检索存在公开资料覆盖限制，清单不代表周边全部公寓。</p>
      <h3>学校与位置</h3><p>统一到校终点为<strong>树德中学光华校区东门（光华南二路255号）</strong>。来源地图采用GCJ-02或BD-09坐标，页面统一转换至WGS84以匹配OpenStreetMap底图。品牌地图标注点不等于实测楼门。学校实际开放校门仍需确认。</p>
      <p><a href="${esc(D.school.source)}">学校东门地图</a> · <a href="https://noi.cn/gs/xw/sc/2026-10-26/943149.shtml">东门地址依据</a></p>
      <h3>房型照片、开业信息与租赁入口</h3><p>每张照片与相应房型、面积、价格来自同一来源，点击房型会一起切换。官方房型图不代表指定空置房号的现场情况。开业、上市、商业街区焕新和翻新日期分别表述；未核实年份不按照片新旧推断。按钮使用普通网页链接在当前页直接跳转，并提供复制地址。冠寓官方入口为门店页选房型预约；部分合作平台直达房型。在线咨询、预约和最终签约可能要求运营方手机号或账号。</p><h3>价格怎么读</h3><p>价格为2026年12月27日检索到的官网或合作租赁平台展示月租。每个房型的面积和价格来自同一页面；“起”表示最低展示价，不保证该价格的房间仍空置。预算筛选只比较起租价。服务费、水电、押金、租期和付款方式未计入总月费用。</p>
      <h3>通勤时间与路线</h3><p>${esc(D.routingMethod)}</p>
      <div class="formula">地铁总通勤 = 公寓到站步行 + 进出站与候车 + 车内时间 + 出站到学校东门步行；区间向外取整至5分钟。</div>
      <p>步行按4.5 km/h、城市骑行按15 km/h进行路网规划，再留出出入楼、过街和路线误差，以区间展示。地铁进出站与候车统一预留7–12分钟；1站车内约2–3分钟、武青南路至培风2站约4–5分钟为规划参考。金楠天街方案另预留5–10分钟换乘与二次候车。图中地铁为站间示意线，不能据此判断精确轨道走向。</p>
      <p>公寓入口到最近可通行道路可能存在几十米偏差；校门开放、围墙、施工和骑行禁行等情况未现场核实。查看“高德实时导航”可重新规划当时的路线。</p>
      <p><a href="https://www.amap.com/ssr/subway/chengdu-5101">地铁站序</a> · <a href="https://www.metroman.cn/cities/chengdu/stations/peifeng">培风站时刻参考</a> · <a href="https://valhalla.github.io/valhalla/">路网引擎</a> · <a href="https://www.openstreetmap.de/nutzen/dienste-osm-de/">公开路由服务</a></p>
      <h3>怎么使用</h3><p>拖动或双指缩放地图；点击租金标记或左侧卡片选择公寓。切换步行、骑行和地铁，比较完整通勤时间；用月租上限筛选，并打开全量对比表查看全部${D.apartments.length}家。街道底图需要网络，公寓资料和已缓存的路线数据无需实时算路服务。</p>
      <h3>公寓原始来源</h3><ul>${D.apartments.map(p => `<li>${esc(p.shortName)}：${p.sources.map(s => `<a href="${esc(s.url)}">${esc(s.label)}</a>`).join(' · ')}</li>`).join('')}</ul>
      <h3>地图署名</h3><p>底图和道路数据 © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>；交互地图由 <a href="https://leafletjs.com/">Leaflet 1.9.4</a> 支持。<a href="vendor/leaflet-LICENSE.txt">软件许可</a></p>
    `;
  }
  function exportCsv() {
    const rows = [['公寓','地址','最低展示月租(CNY)','房型范围','步行估算(分钟)','步行路网(km)','骑行估算(分钟)','地铁通勤估算(分钟)','地铁说明','查价日期','价格来源','时间说明']];
    D.apartments.forEach(p => rows.push([p.name,p.address,p.priceFrom,p.areaLabel,ranges(p.metrics.walk),p.metrics.walk.km.toFixed(2),ranges(p.metrics.bike),p.metrics.metro.notRecommended ? '直接步行优先' : ranges(p.metrics.metro),p.metrics.metro.lineLabel,D.updated,p.priceSourceUrl,'静态路网规划及分段估算，非实时导航；地铁含两端步行与候车']));
    const csv = '\ufeff' + rows.map(row => row.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a'); a.href = url; a.download = 'Shude_Guanghua_Apartments_2026-12-27.csv'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  function openResearch(id) {
    if (!$('research-dialog').open) $('research-dialog').showModal();
    $('research-content').querySelectorAll('[data-lead-card]').forEach(card => card.classList.toggle('lead-selected', card.dataset.leadCard === id));
    if (id) {
      const url = new URL(location.href); url.searchParams.set('lead', id); if (url.searchParams.get('apartment') === id && !byId[id]) url.searchParams.delete('apartment'); history.replaceState(null, '', url);
      Array.from($('research-content').querySelectorAll('[data-lead-card]')).find(card => card.dataset.leadCard === id)?.scrollIntoView({ block: 'nearest' });
    } else { $('research-dialog').scrollTop = 0; }
  }
  function renderResearch() {
    const research = D.research, leads = research?.leads || [];
    $('research-count').textContent = leads.length;
    $('research-summary').innerHTML = `<strong>补充与待核实记录 ${leads.length} 项</strong><p>已有资料与待确认项均可查看。</p><div class="lead-shortcuts">${leads.map(p => `<button class="button" data-open-lead="${esc(p.id)}">${esc(p.shortName)}</button>`).join('')}</div><small>补充线索独立展示，不参与上方预算筛选。</small>`;
    $('research-content').innerHTML = `<p class="research-intro">${esc(research.summary)}</p><p class="research-areas"><strong>本轮补查片区：</strong>${esc(research.areas.join('、'))}。仍优先近校及地铁两站内的选择，延伸片区单独注明。</p>${leads.map(p => `<article class="lead-card" data-lead-card="${esc(p.id)}" id="lead-${esc(p.id)}"><div class="lead-heading"><div><p class="detail-kicker">${esc(p.areaName)}</p><h3>${esc(p.name)}</h3></div><span class="badge lead-status">${esc(p.statusLabel)}</span></div><p>${esc(p.summary)}</p><dl class="lead-facts"><dt>${esc(p.addressLabel)}</dt><dd>${esc(p.address)}</dd><dt>月租／房型</dt><dd>${esc(p.quoteNote)}</dd><dt>附加费用</dt><dd>${esc(p.feesNote)}</dd><dt>新旧信息</dt><dd>${esc(p.openedNote)}</dd><dt>通勤</dt><dd>${esc(p.commuteNote)}</dd><dt>保租房属性</dt><dd>${esc(p.eligibilityNote)}</dd></dl><div class="lead-evidence"><h4>已找到的证据</h4><ul>${p.evidence.map(s => `<li>${esc(s)}</li>`).join('')}</ul></div><div class="lead-missing"><h4>仍需向门店确认</h4><ul>${p.missing.map(s => `<li>${esc(s)}</li>`).join('')}</ul></div><p class="accuracy-note">${esc(p.photoNote)}</p><div class="source-links">${p.sources.map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)} ↗</a>`).join('')}</div><button class="button share-lead" data-share-lead="${esc(p.id)}">复制这家公寓的补查链接</button></article>`).join('')}<details class="research-exclusions"><summary>本轮未加入推荐的其他项目（${research.notAdded.length}项）</summary><ul>${research.notAdded.map(p => `<li><strong>${esc(p.name)}</strong>：${esc(p.reason)} <a href="${esc(p.sourceUrl)}" target="_blank" rel="noopener noreferrer">查看依据 ↗</a></li>`).join('')}</ul></details><p class="accuracy-note">${esc(research.limitations)} · 更新于 ${esc(research.updated)}</p><a href="research-notes.md">查看完整搜索记录</a>`;
    document.querySelectorAll('[data-open-lead]').forEach(button => button.addEventListener('click', () => openResearch(button.dataset.openLead)));
    document.querySelectorAll('[data-share-lead]').forEach(button => button.addEventListener('click', () => {
      const url = new URL(D.publicUrl || location.href); url.searchParams.set('lead', button.dataset.shareLead); copyText(url.href);
    }));
    $('research-dialog').addEventListener('close', () => { const url = new URL(location.href); url.searchParams.delete('lead'); history.replaceState(null, '', url); });
  }
  document.querySelectorAll('[data-mode]').forEach(el => el.addEventListener('click', () => setMode(el.dataset.mode)));
  $('budget').addEventListener('input', event => { state.budget = Number(event.target.value); update(); });
  $('sort').addEventListener('change', event => { state.sort = event.target.value; update(); });
  $('catalog-filter').addEventListener('change',event=>{state.catalog=event.target.value;update();fitAll();});
  $('scope-filter').addEventListener('change',event=>{state.scope=event.target.value;update();fitAll();});
  $('brand-filter').addEventListener('change',event=>{state.brand=event.target.value;update();syncBrandUrl();fitAll();});
  $('share-map').addEventListener('click',()=>{const url=new URL(D.publicUrl||location.href);if(state.selected)url.searchParams.set('apartment',state.selected);url.searchParams.set('mode',state.mode);if(state.brand==='guanyu')url.searchParams.set('brand','guanyu');else url.searchParams.delete('brand');copyText(url.href);});
  $('fit-all').addEventListener('click', fitAll);
  $('metro-layer').addEventListener('change', e => e.target.checked ? stationLayer.addTo(map) : map.removeLayer(stationLayer));
  $('radius-layer').addEventListener('change', e => e.target.checked ? circleLayer.addTo(map) : map.removeLayer(circleLayer));
  $('basemap-layer').addEventListener('change', e => { if (e.target.checked) tiles.addTo(map); else { map.removeLayer(tiles); $('tile-status').hidden = true; } });
  $('compare-open').addEventListener('click', () => { renderCompare(); $('compare-dialog').showModal(); });
  $('method-open').addEventListener('click', () => $('method-dialog').showModal());
  $('research-open').addEventListener('click', () => openResearch());
  document.querySelectorAll('.dialog-close').forEach(btn => btn.addEventListener('click', () => btn.closest('dialog').close()));
  document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('click', e => { if (e.target === dialog) { const r=dialog.getBoundingClientRect(); if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) dialog.close(); } }));
  $('export-csv').addEventListener('click', exportCsv);
  renderMethod(); renderResearch(); setMode(state.mode); fitAll();
  const requestedLead = urlState.get('lead') || urlState.get('apartment');
  if (D.research.leads.some(p => p.id === requestedLead)) openResearch(requestedLead);
  const observer = new ResizeObserver(() => map.invalidateSize({ animate: false }));
  observer.observe($('map'));
  window.addEventListener('orientationchange', () => setTimeout(() => { map.invalidateSize(); fitAll(); }, 200));
  // Read-only state is exposed for manual inspection; no external account or runtime API is used.
  window.shudeMap = { map, data: D, getState: () => ({ ...state, visibleCount: currentVisible.length }) };
})();
