"use strict";
// Map is the interface. The existing app supplies filtering, ranking, cards and actions.
(() => {
  const $ = selector => document.querySelector(selector);
  const node = (tag, cls, text) => {
    const el = document.createElement(tag); if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text; return el;
  };
  const button = (text, cls, action) => {
    const el = node("button", cls, text); el.type = "button";
    if (action) el.addEventListener("click", action); return el;
  };
  const shell = $(".shell"), stage = $("#selection"), mapPanel = $("#map-panel");
  const masthead = $(".masthead"), nav = $(".view-nav"), topics = $("#topic-filters");
  const info = node("dialog", "prototype-info"); info.id = "prototype-info";
  info.setAttribute("aria-labelledby", "prototype-info-title");
  const infoHead = node("div", "sheet-head");
  const infoTitle = node("h2", "", "Dein Radar"); infoTitle.id = "prototype-info-title";
  infoHead.append(infoTitle, button("Schließen", "sheet-close", () => info.close())); info.append(infoHead);
  const infoBody = node("div", "sheet-body"); info.append(infoBody);
  const filters = node("dialog", "prototype-filters"); filters.id = "prototype-filters";
  filters.setAttribute("aria-labelledby", "prototype-filter-title");
  const filterHead = node("div", "sheet-head");
  const filterTitle = node("h2", "", "Auswahl eingrenzen"); filterTitle.id = "prototype-filter-title";
  filterHead.append(filterTitle, button("Fertig", "sheet-close", () => filters.close())); filters.append(filterHead);
  const filterBody = node("div", "sheet-body"); filters.append(filterBody);
  const details = node("dialog", "prototype-detail"); details.id = "prototype-detail";
  details.setAttribute("aria-labelledby", "prototype-detail-title");
  const detailHead = node("div", "sheet-head");
  const detailTitle = node("h2"); detailTitle.id = "prototype-detail-title";
  const back = button("Zurück", "sheet-back", () => showList(true));
  detailHead.append(back, detailTitle, button("Schließen", "sheet-close", () => details.close())); details.append(detailHead);
  const detailBody = node("div", "sheet-body"); details.append(detailBody);
  let focusBack = null, panel = null;
  details.addEventListener("close", () => {
    if (details.open) return;
    clearPreview();
    detailBody.replaceChildren();
    panel = null;
    if (focusBack?.isConnected) focusBack.focus({preventScroll:true});
    else $("#event-map").focus({preventScroll:true});
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && details.open && !$("#calendar-dialog").open && !info.open && !filters.open) details.close();
  });
  for (const dialog of [info, filters]) dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
  });
  // Reuse original controls rather than approximating their behavior.
  infoBody.append($(".intro"), $(".section-heading"), $("#personal-note"), $("#topic-status"), $(".content-grid > aside"), $("footer"));
  const preview = $("#event-preview");
  if (preview) {
    preview.open=false;
    infoBody.querySelector("#topic-status").after(preview);
  }
  filterBody.append($(".filter-row"), $(".map-saved-filter"));
  const occasionPanel = $("#occasion-panel"), occasions = $("#occasion-buttons");
  infoBody.prepend(occasionPanel);
  infoBody.prepend($("#data-notice"));
  const mapSummary = $("#map-summary"); infoBody.append(mapSummary);
  const mapNote = $(".map-note");
  mapNote.replaceChildren(document.createTextNode("Illustrationsprototyp · Lage vereinfacht. Die Kiesel zeigen Orte, keine bestätigten Eingänge. Ortsdaten: © OpenStreetMap-Mitwirkende. "));
  const credit = node("a", "", "Ortsdaten ansehen"); credit.href = "https://www.openstreetmap.org/copyright"; credit.target = "_blank"; credit.rel = "noopener noreferrer"; mapNote.append(credit);
  infoBody.append(mapNote, $("#map-missing"));
  const hiddenControls = node("div", "prototype-engine");
  hiddenControls.append($(".display-options"), $("#all-results"), $("#selection-footnote"));
  const originalLink = node("a", "prototype-original", "Zur Listenansicht ↗"); originalLink.href = "/original/";
  infoBody.append(originalLink, node("p", "prototype-local-note", "Lokaler Designprototyp. Diese Browseradresse hat ihre eigene Merkliste; die veröffentlichte App bleibt unverändert."));
  const header = node("header", "prototype-header");
  masthead.append(nav);
  $(".brand").href = "/";
  $(".skip-link").href = "/#selection";
  $(".skip-link").addEventListener("click", event => {
    event.preventDefault(); $("#event-map").focus({preventScroll:true});
  });
  const infoButton = button("Info", "prototype-header-button", () => info.showModal());
  masthead.append(infoButton);
  const filterRow = node("div", "prototype-filterbar");
  filterRow.append(topics, occasions, button("Filter", "prototype-filter-button", () => filters.showModal()));
  const tally = node("span", "prototype-tally", "Termine werden geladen …"); tally.setAttribute("role", "status"); filterRow.append(tally);
  header.append(masthead, filterRow);
  const events = $("#events"), personalStatus = $("#personal-status");
  const labels = node("div", "prototype-labels"); labels.setAttribute("aria-label", "Empfehlungen auf der Karte");
  const wires = document.createElementNS("http://www.w3.org/2000/svg", "svg"); wires.classList.add("prototype-wires"); wires.setAttribute("aria-hidden", "true");
  const mapTools = node("div", "prototype-map-tools");
  const home = button("Ausschnitt", "prototype-map-button", () => resetView());
  const all = button("Alle Orte", "prototype-map-button", showStartView);
  mapTools.append(home, all);
  const missingButton = button("", "prototype-missing", () => openEvents(state.candidates.filter(e => !RadarMap.locate(e)), "Termine ohne Kartenort", missingButton));
  const status = node("div", "prototype-state", "Karte wird geladen …"); status.setAttribute("role", "status");
  const smallNote = node("span", "prototype-corner-note", "Entwurf · Lage vereinfacht");
  const results = node("div", "atlas-results");
  const tips = button("", "prototype-map-button atlas-tips", () => openList("tips",tips));
  const showResults = button("", "prototype-map-button atlas-all", () => openList("all",showResults));
  for (const control of [tips, showResults]) control.setAttribute("aria-haspopup","dialog");
  results.append(tips,showResults);
  results.hidden=true;
  stage.replaceChildren(mapPanel, wires, labels, mapTools, missingButton, smallNote, status, events, personalStatus, results);
  stage.className = "prototype-viewport";
  shell.replaceChildren(header, stage, hiddenControls, info, filters, details);
  document.body.classList.add("prototype-map-app");
  $("#event-map").setAttribute("aria-label", "Stilisierte Münchenkarte mit Terminen. Mit Pfeiltasten verschieben, mit Plus und Minus zoomen.");
  $("#event-map").tabIndex = 0;

  // ATLAS_PRESENTATION
  const chronological = items => [...items].sort((a,b) => Date.parse(a.start)-Date.parse(b.start) || a.title.localeCompare(b.title,"de"));
  const mobile = matchMedia("(max-width:700px)");
  const motifs={
    jazz:'<path d="M9 17V5l11-2v12M9 9l11-2"/><ellipse cx="6" cy="17.5" rx="3" ry="2.5"/><ellipse cx="17" cy="15.5" rx="3" ry="2.5"/>',
    market:'<path d="M4 13v8h16v-8M2 10l3-6h14l3 6M2 10q0 5 5 1 2.5 4 5 0 2.5 4 5 0 5 4 5-1ZM7 10l2-6m3 6V4m5 6-2-6m-7 17v-6h5v6"/>',
    art:'<path d="M2 9l10-6 10 6H2Zm2 11h16M2 22h20m-16-5v-6m4 6v-6m4 6v-6m4 6v-6"/>',
    tent:'<path d="M12 7V2l5 1.5-5 1.5M2 14q7-2 10-7 3 5 10 7H2Zm2 0v7h16v-7m-12 7 4-7 4 7"/>',
    tram:'<rect x="5" y="5" width="14" height="14" rx="3"/><path d="M5 13h14M5 22l3-3m11 3-3-3M9 5l3-3 3 3m-3 0v8M9 16h.1m5.9 0h.1"/>',
    heart:'<path d="M12 21C9.2 18.5 2 14 2 8.5c0-5.8 7.3-7.5 10-2.7C14.7 1 22 2.7 22 8.5 22 14 14.8 18.5 12 21Z"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6.5V12l4 2.5"/>',
    place:'<path d="M12 22S4.5 14.5 4.5 9.5a7.5 7.5 0 1 1 15 0C19.5 14.5 12 22 12 22Z"/><circle cx="12" cy="9.5" r="2.7"/>',
    close:'<path d="m6 6 12 12M6 18 18 6"/>',
    arrow:'<path d="M3 12h17m-7-7 7 7-7 7"/>',
    star:'<path d="m12 2 3 6.5 7 .9-5.2 5 1.3 7-6.1-3.5-6.1 3.5 1.3-7-5.2-5 7-.9Z"/>',
    science:'<circle cx="12" cy="12" r="2"/><ellipse cx="12" cy="12" rx="5" ry="11" transform="rotate(45 12 12)"/><ellipse cx="12" cy="12" rx="5" ry="11" transform="rotate(-45 12 12)"/>'
  };
  function icon(name,size=18) {
    const svg=document.createElementNS(wires.namespaceURI,"svg");
    svg.setAttribute("viewBox","0 0 24 24");
    svg.setAttribute("width",size); svg.setAttribute("height",size);
    svg.setAttribute("aria-hidden","true"); svg.classList.add("atlas-icon");
    svg.innerHTML=motifs[name]; // Only the fixed paths above, never event data.
    return svg;
  }
  function motif(item) {
    if(/christkindltram/i.test(item.title)) return "tram";
    if(/konzert/i.test(item.title)) return "jazz";
    return ({concert:"jazz",music:"jazz",festival:"tent",street_festival:"tent",market:"market",
      exhibition:"art",museum:"art",culture:"art",science:"science"})[item.category] || "star";
  }
  function markerIcon(count,tip,isCluster=false) {
    const face=node("span","marker-face");
    if(tip) face.append(icon(motif(tip),22));
    if(!tip || count>1) face.append(node("span","marker-count",count));
    const base=isCluster?"isar-cluster":"isar-pebble";
    return L.divIcon({html:face,className:base+(tip?" isar-recommended":""),iconSize:[44,44],iconAnchor:[22,22]});
  }
  function fact(symbol,value) {
    const row=node("span","atlas-fact");
    row.append(icon(symbol,17),node("span",symbol==="clock"?"fact-time":"",value));
    return row;
  }
  function cardHeading(card,item) {
    card.dataset.motif=motif(item);
    const top=node("div","atlas-category");
    const category=card.dataset.motif==="jazz" && /konzert/i.test(item.title) ? "Konzert" : state.category(item);
    top.append(icon(card.dataset.motif,21),node("span","",category),node("i"));
    return top;
  }
  function termCard(item,place,compact) {
    const card=node("article","atlas-card"+(compact?"":" prototype-label"));
    card.dataset.eventId=item.id;
    const top=cardHeading(card,item);
    const save=state.createSave(item);
    save.className="atlas-save";
    save.replaceChildren(icon("heart",compact?18:21));
    const title=node("h3","",item.title);
    const location=item.location_name || place?.name || "Ort offen";
    const when=state.when(item).replace(/^Läuft bis (.+) · Zeiten beim Veranstalter$/, "Bis $1");
    card.append(top,title,fact("place",location),fact("clock",when));
    if(!place) card.append(node("small","atlas-unmapped","Ohne Kartenpunkt"));
    if(compact) {
      const close=button("","sheet-close",()=>details.close());
      close.setAttribute("aria-label","Schließen"); close.append(icon("close",23));
      if(panel.items.length>1) top.append(button("Alle "+panel.items.length,"atlas-more",()=>showList(true)));
      top.append(close);
      save.append(node("span","save-add","Merken"),node("span","save-remove","Gemerkt"));
      const more=button("Details","atlas-details",()=>showEvent(item));
      more.append(icon("arrow"));
      const actions=node("div","atlas-actions");
      actions.append(save,more);card.append(actions);
      if(state.ended(item)) card.prepend(node("p","atlas-ended","Bereits beendet"));
    } else {
      const open=button("","atlas-open",()=>openRecommendation(item,place,open));
      open.append(node("span","",item.title));
      open.setAttribute("aria-haspopup","dialog");
      title.replaceChildren(open);
      top.append(save);
      card.title=item.title+" · "+location+" · "+state.when(item);
    }
    return card;
  }
  function openRecommendation(item,place,trigger) {
    const items=place?state.candidates.filter(e=>RadarMap.locate(e)?.id===place.id):[item];
    focusBack=trigger;
    panel={kind:"place",items:chronological(items),title:place?.name || item.location_name || "Veranstaltung"};
    showEvent(item);
  }
  function showPreview(item,place) {
    panel.current=item.id;
    details.classList.add("atlas-preview");
    detailTitle.textContent=item.title;
    detailBody.replaceChildren(termCard(item,place,true));
    if(!details.open) details.show();
    details.scrollTop=0;
    detailBody.querySelector(".sheet-close").focus({preventScroll:true});
  }
  function clearPreview() {
    details.classList.remove("atlas-preview");
    const active=$(".isar-selected");
    if(active) {
      active.classList.remove("isar-selected");
      active.querySelector(".marker-selection")?.remove();
    }
  }
  function displayPanel(title,content,isDetail) {
    clearPreview();
    detailTitle.textContent=title;
    back.hidden=!isDetail || panel.items.length<2 && panel.kind==="place";
    detailBody.replaceChildren(content);
    if (!details.open) details.show();
    details.scrollTop=0;
    (back.hidden ? details.querySelector(".sheet-close") : back).focus({preventScroll:true});
  }
  function showEvent(item) {
    panel.current=item.id;
    const place=RadarMap.locate(item);
    const card=state.createCard(item);
    card.classList.add("atlas-card");
    card.querySelector(".card-top").replaceWith(cardHeading(card,item));
    if(state.ended(item)) card.prepend(node("p","atlas-ended","Bereits beendet"));
    if (panel.kind==="place" && panel.items.length>1) {
      back.textContent=`Alle ${panel.items.length}`;
    } else back.textContent="Zurück";
    displayPanel(place?.name || item.location_name || "Veranstaltung",card,true);
  }
  function showList(restore=false) {
    if(panel.kind==="tips") panel.items=state.recommendations;
    if(panel.kind==="all") {
      panel.items=chronological(state.candidates);
      panel.title=`${state.heading} (${panel.items.length})`;
    }
    const previous=panel.current;
    panel.current=null;
    const list=node("div","atlas-list");
    let active;
    for (const item of panel.items) {
      const row=button("","atlas-row",()=>{
        panel.scroll=details.scrollTop;
        showEvent(item);
      });
      row.dataset.eventId=item.id;
      const ended=state.ended(item);
      row.append(node("small",ended?"atlas-ended":"",(ended?"Beendet · ":"")+state.when(item)),
        node("strong","",item.title),node("span","",item.location_name || item.source_name));
      if (item.id===previous) active=row;
      list.append(row);
    }
    if (!panel.items.length) list.append(node("p","","Keine Termine für diese Auswahl."));
    displayPanel(panel.title,list,false);
    if(restore) {
      details.scrollTop=panel.scroll || 0;
      active?.focus({preventScroll:true});
    }
  }
  function openList(kind,trigger) {
    focusBack=trigger;
    panel={kind,title:"Deine Tipps"};
    showList();
  }
  function openEvents(items,title,trigger) {
    if(!items.length) return;
    focusBack=trigger;
    panel={kind:"place",items:chronological(items),title};
    if(items.length===1) showEvent(items[0]);
    else showList();
  }
  function openGroup(group,trigger,tip) {
    clearPreview();
    focusBack=trigger;
    panel={kind:"place",items:chronological(group.events),title:group.place.name};
    const item=tip || panel.items.find(e=>!state.ended(e)) || panel.items[0];
    if(!mobile.matches) {showEvent(item);return;}
    showPreview(item,group.place);
    if(trigger) {
      trigger.classList.add("isar-selected");
      const selected=icon(motif(item),28);
      selected.classList.add("marker-selection");
      trigger.append(selected);
    }
    exposeMarker(position(group.place));
  }
  function exposeMarker(anchor) {
    const free=details.getBoundingClientRect().top-stage.getBoundingClientRect().top;
    const targetY=Math.max(58,(free+54)/2);
    const expose=()=>{
      const p=map.latLngToContainerPoint(anchor);
      if(p.y>free-28 || p.y<75 || p.x<26 || p.x>map.getSize().x-65) {
        map.panBy([p.x-map.getSize().x/2,p.y-targetY],{animate:false});
      }
    };
    expose();
    // At overview scale the world bounds can prevent panning above the sheet.
    if(map.latLngToContainerPoint(anchor).y>free-28 && map.getZoom()<map.getMaxZoom()) {
      map.setView(anchor,Math.max(map.getZoom()+1,map.getMinZoom()+3),{animate:false});
      expose();
    }
  }
  function buildLabels() {
    labels.replaceChildren(); labelItems=[];
    if(!state || mobile.matches) return;
    const source=state.view==="saved" ? state.candidates.slice(0,5) : state.recommendations;
    for(const item of source) {
      const place=RadarMap.locate(item);
      const el=termCard(item,place,false);
      el.dataset.place=place?.id || "missing";
      for(const type of ["pointerenter","pointerleave","focusin","focusout"]) el.addEventListener(type,layoutSoon);
      labels.append(el);
      labelItems.push({el,place});
    }
    layoutSoon();
  }
  function showStartView() {
    if(!map) return;
    const points=labelItems.filter(item=>item.place).map(item=>position(item.place));
    const size=map.getSize();
    if(mobile.matches || !points.length || size.y<390) {
      window.RadarAtlas.initialView();
      return;
    }
    // Hidden cards have zero offsetWidth after panning or switching to "Karte pur".
    const cardWidth=Math.round(parseFloat(getComputedStyle(labelItems[0].el).width));
    const inset=cardWidth+size.x*.022+42;
    map.fitBounds(points,{padding:[inset,90],maxZoom:-1,animate:false});
  }
  function layoutSoon() {
    if(!frame) frame=requestAnimationFrame(()=>{frame=0;layout();});
  }
  function layout() {
    if(!map) return;
    wires.replaceChildren();
    window.RadarAtlas.sync();
    if(mobile.matches || stage.classList.contains("atlas-artwork-only")) return;
    const {x:width,y:height}=map.getSize();
    L.DomUtil.setPosition(wires,map.containerPointToLayerPoint([0,0]));
    wires.setAttribute("width",width); wires.setAttribute("height",height);
    const visible=[];
    for(const mark of stage.querySelectorAll(".isar-highlight")) mark.classList.remove("isar-highlight");
    for(const entry of labelItems) {
      const {place,el}=entry;
      const marker=place && markers.get(place.id);
      const parent=marker && cluster.getVisibleParent(marker);
      const point=place && map.latLngToContainerPoint(parent?.getLatLng() || position(place));
      el.hidden=Boolean(point && (point.x<0 || point.y<0 || point.x>width || point.y>height));
      if(!el.hidden) visible.push({...entry,point,parent});
    }
    // Sort by longitude first, then north to south within each column.
    visible.sort((a,b)=>(a.point?.x ?? width)-(b.point?.x ?? width));
    let split=Math.ceil(visible.length/2);
    // Keep tips for one venue together when there is room below the zoom controls.
    if(visible.length%2 && visible[split-1].point?.x>width/2) {
      const needed=visible.slice(split-1).reduce((sum,item)=>sum+item.el.offsetHeight+10,-10);
      if(needed<=height-255) split--;
    }
    const edge=Math.round(width*.022);
    for(const [side,items] of [visible.slice(0,split),visible.slice(split)].entries()) {
      if(!items.length) continue;
      items.sort((a,b)=>(a.point?.y ?? height)-(b.point?.y ?? height));
      const top=side?165:12, space=height-90-top;
      let used=0;
      const column=[];
      for(const item of items) {
        const h=item.el.offsetHeight;
        if(used+h>space) {item.el.hidden=true;continue;}
        column.push({...item,h});
        used+=h+10;
      }
      const gap=(space-used+10)/(column.length+1);
      let y=top+gap;
      for(const {el,point,h,parent} of column) {
        const w=el.offsetWidth, x=side?width-edge-w:edge;
        el.style.left=x+"px"; el.style.top=y+"px";
        const sx=side?x:x+w, sy=y+h/2;
        y+=h+10+gap;
        el.dataset.edge=side?"right":"left";
        const connected=point && (side?point.x<sx-15:point.x>sx+15);
        el.classList.toggle("connected",Boolean(connected));
        if(!connected) continue;
        const active=el.matches(":hover,:focus-within");
        if(active) parent?.getElement()?.classList.add("isar-highlight");
        const dx=point.x-sx;
        const d=`M${sx} ${sy} C${sx+dx*.38} ${sy} ${point.x-dx*.29} ${point.y} ${point.x} ${point.y}`;
        for(const cls of ["prototype-wire-halo","prototype-wire"]) {
          const line=document.createElementNS(wires.namespaceURI,"path");
          line.setAttribute("d",d);line.setAttribute("class",cls);
          if(active) line.classList.add("active");
          wires.append(line);
        }
      }
    }
  }
  mobile.addEventListener("change",()=>{
    if(details.classList.contains("atlas-preview")) details.close();
    buildLabels();
  });
  window.addEventListener("radar:selection",event => {
    const previous=state;
    state=event.detail; window.__isarSelection=state;
    if(details.open && panel) {
      const changed=["view","topic","filter","savedOnly"].some(key=>previous[key]!==state[key]);
      const ids=new Set(state.candidates.map(item=>item.id));
      if(changed || (panel.current && !ids.has(panel.current))) details.close();
      else if(panel.current) {
        const event=state.candidates.find(item=>item.id===panel.current);
        if(state.ended(event) && !detailBody.querySelector(".atlas-ended")) {
          detailBody.querySelector(".event-card,.atlas-card").prepend(node("p","atlas-ended","Bereits beendet"));
        }
        if(previous.today!==state.today) detailBody.querySelector(".fact-time").textContent=state.when(event);
      } else {
        const items=panel.kind==="tips" ? state.recommendations : panel.kind==="all" ?
          chronological(state.candidates) : panel.items.filter(item=>ids.has(item.id));
        if (items.length!==panel.items.length || items.some((item,i)=>item.id!==panel.items[i].id) ||
            items.some(item=>state.ended(item)!==previous.ended(item)) || previous.today!==state.today) {
          panel.scroll=details.scrollTop;
          panel.current=document.activeElement?.dataset.eventId;
          panel.items=items;
          showList(true);
        }
      }
    }
    const count=state.recommendations.length, total=state.candidates.length;
    tips.textContent=`${count} ${count===1?"Tipp":"Tipps"}`;
    tips.hidden=!count || state.view==="saved";
    showResults.textContent=total===1?"1 Termin":`Alle ${total} Termine`;
    results.hidden=!total;
    const missing=state.candidates.filter(item => !RadarMap.locate(item));
    missingButton.textContent=`${missing.length} ohne Kartenort`; missingButton.hidden=!missing.length;
    tally.textContent=`${state.recommendations.length} Empfehlungen · ${state.candidates.length} gefunden`;
    status.hidden=state.candidates.length>0;
    status.textContent=state.candidates.length ? "" : state.view==="saved" ? "Noch keine gemerkten Termine für diese Auswahl." : "Keine passenden Termine. Ändere den Zeitraum oder die Filter.";
    if(!previous || previous.today!==state.today) buildLabels();
  });
  RadarMap.show = async (items, popup, key) => {
    const version=++renderVersion;
    try {await initialize();} catch(error) {
      status.hidden=false; status.replaceChildren(node("p","", "Karte konnte nicht geladen werden."),button("Erneut versuchen","prototype-map-button",()=>$("[data-display=map]").click()));
      throw error;
    }
    if(version!==renderVersion) return null;
    cluster.clearLayers(); markers=new Map();
    const groups=new Map(), missing=[];
    for(const event of items) {
      const place=RadarMap.locate(event); if(!place) {missing.push(event);continue;}
      if(!groups.has(place.id)) groups.set(place.id,{place,events:[]}); groups.get(place.id).events.push(event);
    }
    const recommended=state?.recommendations || [];
    for(const group of groups.values()) {
      const tip=recommended.find(item=>group.events.includes(item));
      const marker=L.marker(position(group.place),{eventCount:group.events.length,tip,
        title:`${group.place.name}: ${group.events.length} ${group.events.length===1?"Termin":"Termine"}`,
        alt:group.place.name,icon:markerIcon(group.events.length,tip)});
      marker.on("click",()=>openGroup(group,marker.getElement(),tip));
      cluster.addLayer(marker);
      markers.set(group.place.id,marker);
    }
    buildLabels();
    if(!viewKey && !mobile.matches) showStartView();
    viewKey=key;
    const target=$("#event-map"); target.dataset.eventCount=items.length-missing.length; target.dataset.placeCount=groups.size;target.setAttribute("aria-busy","false");
    window.__isarMap=map;
    return {mapped:items.length-missing.length,places:groups.size,missing};
  };
  // The shared occasion handler resets filters and selects all matches first.
  document.addEventListener("click",event => {
    const trigger=event.target.closest("[data-occasion-id]");
    if(trigger) {
      $("[data-display=map]").click();
      openList("all",trigger);
    }
  });
  new MutationObserver(() => {
    if(events.getAttribute("aria-busy")==="false" && events.querySelector(".empty-state")) status.hidden=true;
  }).observe(events,{childList:true,attributes:true,attributeFilter:["aria-busy"]});
  $("[data-display=map]").click();
})();
