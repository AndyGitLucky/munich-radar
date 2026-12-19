"use strict";
(() => {
  const $ = (selector) => document.querySelector(selector);
  // WebKit can mark dialog autofocus and restored focus as keyboard-visible
  // even when a pointer opened the panel. Keep focus in place for navigation.
  document.addEventListener("pointerdown", () => document.body.classList.add("pointer-input"), true);
  document.addEventListener("keydown", event => {
    if (!event.metaKey && !event.altKey && !event.ctrlKey) document.body.classList.remove("pointer-input");
  }, true);
  const labels = {festival:"Festival",street_festival:"Straßenfest",museum:"Museum & Kultur",exhibition:"Ausstellung",science:"Wissenschaft",technology:"Technik",family:"Familie",children:"Kinder",market:"Markt",flea_market:"Flohmarkt",culture:"Kultur",concert:"Musik & Konzert",theatre:"Theater",food:"Essen & Trinken",seasonal:"Saisonales",outdoor:"Draußen",city_event:"Stadtleben",public_event:"Öffentliches Programm",other:"Entdecken"};
  const titles = {today:"Heute auf dem Radar",tomorrow:"Das bringt der morgige Tag",weekend:"Dein Wochenende in München",upcoming:"Freu dich auf München",new:"Frisch im Radar",saved:"Meine Termine"};
  const zone = "Europe/Berlin";
  let events = [], metadata = null, view = "today", filter = "all", display = "list", calendarEvent = null;
  let mapRenderKey = "", mapGeneration = 0, placesLoaded = true;
  let topic = "all", showAll = false;
  let occasions = [];
  const occasionFor = event => occasions.find(rule => RadarOccasions.matches(event,rule));
  const topicLabel = () => RadarTopics.labels[topic] || occasions.find(rule => `occasion:${rule.id}` === topic)?.label || "Aktueller Anlass";
  const matchesTopic = event => topic.startsWith("occasion:")
    ? occasions.some(rule => `occasion:${rule.id}` === topic && RadarOccasions.matches(event,rule))
    : RadarTopics.matches(event,topic);
  const personal = window.RadarPersonal;
  const fmt = (value, options) => new Intl.DateTimeFormat("de-DE", {timeZone:zone,...options}).format(new Date(value));
  const dayKey = (value) => {
    const parts = new Intl.DateTimeFormat("en-CA", {timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(value));
    const get = type => parts.find(p => p.type === type).value;
    return `${get("year")}-${get("month")}-${get("day")}`;
  };
  const shift = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86400000).toISOString().slice(0,10);
  const daysBetween = (a,b) => Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`))/86400000);
  const weekend = today => {
    const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
    const saturday = shift(today, weekday === 0 ? -1 : 6 - weekday);
    return [saturday, shift(saturday,1)];
  };
  function onDay(event, day) {
    if (!event.start) return false;
    const start = dayKey(event.start);
    let end = event.end ? dayKey(event.end) : start;
    if (event.end && event.end !== event.start && fmt(event.end,{hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}) === "00:00:00") end = shift(end,-1);
    return start <= day && day <= end;
  }
  function belongs(event, target, today, now) {
    if (event.status !== "scheduled" || !event.start) return false;
    if (dayKey(event.end || event.start) < today || dayKey(event.start) > shift(today,metadata.selection.horizon_days)) return false;
    if (target === "today") return onDay(event,today);
    if (target === "tomorrow") return onDay(event,shift(today,1));
    if (target === "weekend") return weekend(today).some(day => onDay(event,day));
    if (target === "upcoming") return dayKey(event.start) > today && dayKey(event.start) <= shift(today,metadata.selection.horizon_days);
    const age = now - new Date(event.discovered_at);
    return age >= 0 && age <= metadata.selection.new_hours*3600000;
  }
  function ended(event, now, today) {
    if (event.all_day || !event.end || Date.parse(event.end) === Date.parse(event.start)) {
      return dayKey(event.end || event.start) < today;
    }
    return Date.parse(event.end) <= now.getTime();
  }
  // Two feeds can list the same performance under different IDs. Resolve it
  // before ranking so the second listing doesn't consume a recommendation.
  function combineListings(items) {
    const groups = new Map();
    for (const item of items) {
      const start = Date.parse(item.start);
      if (!Number.isFinite(start) || item.status !== "scheduled") continue;
      const title = item.title.normalize("NFKC").trim().replace(/\s+/g," ").toLocaleLowerCase("de");
      const key = JSON.stringify([title,start,item.all_day]);
      if (!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(item);
    }
    const replacements = new Map();
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      const mapped = group.filter(item => RadarMap.locate(item));
      if (mapped.length !== 1) continue;
      const venue = mapped[0];
      // An unrecognised named venue may be a different performance.
      const matches = group.filter(item => {
        const name = item.location_name?.trim();
        return item === venue || (!item.address && (!name || /^(ort )?(noch )?(offen|unbekannt)$/i.test(name)));
      });
      const ends = new Set(matches.filter(item => item.end).map(item => Date.parse(item.end)));
      if (matches.length < 2 || ends.size > 1) continue;
      const preferred = matches.reduce((a,b) => a.relevance_score >= b.relevance_score ? a : b);
      // Keep an existing bookmark attached even if it came from the other feed.
      const saved = matches.find(item => personal.has(item.id));
      const fact = field => preferred[field] ?? matches.find(item => item[field] != null)?.[field] ?? null;
      const sources = new Map(matches.flatMap(item => item.sources).map(source => [source.url,source]));
      for (const item of matches) replacements.set(item,null);
      replacements.set(preferred,{
        ...preferred, id:saved?.id || venue.id, location_name:venue.location_name, address:venue.address,
        district:venue.district, end:fact("end"), sources:[...sources.values()],
        tags:[...new Set(matches.flatMap(item => item.tags))],
        is_free:fact("is_free"), family_friendly:fact("family_friendly"), description:fact("description")
      });
    }
    return items.map(item => replacements.has(item) ? replacements.get(item) : item).filter(Boolean);
  }
  function selected(candidates, now, today) {
    const sources = new Map(), series = new Map(), result = [];
    const ranked = candidates.filter(e => !ended(e,now,today)).sort((a,b) => b.relevance_score-a.relevance_score || a.start.localeCompare(b.start) || a.id.localeCompare(b.id));
    const priority = ranked.filter(occasionFor);
    const slots = Math.min(metadata.selection.occasion_slots ?? 2,metadata.selection.limit);
    const seen = new Set();
    for (const [event,reserved] of [...priority.map(e => [e,true]),...ranked.map(e => [e,false])]) {
      if (seen.has(event.id) || (reserved && result.length >= slots)) continue;
      const id = event.series_id || event.title.toLocaleLowerCase("de");
      if ((topic === "all" && !occasionFor(event) && event.relevance_score < metadata.selection.min_score) || (sources.get(event.source_name)||0) >= metadata.selection.max_per_source || (series.get(id)||0) >= metadata.selection.max_per_series) continue;
      result.push(event); sources.set(event.source_name,(sources.get(event.source_name)||0)+1); series.set(id,(series.get(id)||0)+1);
      seen.add(event.id);
      if (result.length >= metadata.selection.limit) break;
    }
    return result;
  }
  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function link(url, text, className="") {
    const node = element("a",className,text);
    try { const parsed = new URL(url); if (["https:","http:"].includes(parsed.protocol)) node.href = parsed.href; } catch { /* Invalid source links stay inert. */ }
    node.target = "_blank"; node.rel = "noopener noreferrer";
    return node;
  }
  function dateText(event, today) {
    if (!event.start) return "Termin noch offen";
    const start = dayKey(event.start), end = personal.lastDay(event);
    const time = value => fmt(value,{hour:"2-digit",minute:"2-digit"});
    const day = start === today ? "Heute" : start === shift(today,1) ? "Morgen" : fmt(event.start,{weekday:"short",day:"numeric",month:"short"});
    if (!event.all_day && event.end && start !== end && new Date(event.end) - new Date(event.start) <= 86400000) {
      return `${day} · ${time(event.start)}–${time(event.end)} Uhr (+1 Tag)`;
    }
    if (start !== end) {
      const lastDate = fmt(`${end}T12:00:00Z`,{day:"numeric",month:"short"});
      if (start < today) return `Läuft bis ${lastDate} · Zeiten beim Veranstalter`;
      return `${fmt(event.start,{day:"numeric",month:"short"})} – ${lastDate}`;
    }
    if (event.all_day) return `${day} · Zeiten beim Veranstalter`;
    return `${day} · ${time(event.start)}${event.end ? `–${time(event.end)}` : ""} Uhr`;
  }
  function card(event, index, today, highlight = true) {
    const featured = highlight && index === 0 && view !== "saved" && !showAll;
    const article = element("article",`event-card${featured ? " featured" : ""}`);
    const top = element("div","card-top");
    top.append(element("span","category",`${featured ? "IM FOKUS · " : ""}${labels[event.category] || "Entdecken"}`), element("span","card-index",String(index+1).padStart(2,"0")));
    const facts = element("div","event-facts");
    facts.append(element("span","fact-time",dateText(event,today)));
    if (event.location_name) facts.append(element("span","",event.location_name));
    facts.append(element("span","",event.is_free ? "Kostenlos" : event.price_text || "Preis beim Veranstalter"));
    article.append(top,element("h3","",event.title),facts);
    if (event.description) article.append(element("p","event-description",event.description));
    const why = element("div","why"), reasons = element("div","reasons");
    const occasion = occasionFor(event);
    if (occasion && view !== "saved") reasons.append(element("span","reason occasion-reason",`Aktueller Anlass: ${occasion.label}`));
    for (const reason of event.relevance_reasons.slice(0,occasion && view !== "saved" ? 3 : 4)) reasons.append(element("span","reason",reason));
    why.append(element("p","why-label","WARUM INTERESSANT"),reasons);
    const bottom = element("div","card-bottom"), sources = element("span","source-label");
    event.sources.forEach((source,i) => { if (i) sources.append(document.createTextNode(" · ")); sources.append(link(source.url,source.name)); });
    const more = link(event.source_url,"Mehr erfahren", "event-link"); more.append(element("span","","↗"));
    more.setAttribute("aria-label",`Mehr erfahren: ${event.title} (externe Quelle)`);
    bottom.append(sources,more); article.append(why,bottom);
    article.append(actions(event));
    if (event.stale) article.append(element("p","stale-label","Quelle derzeit nicht erreichbar · Termin bitte bestätigen"));
    if (view === "saved" && !events.some(e => e.id === event.id)) article.append(element("p","stale-label","Nicht im aktuellen Datenstand. Gespeicherter Termin – Angaben bitte beim Veranstalter prüfen."));
    return article;
  }
  let noticeTimer;
  function announce(message) {
    const status = $("#personal-status");
    clearTimeout(noticeTimer);
    status.textContent = personal.issue() || message;
    if (display === "map" && !personal.issue()) {
      noticeTimer = setTimeout(() => { status.textContent = ""; }, 4500);
    }
  }
  function updateSavedButtons() {
    $("#saved-count").textContent = personal.all().length;
    document.querySelectorAll("[data-save-id]").forEach(button => {
      const marked = personal.has(button.dataset.saveId);
      if (!button.classList.contains("atlas-save")) button.textContent = marked ? "✓ Gemerkt" : "+ Merken";
      button.setAttribute("aria-pressed",String(marked));
    });
  }
  function exportCalendar(event) {
    const start = dayKey(event.start), end = personal.lastDay(event);
    if (start !== end && (event.all_day || new Date(event.end) - new Date(event.start) > 86400000)) {
      calendarEvent = event;
      $("#calendar-event-title").textContent = event.title;
      const input = $("#calendar-day"), today = dayKey(new Date());
      input.min = start; input.max = end; input.value = today >= start && today <= end ? today : start;
      $("#calendar-dialog").showModal();
    } else {
      personal.download(event);
      announce("Kalenderdatei erstellt. Beim Öffnen in deinen Kalender übernehmen; Änderungen werden nicht automatisch aktualisiert.");
    }
  }
  function saveButton(event) {
    const save = element("button","action-button"); save.type = "button"; save.dataset.saveId = event.id;
    save.textContent = personal.has(event.id) ? "✓ Gemerkt" : "+ Merken";
    save.setAttribute("aria-pressed",String(personal.has(event.id)));
    save.setAttribute("aria-label",`Merken oder entfernen: ${event.title}`);
    save.addEventListener("click", () => {
      const marked = personal.toggle(event); updateSavedButtons();
      announce(marked ? "In deiner Merkliste gespeichert – nur in diesem Browser." : "Aus deiner Merkliste entfernt. Bereits importierte Kalendereinträge bleiben erhalten.");
      if (view === "saved" || $("#map-saved-only").checked) {mapRenderKey = ""; render();}
    });
    return save;
  }
  function actions(event) {
    const container = element("div","event-actions");
    const save = saveButton(event);
    const calendar = element("button","action-button","In Kalender übernehmen"); calendar.type = "button";
    calendar.dataset.calendarId = event.id;
    calendar.setAttribute("aria-label",`In Kalender übernehmen: ${event.title}`);
    calendar.addEventListener("click", () => exportCalendar(event));
    container.append(save,calendar);
    const place = RadarMap.locate(event);
    const gpx = element("button","action-button",place ? "GPX Export" : "GPX · Ort fehlt");
    gpx.type = "button"; gpx.dataset.gpxId = event.id; gpx.disabled = !place;
    gpx.setAttribute("aria-label",place ? `GPX Export: ${event.title}` : `GPX Export nicht verfügbar: kein bestätigter Kartenort für ${event.title}`);
    gpx.title = place ? "Veranstaltungsort als Wegpunkt herunterladen; kein bestätigter Eingang" : "Für diesen Termin fehlen geprüfte Koordinaten.";
    gpx.addEventListener("click", () => {
      personal.downloadGpx(event,place);
      announce("GPX-Datei erstellt. Enthält den Veranstaltungsort als Wegpunkt, keine Route. Eingang oder Treffpunkt bitte beim Veranstalter prüfen.");
    });
    container.append(gpx);
    const destination = RadarMap.directions(event);
    if (destination) {
      const route = link(destination.url,destination.approximate ? "Ort prüfen ↗" : "Anfahrt ↗","action-button");
      route.setAttribute("aria-label",`${destination.approximate ? "Ort prüfen" : "Anfahrt"} mit Google Maps: ${event.title}`);
      container.append(route);
      if (destination.approximate) container.append(element("span","route-note","Nur das Gelände ist bekannt. Treffpunkt oder Eingang bitte beim Veranstalter prüfen."));
    }
    return container;
  }
  function mapEvent(event) {
    const node = element("article","map-event");
    node.append(element("h4","",event.title),element("p","",dateText(event,dayKey(new Date()))));
    if (event.location_name) node.append(element("p","",event.location_name));
    node.append(actions(event),link(event.source_url,"Beim Veranstalter ansehen ↗"));
    return node;
  }
  function mapPopup(place,items) {
    const node = element("div","map-popup");
    node.append(element("h3","",place.name));
    if (place.approximate) node.append(element("p","","Gelände / ungefährer Bereich; genauen Treffpunkt beim Veranstalter prüfen."));
    items.sort((a,b) => a.start.localeCompare(b.start)).forEach(event => node.append(mapEvent(event)));
    return node;
  }
  async function renderMap(candidates,recommendations) {
    const key = JSON.stringify([view,filter,topic,$("#map-saved-only").checked,candidates.map(e => [e.id,personal.has(e.id)]),recommendations.map(e=>e.id)]);
    if (key === mapRenderKey) return;
    mapRenderKey = key;
    const generation = ++mapGeneration;
    $("#event-map").setAttribute("aria-busy","true");
    $("#map-summary").textContent = "Veranstaltungsorte werden geladen …";
    const missing = candidates.filter(e => !RadarMap.locate(e));
    $("#map-missing").hidden = missing.length === 0;
    $("#map-missing-title").textContent = `${missing.length} ${missing.length === 1 ? "Termin ohne eindeutigen Kartenort" : "Termine ohne eindeutigen Kartenort"}`;
    $("#map-missing-events").replaceChildren(...missing.map(mapEvent));
    try {
      const result = await RadarMap.show(candidates,mapPopup,`${view}:${filter}:${topic}:${$("#map-saved-only").checked}`);
      if (!result || generation !== mapGeneration) return;
      $("#map-summary").textContent = candidates.length
        ? `${result.mapped} von ${candidates.length} Terminen an ${result.places} Orten auf der Karte.${placesLoaded ? "" : " Ortsdaten konnten nicht geladen werden."}`
        : "Keine Termine für diese Auswahl. Ändere den Zeitraum oder die Filter.";
    } catch {
      if (generation !== mapGeneration) return;
      $("#event-map").setAttribute("aria-busy","false");
      const retry = element("button","action-button","Karte erneut laden"); retry.type = "button";
      retry.addEventListener("click", () => {mapRenderKey = ""; render();});
      $("#map-summary").replaceChildren(document.createTextNode("Karte konnte nicht geladen werden. Die Liste und deine Merkliste funktionieren weiterhin. "),retry);
    }
  }
  function renderOccasions(today, now) {
    occasions = RadarOccasions.active(metadata.occasions || [],events,today,onDay);
    if (topic.startsWith("occasion:") && !occasions.some(rule => `occasion:${rule.id}` === topic)) {
      topic = "all"; showAll = false;
    }
    document.body.classList.toggle("has-occasion",occasions.length > 0);
    $("#occasion-panel").hidden = !occasions.length;
    if (occasions.length) {
      const first = occasions[0];
      $("#occasion-panel").dataset.occasion = first.id;
      $("#occasion-title").textContent = first.headline;
      $("#occasion-description").textContent = first.description;
      const buttons = $("#occasion-buttons");
      // Keep the focused button in place across minute updates and filter changes.
      if (buttons.dataset.rules !== occasions.map(rule => rule.id).join(",")) {
        buttons.replaceChildren(...occasions.map(rule => {
          const button = element("button","occasion-button");
          button.type = "button"; button.dataset.occasionId = rule.id;
          button.setAttribute("aria-controls","selection");
          button.addEventListener("click",() => openOccasion(rule.id));
          return button;
        }));
        buttons.dataset.rules = occasions.map(rule => rule.id).join(",");
      }
      for (const button of buttons.children) {
        const rule = occasions.find(rule => rule.id === button.dataset.occasionId);
        const count = events.filter(event => belongs(event,"today",today,now) && RadarOccasions.matches(event,rule)).length;
        button.textContent = `${rule.label} · ${count} ${count === 1 ? "Termin heute" : "Termine heute"} ↓`;
        button.setAttribute("aria-label",`Alle ${count} ${rule.label}-Termine für heute anzeigen`);
        button.classList.toggle("active",topic === `occasion:${rule.id}` && view === "today" && showAll && filter === "all" && display === "list");
      }
      const slots = Math.min(metadata.selection.occasion_slots ?? 2,metadata.selection.limit);
      const hasEvents = events.some(event => belongs(event,"today",today,now) && occasionFor(event));
      $("#occasion-note").textContent = `${hasEvents ? `Bis zu ${slots} Empfehlungen zum aktuellen Anlass zuerst. Danach zählen deine Interessen.` : "Heute sind noch keine passenden Termine in unseren Quellen erfasst."} Deine Filter gelten weiterhin.`;
    }
    document.querySelectorAll("[data-topic]").forEach(button => {
      const active = button.dataset.topic === topic;
      button.classList.toggle("active",active); button.setAttribute("aria-pressed",String(active));
    });
  }
  function renderInterests() {
    const interests = metadata.interests || [];
    $("#interest-panel").hidden = !interests.length;
    const max = Math.max(1,...interests.map(interest => interest.points));
    $("#interest-bars").replaceChildren(...[...interests].sort((a,b) => b.points-a.points).map(interest => {
      const row = element("li","interest-row");
      const text = element("div","interest-label");
      text.append(element("span","",interest.label),element("span","",`+${interest.points.toLocaleString("de-DE")} Pkt.`));
      const track = element("div","interest-track"), bar = element("span");
      track.setAttribute("aria-hidden","true"); bar.style.width = `${Math.max(0,interest.points/max*100)}%`;
      track.append(bar); row.append(text,track); return row;
    }));
  }
  function render() {
    if (!metadata) return;
    const now = new Date(), today = dayKey(now);
    renderOccasions(today,now);
    syncSelectionControls();
    $("#today-date").textContent = `MÜNCHEN · ${fmt(now,{weekday:"long",day:"numeric",month:"long",year:"numeric"})}`;
    const shortViews = {today:"Heute",tomorrow:"Morgen",weekend:"Wochenende",upcoming:"Demnächst",new:"Neu entdeckt",saved:"Merkliste"};
    $("#selection-title").textContent = topic.startsWith("occasion:") ? `${topicLabel()} · ${shortViews[view]}` : titles[view];
    const sat = weekend(today)[0];
    const dates = {today:fmt(now,{weekday:"long",day:"numeric",month:"long"}),tomorrow:fmt(`${shift(today,1)}T12:00:00Z`,{weekday:"long",day:"numeric",month:"long"}),weekend:`${fmt(`${sat}T12:00:00Z`,{day:"numeric",month:"short"})} – ${fmt(`${shift(sat,1)}T12:00:00Z`,{day:"numeric",month:"short"})}`,upcoming:`DIE NÄCHSTEN ${metadata.selection.horizon_days} TAGE`,new:`IN DEN LETZTEN ${metadata.selection.new_hours} STUNDEN ENTDECKT`,saved:"DEINE PERSÖNLICHE MERKLISTE"};
    $("#view-date").textContent = dates[view];
    const pool = view === "saved" ? personal.all() : events.filter(e => belongs(e,view,today,now));
    let candidates = pool.filter(e => matchesTopic(e) && (filter !== "free" || e.is_free === true) && (filter !== "family" || e.family_friendly === true));
    if (display === "map" && $("#map-saved-only").checked) candidates = candidates.filter(e => personal.has(e.id));
    const recommendations = selected(candidates, now, today);
    const chosen = view === "saved" || showAll ? [...candidates].sort((a,b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title,"de")) : recommendations;
    if (display === "map") {
      window.dispatchEvent(new CustomEvent("radar:selection", {detail:{
        candidates, recommendations, chosen, view, filter, topic, today,
        savedOnly:$("#map-saved-only").checked, heading:$("#selection-title").textContent,
        createSave:saveButton, category:event=>labels[event.category] || "Entdecken",
        createCard:(event,index=0)=>card(event,index,today,false),
        when:event=>dateText(event,today), ended:event=>ended(event,now,today)
      }}));
    }
    const container = $("#events"); container.replaceChildren(); container.setAttribute("aria-busy","false");
    const count = display === "map" ? candidates.length : chosen.length;
    $("#selection-count").textContent = `${count} ${display === "list" && view !== "saved" && !showAll ? count === 1 ? "Tipp" : "Tipps" : count === 1 ? "Termin" : "Termine"}`;
    $("#topic-status").hidden = topic === "all";
    $("#topic-status").textContent = `${topicLabel()} · ${candidates.length} passende Termine in dieser Auswahl. Themen werden aus Quellenangaben und Veranstaltungstiteln zugeordnet.`;
    $("#all-results").hidden = display !== "list" || view === "saved" || (!showAll && candidates.length <= recommendations.length);
    $("#all-results").textContent = showAll ? "Nur Empfehlungen anzeigen" : `Alle ${candidates.length} passenden Termine anzeigen`;
    $("#all-results").setAttribute("aria-expanded",String(showAll));
    container.hidden = display === "map";
    $("#map-panel").hidden = display !== "map";
    $("#personal-note").hidden = view !== "saved";
    $(".filter-note").textContent = display === "map" || view === "saved" || showAll ? "Alle passenden Termine" : "Nach Relevanz sortiert";
    if (display === "map") renderMap(candidates,recommendations);
    else chosen.forEach((e,i) => container.append(card(e,i,today)));
    if (!chosen.length && display === "list") {
      const empty = element("div","empty-state",topic !== "all" ? `Keine passenden ${topicLabel()}-Termine für diese Auswahl in unseren erfassten Quellen. Wähle einen anderen Zeitraum oder ein anderes Thema.` : view === "saved" && filter === "all" ? "Noch nichts gemerkt. Tippe bei einer Veranstaltung auf „Merken“, um hier deine persönliche Auswahl zu sammeln." : filter === "all" ? "Für diesen Zeitraum ist gerade kein passender Tipp in unseren Quellen. Schau bei „Demnächst“ oder direkt in die Kalender." : "Für diesen Filter gibt es gerade keine passenden Tipps. Unbekannte Preise und Zielgruppen zählen hier nicht als Treffer.");
      if (filter !== "all") {const reset = element("button","","Alle Tipps anzeigen"); reset.type="button"; reset.addEventListener("click",() => setFilter("all")); empty.append(reset);}
      container.append(empty);
    }
    $("#selection-footnote").hidden = !chosen.length || display === "map" || view === "saved" || showAll;
    updateSavedButtons();
    if (personal.issue()) announce("");
    const heads = $("#heads-up-events"); heads.replaceChildren();
    const previewSeries = new Set();
    const preview = events.filter(e => {
      if (!e.start || e.stale || e.status !== "scheduled" || !matchesTopic(e) || e.tags.includes("recurring") || (topic === "all" && !occasionFor(e) && e.relevance_score < metadata.selection.min_score)) return false;
      const days = daysBetween(dayKey(e.start),today);
      const series = e.series_id || e.title.toLocaleLowerCase("de");
      if (previewSeries.has(series) || !(e.tags.includes("major_event") ? metadata.heads_up_rules.major_days : metadata.heads_up_rules.other_days).includes(days)) return false;
      previewSeries.add(series);
      return true;
    }).slice(0,metadata.heads_up_rules.limit);
    for (const e of preview) {
      const days = daysBetween(dayKey(e.start),today), block = element("article","heads-up-item"), h = element("h3");
      h.append(link(e.source_url,e.title));
      block.append(element("span","days",days === 1 ? "Morgen" : `In ${days} Tagen`),h,element("p","",`${fmt(e.start,{day:"numeric",month:"long"})} · ${e.location_name || e.source_name}`)); heads.append(block);
    }
    if (!preview.length) heads.append(element("p","aside-copy","Gerade kein Termin an den Vormerkschwellen. Unter „Demnächst“ findest du weitere kommende Veranstaltungen."));
    const old = now - new Date(metadata.last_updated) > 24*3600000;
    const partial = metadata.sources.some(s => s.status !== "ok");
    const notice = $("#data-notice"); notice.hidden = !old && !partial;
    notice.textContent = old ? "Dieser Datenstand ist älter als 24 Stunden. Bitte bestätige die Termine direkt beim Veranstalter." : "Ein Teil der Quellen konnte nicht vollständig aktualisiert werden. Betroffene ältere Termine sind markiert.";
  }
  function setFilter(value) {
    filter = value; showAll = false;
    render();
  }
  function syncSelectionControls() {
    for (const [name,value] of [["view",view],["filter",filter],["display",display]]) {
      document.querySelectorAll(`[data-${name}]`).forEach(button => {
        const active = button.dataset[name] === value;
        button.classList.toggle("active",active); button.setAttribute("aria-pressed",String(active));
      });
    }
  }
  function openOccasion(id) {
    // The banner promises all of today's matches, regardless of the previous view.
    view = "today"; topic = `occasion:${id}`; filter = "all"; display = "list"; showAll = true;
    $("#map-saved-only").checked = false;
    mapRenderKey = "";
    render();
    const selection = $("#selection");
    selection.focus({preventScroll:true});
    selection.scrollIntoView({block:"start",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"});
  }
  function setTopic(value) {
    topic = value; showAll = false; render();
  }
  for (const [value,label] of Object.entries(RadarTopics.labels)) {
    const button = element("button",`topic-button${value === topic ? " active" : ""}`,label);
    button.type = "button"; button.dataset.topic = value;
    button.setAttribute("aria-pressed",String(value === topic));
    button.addEventListener("click",() => setTopic(value));
    $("#topic-filters").append(button);
  }
  $("#all-results").addEventListener("click",() => {showAll = !showAll; render();});
  document.querySelectorAll("[data-view]").forEach(button => button.addEventListener("click",() => {
    view=button.dataset.view; showAll = false;
    render();
  }));
  document.querySelectorAll("[data-filter]").forEach(button => button.addEventListener("click",() => setFilter(button.dataset.filter)));
  document.querySelectorAll("[data-display]").forEach(button => button.addEventListener("click",() => {
    display = button.dataset.display;
    mapRenderKey = ""; render();
  }));
  $("#map-saved-only").addEventListener("change",render);
  $("#calendar-cancel").addEventListener("click",() => $("#calendar-dialog").close());
  $("#calendar-whole").addEventListener("click",() => {
    if (calendarEvent) personal.download(calendarEvent);
    $("#calendar-dialog").close(); announce("Kalenderdatei für den gesamten Zeitraum erstellt. Einmalige Kopie ohne automatische Aktualisierung.");
  });
  $("#calendar-form").addEventListener("submit",event => {
    event.preventDefault();
    if (!calendarEvent || !$("#calendar-form").reportValidity()) return;
    personal.download(calendarEvent,$("#calendar-day").value);
    $("#calendar-dialog").close(); announce("Kalenderdatei für deinen Besuchstag erstellt. Einmalige Kopie ohne automatische Aktualisierung.");
  });
  window.addEventListener("storage", event => {
    if (event.key === personal.storageKey || event.key === null) {personal.read(); mapRenderKey = ""; render();}
  });
  async function load() {
    try {
      const responses = await Promise.all([fetch("./data/events.json",{cache:"no-cache"}),fetch("./data/metadata.json",{cache:"no-cache"})]);
      if (responses.some(response => !response.ok)) throw new Error("Data unavailable");
      [events,metadata] = await Promise.all(responses.map(r => r.json()));
      if (!Array.isArray(events) || metadata.schema_version !== 1) throw new Error("Unsupported data format");
      try {
        const response = await fetch("./data/places.json",{cache:"no-cache"});
        if (!response.ok) throw new Error("Places unavailable");
        RadarMap.setPlaces(await response.json()); placesLoaded = true;
      } catch {placesLoaded = false;}
      if (placesLoaded) events = combineListings(events);
      personal.refresh(events);
      renderInterests();
      const sources=$("#sources"); sources.replaceChildren();
      for (const source of metadata.sources) {
        const item=element("li"); item.append(link(source.url,source.name),element("span",`source-status${source.status === "ok" ? "" : " problem"}`,{ok:"Im Radar",partial:"Teilweise",error:"Nicht erreichbar"}[source.status] || "Unbekannt"));sources.append(item);
      }
      $("#updated").textContent=`Letzter Abruf: ${fmt(metadata.last_updated,{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"})} Uhr · Berlin`;
      render();
    } catch {
      metadata=null;
      $("#occasion-panel").hidden = true; $("#interest-panel").hidden = true;
      document.body.classList.remove("has-occasion");
      const container=$("#events");container.replaceChildren();container.setAttribute("aria-busy","false");
      const message=element("div","empty-state","Die Veranstaltungsdaten konnten nicht geladen werden. Bitte versuche es noch einmal.");
      const retry=element("button","","Erneut versuchen");retry.type="button";retry.addEventListener("click",load);message.append(retry);container.append(message);
      $("#updated").textContent="Datenstand nicht verfügbar";
      $("#heads-up-events").replaceChildren(element("p","aside-copy","Vorschau aktuell nicht verfügbar."));
    }
  }
  load();
  setInterval(render,60000);
  document.addEventListener("visibilitychange",() => {if (!document.hidden) render();});
})();
