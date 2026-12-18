  let map, cluster, loading, renderVersion = 0, labelItems = [], frame = 0, state = null;
  let markers = new Map(), viewKey = "";
  function position(place) { return window.RadarAtlas.position(place); }
  function resetView() { if (map) window.RadarAtlas.home(); }
  function fitAll() { if (map) window.RadarAtlas.overview(); }
  function asset(tag, src) {
    return new Promise((resolve,reject) => {
      const el = document.createElement(tag);
      if(tag === "script") el.src=src; else {el.rel="stylesheet";el.href=src;}
      el.onload=resolve;el.onerror=()=>{el.remove();reject(Error("Kartenbestandteile nicht verfügbar"));};
      document.head.append(el);
    });
  }
  async function initialize() {
    if(loading) return loading;
    loading = (async () => {
      await Promise.all([
        window.RadarAtlas.ready,
        asset("link","./vendor/leaflet/leaflet.css"),
        asset("link","./vendor/leaflet.markercluster/MarkerCluster.css"),
        asset("link","./vendor/leaflet.markercluster/MarkerCluster.Default.css"),
        window.L ? Promise.resolve() : asset("script","./vendor/leaflet/leaflet.js")
      ]);
      if(!L.markerClusterGroup) await asset("script","./vendor/leaflet.markercluster/leaflet.markercluster.js");
      map = window.RadarAtlas.create("event-map");
      cluster=L.markerClusterGroup({maxClusterRadius:38,disableClusteringAtZoom:map.getMaxZoom(),animate:false,showCoverageOnHover:false,
        iconCreateFunction:group=>{
          const children=group.getAllChildMarkers();
          const count=children.reduce((n,m)=>n+m.options.eventCount,0);
          const tip=children.find(m=>m.options.tip);
          return markerIcon(count,tip?.options.tip,true);
        }});
      map.addLayer(cluster);
      map.getPane("overlayPane").append(wires);
      map.on("move zoom resize moveend zoomend", layoutSoon);
      new ResizeObserver(()=>{map.invalidateSize({pan:true,animate:false});layout();}).observe(stage);
      stage.dataset.mapReady="true";
      smallNote.textContent=window.__atlasConfig.coverage==="full-city"?"München · illustriert · Lage vereinfacht":"Innenstadt · native Bilddetails";
      const artwork=button("Karte pur","prototype-map-button",()=>{
        const clean=stage.classList.toggle("atlas-artwork-only");
        if(clean && details.open) details.close();
        layoutSoon();
        artwork.textContent=clean?"Termine zeigen":"Karte pur";artwork.setAttribute("aria-pressed",String(clean));
      });
      artwork.setAttribute("aria-pressed","false");mapTools.append(artwork);
      const outside=node("div","atlas-outside","Stadtvorlage · dieser Bereich ist noch nicht illustriert");
      outside.hidden=true;stage.append(outside);window.RadarAtlas.setScopeNotice(outside);
      window.__atlasReady=true;
    })().catch(error=>{loading=null;throw error;});
    return loading;
  }
