    (function() {
        const { __, _x, sprintf } = wp.i18n;
        function initGenealogyTree() {
            if (typeof d3 === "undefined") {
                setTimeout(initGenealogyTree, 50);
                return;
            }

            const loadingEl = document.getElementById("hlraiz-tree-loading");
            const apiUrl = hlraizSettings.apiUrl;

            fetch(apiUrl, {
                credentials: "same-origin",
                headers: { "X-WP-Nonce": hlraizSettings.nonce }
            })
                .then(response => {
                    if (!response.ok) {
                        throw new Error("HTTP " + response.status);
                    }
                    return response.json();
                })
                .then(data => {
                    if (loadingEl) loadingEl.style.display = "none";
                    if (!data || !data.persons || data.persons.length === 0) {
                        if (loadingEl) {
                            loadingEl.innerText = __('No people found.', 'hastalaraiz');
                            loadingEl.style.display = "block";
                        }
                        return;
                    }

                    try {
                        renderTree(data);
                    } catch (e) {
                        console.error("HastaLaRaiz: tree rendering failed:", e);
                        if (loadingEl) {
                            loadingEl.innerText = "Erreur d'affichage : " + e.message;
                            loadingEl.style.display = "block";
                        }
                    }
                })
                .catch(err => {
                    console.error("Erreur API :", err);
                    if (loadingEl) {
                        loadingEl.innerText = __('Unable to load the family tree data.', 'hastalaraiz');
                        loadingEl.style.display = "block";
                    }
                });

            function renderTree(data) {
                const svg = d3.select("#hlraiz-genealogy-svg");
                svg.selectAll("*").remove();

                const gWorld = svg.append("g").attr("class", "world");

                // Calque d'arrière-plan, SOUS l'arbre : fond fleuri, arabesques et halo pulsant.
                // Tout ce qui s'anime vit ici, si bien que l'arbre (cartes, dégradés, photos) n'est jamais
                // redessiné pendant les animations — seulement lors d'un zoom ou d'un déplacement.
                const svgEl = svg.node();
                svgEl.parentNode.querySelectorAll(".hlraiz-backdrop").forEach(el => el.remove());
                const backdrop = d3.select(svgEl.parentNode).insert("svg", "#hlraiz-genealogy-svg")
                    .attr("class", "hlraiz-backdrop")
                    .attr("aria-hidden", "true");
                const gBack = backdrop.append("g");
                const wrapperEl = document.getElementById("hlraiz-genealogy-container");
                const zoom = d3.zoom()
                    .scaleExtent([0.05, 3])
                    // Au doigt, hors plein écran : un doigt fait défiler la page, deux doigts manipulent l'arbre.
                    .filter(event => {
                        if (event.type === "touchstart" && event.touches.length < 2
                            && !(wrapperEl && wrapperEl.classList.contains("hlraiz-is-fullscreen"))) {
                            return false;
                        }
                        return (!event.ctrlKey || event.type === "wheel") && !event.button;
                    })
                    .on("zoom", (event) => {
                        gWorld.attr("transform", event.transform);
                        gBack.attr("transform", event.transform);
                        syncBackground(event.transform);
                        scheduleArabesqueFocus(event.transform);
                    });

                // Le semis de fleurs du fond (image CSS du SVG, très peu coûteuse) suit le zoom et les
                // déplacements : on recale sa position et sa taille sur la transformation de l'arbre.
                const backEl = backdrop.node();
                function syncBackground(t) {
                    let tile = (220 * t.k).toFixed(1);
                    backEl.style.backgroundPosition = `0 0, 0 0, ${t.x.toFixed(1)}px ${t.y.toFixed(1)}px`;
                    backEl.style.backgroundSize = `auto, auto, ${tile}px ${tile}px`;
                }

                // Arabesques vivantes. Chaque tige se dessine à la plume une seule fois puis reste ; feuilles
                // et fleurs (au trait, avec un léger lavis) y poussent, s'épanouissent, fanent, et repoussent
                // plus tard. Un petit ordonnanceur ne fait vivre que trois arabesques à la fois, parmi celles
                // visibles à l'écran. Tout est piloté à 12 images/s, et rien n'est écrit quand rien ne bouge
                // (pause d'épanouissement) : le navigateur ne redessine alors rien. Arrêt si l'onglet est caché.
                const MAX_DRAWING = 3;
                let visibleArabesques = [];
                let drawingCount = 0;
                let focusTimer = null;
                function scheduleArabesqueFocus(t) {
                    clearTimeout(focusTimer);
                    focusTimer = setTimeout(() => focusArabesques(t), 180);
                }
                function focusArabesques(t) {
                    let rect = svgEl.getBoundingClientRect();
                    let x0 = -t.x / t.k, y0 = -t.y / t.k;
                    let x1 = (rect.width - t.x) / t.k, y1 = (rect.height - t.y) / t.k;
                    visibleArabesques = [];
                    gBack.selectAll("g.hlraiz-arabesque").each(function () {
                        let x = +this.dataset.x, y = +this.dataset.y;
                        if (x >= x0 && x <= x1 && y >= y0 && y <= y1) visibleArabesques.push(this);
                    });
                    for (let i = drawingCount; i < MAX_DRAWING; i++) {
                        setTimeout(launchArabesque, 300 + i * 1200 + Math.random() * 900);
                    }
                }

                const INK_FPS = 12;
                let inkTimer = null;
                const easeInOut = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

                // Programme d'un épisode : une liste d'interpolations { noeud, propriété, de, à, début, fin } (s)
                function buildEpisode(el) {
                    let tweens = [];
                    let add = (node, prop, from, to, t0, t1) => node && tweens.push({ node, prop, from, to, t0, t1 });
                    let q = sel => el.querySelector(sel);
                    let t = 0;
                    if (!el.classList.contains("is-grown")) {
                        add(q(".hlraiz-stem--main"), "dash", 1, 0, 0, 2.8);
                        add(q(".hlraiz-stem--curl"), "dash", 1, 0, 0.9, 3.2);
                        t = 2.4;
                    }
                    el.querySelectorAll(".hlraiz-leaf").forEach((leaf, i) => {
                        let s0 = t + i * 0.7;
                        add(leaf.querySelector(".hlraiz-wash"), "dash", 1, 0, s0, s0 + 1.4);
                        add(leaf.querySelector(".hlraiz-vein"), "dash", 1, 0, s0 + 0.9, s0 + 1.5);
                        add(leaf.querySelector(".hlraiz-wash"), "fill", 0, 0.24, s0 + 1.2, s0 + 2.4);
                    });
                    add(q(".hlraiz-pedicel"), "dash", 1, 0, t + 0.8, t + 1.6);
                    add(q(".hlraiz-flower .hlraiz-wash"), "dash", 1, 0, t + 1.4, t + 3.8);
                    add(q(".hlraiz-flower .hlraiz-wash"), "fill", 0, 0.38, t + 3.2, t + 4.6);
                    add(q(".hlraiz-heart"), "op", 0, 1, t + 3.6, t + 4.2);
                    // Épanouissement, puis la floraison fane : elle pâlit et s'affaisse légèrement
                    let wilt = t + 4.6 + 5 + Math.random() * 6;
                    let bloom = q(".hlraiz-bloom");
                    add(bloom, "op", 1, 0, wilt, wilt + 2.6);
                    add(bloom, "sag", 0, 2.5, wilt, wilt + 2.6);
                    return { tweens, end: wilt + 2.6 };
                }
                function writeTween(tw, v) {
                    let str = v.toFixed(3);
                    if (tw.node["_" + tw.prop] === str) return; // rien n'a bougé : on n'écrit pas
                    tw.node["_" + tw.prop] = str;
                    if (tw.prop === "dash") tw.node.style.strokeDashoffset = str;
                    else if (tw.prop === "fill") tw.node.setAttribute("fill-opacity", str);
                    else if (tw.prop === "op") tw.node.setAttribute("opacity", str);
                    else if (tw.prop === "sag") tw.node.setAttribute("transform", `translate(0, ${str})`);
                }
                function endEpisode(el) {
                    // La tige reste dessinée (classe is-grown) ; la floraison est remise à zéro, invisible
                    el.classList.add("is-grown");
                    el.querySelectorAll("path, circle, g").forEach(n => {
                        n.style.strokeDashoffset = "";
                        ["_dash", "_fill", "_op", "_sag"].forEach(k => { n[k] = null; });
                    });
                    el.querySelectorAll(".hlraiz-wash").forEach(n => n.setAttribute("fill-opacity", 0));
                    el.querySelectorAll(".hlraiz-heart").forEach(n => n.setAttribute("opacity", 0));
                    let bloom = el.querySelector(".hlraiz-bloom");
                    if (bloom) { bloom.removeAttribute("opacity"); bloom.removeAttribute("transform"); }
                    el.classList.remove("is-drawing");
                }
                function inkTick() {
                    let now = performance.now();
                    gBack.selectAll("g.hlraiz-arabesque.is-drawing").each(function () {
                        let el = this, elapsed = (now - el._inkStart) / 1000;
                        el._episode.tweens.forEach(tw => {
                            if (elapsed < tw.t0 && tw.node["_" + tw.prop] == null) return;
                            let p = Math.max(0, Math.min(1, (elapsed - tw.t0) / (tw.t1 - tw.t0)));
                            writeTween(tw, tw.from + (tw.to - tw.from) * easeInOut(p));
                        });
                        if (elapsed >= el._episode.end) {
                            endEpisode(el);
                            drawingCount--;
                            setTimeout(launchArabesque, 1500 + Math.random() * 3500);
                        }
                    });
                    if (drawingCount > 0 && !document.hidden) {
                        inkTimer = setTimeout(inkTick, 1000 / INK_FPS);
                    } else {
                        inkTimer = null;
                    }
                }
                function launchArabesque() {
                    if (reduceMotion || document.hidden || drawingCount >= MAX_DRAWING) return;
                    let idle = visibleArabesques.filter(el => !el.classList.contains("is-drawing"));
                    if (!idle.length) return;
                    // Priorité aux tiges pas encore dessinées, pour que l'arbre se garnisse vite
                    let fresh = idle.filter(el => !el.classList.contains("is-grown"));
                    let pool = fresh.length && Math.random() < 0.7 ? fresh : idle;
                    let el = pool[Math.floor(Math.random() * pool.length)];
                    drawingCount++;
                    el._inkStart = performance.now();
                    el._episode = buildEpisode(el);
                    el.classList.add("is-drawing");
                    if (!inkTimer) inkTick();
                }
                document.addEventListener("visibilitychange", () => {
                    if (document.hidden) return;
                    if (drawingCount > 0 && !inkTimer) inkTick();
                    scheduleArabesqueFocus(d3.zoomTransform(svgEl));
                });

                svg.call(zoom);

                // Palette de couleurs distinctes par génération
                const generationThemes = [
                    { accent: '#2563eb', bg: '#eff6ff', border: '#bfdbfe', text: '#1e40af', label: sprintf(__('Generation %s', 'hastalaraiz'), 'I') },   // Bleu Royal
                    { accent: '#059669', bg: '#ecfdf5', border: '#a7f3d0', text: '#065f46', label: sprintf(__('Generation %s', 'hastalaraiz'), 'II') },  // Émeraude
                    { accent: '#d97706', bg: '#fffbeb', border: '#fde68a', text: '#92400e', label: sprintf(__('Generation %s', 'hastalaraiz'), 'III') }, // Ambre
                    { accent: '#7c3aed', bg: '#f5f3ff', border: '#ddd6fe', text: '#5b21b6', label: sprintf(__('Generation %s', 'hastalaraiz'), 'IV') },  // Pourpre
                    { accent: '#db2777', bg: '#fdf2f8', border: '#fbcfe8', text: '#9d174d', label: sprintf(__('Generation %s', 'hastalaraiz'), 'V') },   // Framboise
                    { accent: '#0891b2', bg: '#ecfeff', border: '#a5f3fc', text: '#155e75', label: sprintf(__('Generation %s', 'hastalaraiz'), 'VI') }   // Cyan
                ];

                // Amis de la famille : couleur à part, hors des générations.
                const friendTheme = { accent: '#0d9488', bg: '#f0fdfa', border: '#99f6e4', text: '#115e59', label: __('Friends of the family', 'hastalaraiz') };

                function getGenTheme(depth) {
                    if (depth === 'friend') return friendTheme;
                    return generationThemes[depth % generationThemes.length];
                }

                const defs = svg.append("defs");

                const cardWidth = 135;
                const cardHeight = 52;
                const avatarSize = 36;
                const avatarRadius = 6;
                const avatarX = 8;
                const avatarY = (cardHeight - avatarSize) / 2;
                const textStartX = avatarX + avatarSize + 8;
                const spouseGap = 8;
                const siblingGap = 24;
                const levelGap = 85;

                // Masque rectangle à bords arrondis pour les vignettes photo
                defs.append("clipPath")
                    .attr("id", "hlraiz-avatar-clip")
                    .append("rect")
                    .attr("x", avatarX)
                    .attr("y", avatarY)
                    .attr("width", avatarSize)
                    .attr("height", avatarSize)
                    .attr("rx", avatarRadius)
                    .attr("ry", avatarRadius);

                // Filtre d'ombre portée douce avec couche alpha
                const shadowFilter = defs.append("filter")
                    .attr("id", "hlraiz-card-shadow")
                    .attr("x", "-25%")
                    .attr("y", "-25%")
                    .attr("width", "150%")
                    .attr("height", "150%");

                shadowFilter.append("feDropShadow")
                    .attr("dx", 0)
                    .attr("dy", 4)
                    .attr("stdDeviation", 6)
                    .attr("flood-color", "#0f172a")
                    .attr("flood-opacity", 0.09);



                let personsMap = {};
                data.persons.forEach(p => {
                    let pId = String(p.slug || p.id);
                    personsMap[pId] = { ...p, id: pId, slug: pId };
                });

                let families = (data.families || []).map(f => ({
                    ...f,
                    id: f.id,
                    parent_1: f.parent_1 ? String(f.parent_1) : '',
                    parent_2: f.parent_2 ? String(f.parent_2) : '',
                    children: (f.children || []).map(c => String(c))
                }));

                // ---------------------------------------------------------------
                // Dates partielles (« 1900 », « 1900-03 », « 1900-03-12 ») et accords
                // ---------------------------------------------------------------
                const pageLang = document.documentElement.lang || 'en';

                function formatDate(value, approx, short) {
                    let m = /^(\d{1,4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?$/.exec(String(value || '').trim());
                    if (!m) return String(value || '');
                    let y = +m[1], mo = m[2] ? +m[2] : 0, d = m[3] ? +m[3] : 0;
                    let out = String(y);
                    try {
                        let date = new Date(Date.UTC(y, (mo || 1) - 1, d || 1));
                        date.setUTCFullYear(y);
                        if (mo && d) {
                            out = date.toLocaleDateString(pageLang, short
                                ? { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }
                                : { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
                        } else if (mo) {
                            out = date.toLocaleDateString(pageLang, short
                                ? { month: '2-digit', year: 'numeric', timeZone: 'UTC' }
                                : { month: 'long', year: 'numeric', timeZone: 'UTC' });
                        }
                    } catch (e) { /* format ISO conservé */ }
                    if (approx) {
                        /* translators: %s: an approximate date, e.g. "circa 1900". */
                        out = short ? '~' + out : sprintf(__('circa %s', 'hastalaraiz'), out);
                    }
                    return out;
                }

                function genderIndex(person) {
                    let g = person && person.gender;
                    return g === 'male' ? 0 : (g === 'female' ? 1 : 2);
                }

                function bornUnknownLabel(person) {
                    return [
                        _x('Born: —', 'male', 'hastalaraiz'),
                        _x('Born: —', 'female', 'hastalaraiz'),
                        __('Born: —', 'hastalaraiz')
                    ][genderIndex(person)];
                }

                // ---------------------------------------------------------------
                // Liens de parenté vus depuis la fiche du membre connecté
                // ---------------------------------------------------------------
                // Chaque entrée : [masculin, féminin]. Sexe non précisé : pas d'étiquette.
                const KINSHIP = {
                    '1,0': [_x('Dad', 'kinship, male', 'hastalaraiz'), _x('Mom', 'kinship, female', 'hastalaraiz')],
                    '2,0': [_x('Grandpa', 'kinship, male', 'hastalaraiz'), _x('Grandma', 'kinship, female', 'hastalaraiz')],
                    '3,0': [_x('Great-grandfather', 'kinship, male', 'hastalaraiz'), _x('Great-grandmother', 'kinship, female', 'hastalaraiz')],
                    '0,1': [_x('Son', 'kinship, male', 'hastalaraiz'), _x('Daughter', 'kinship, female', 'hastalaraiz')],
                    '0,2': [_x('Grandson', 'kinship, male', 'hastalaraiz'), _x('Granddaughter', 'kinship, female', 'hastalaraiz')],
                    '0,3': [_x('Great-grandson', 'kinship, male', 'hastalaraiz'), _x('Great-granddaughter', 'kinship, female', 'hastalaraiz')],
                    '1,1': [_x('Brother', 'kinship, male', 'hastalaraiz'), _x('Sister', 'kinship, female', 'hastalaraiz')],
                    '2,1': [_x('Uncle', 'kinship, male', 'hastalaraiz'), _x('Aunt', 'kinship, female', 'hastalaraiz')],
                    '3,1': [_x('Great-uncle', 'kinship, male', 'hastalaraiz'), _x('Great-aunt', 'kinship, female', 'hastalaraiz')],
                    '1,2': [_x('Nephew', 'kinship, male', 'hastalaraiz'), _x('Niece', 'kinship, female', 'hastalaraiz')],
                    '1,3': [_x('Grandnephew', 'kinship, male', 'hastalaraiz'), _x('Grandniece', 'kinship, female', 'hastalaraiz')],
                    '2,2': [_x('Cousin', 'kinship, male', 'hastalaraiz'), _x('Cousin', 'kinship, female', 'hastalaraiz')],
                    '3,3': [_x('Second cousin', 'kinship, male', 'hastalaraiz'), _x('Second cousin', 'kinship, female', 'hastalaraiz')],
                    'spouse': [_x('Husband', 'kinship, male', 'hastalaraiz'), _x('Wife', 'kinship, female', 'hastalaraiz')],
                    'step-parent': [_x('Stepfather', 'kinship, male', 'hastalaraiz'), _x('Stepmother', 'kinship, female', 'hastalaraiz')],
                    'step-child': [_x('Stepson', 'kinship, male', 'hastalaraiz'), _x('Stepdaughter', 'kinship, female', 'hastalaraiz')],
                    'parent-in-law': [_x('Father-in-law', 'kinship, male', 'hastalaraiz'), _x('Mother-in-law', 'kinship, female', 'hastalaraiz')],
                    'child-in-law': [_x('Son-in-law', 'kinship, male', 'hastalaraiz'), _x('Daughter-in-law', 'kinship, female', 'hastalaraiz')],
                    'friend': [_x('Friend', 'kinship, male', 'hastalaraiz'), _x('Friend', 'kinship, female', 'hastalaraiz')],
                    'sibling-in-law': [_x('Brother-in-law', 'kinship, male', 'hastalaraiz'), _x('Sister-in-law', 'kinship, female', 'hastalaraiz')]
                };

                const parentsOf = {}, spousesOf = {};
                families.forEach(f => {
                    let ps = [f.parent_1, f.parent_2].filter(Boolean);
                    f.children.forEach(c => { (parentsOf[c] = parentsOf[c] || new Set()); ps.forEach(p => parentsOf[c].add(p)); });
                    if (ps.length === 2) {
                        (spousesOf[ps[0]] = spousesOf[ps[0]] || new Set()).add(ps[1]);
                        (spousesOf[ps[1]] = spousesOf[ps[1]] || new Set()).add(ps[0]);
                    }
                });

                // Ancêtres d'un individu (lui compris) avec leur distance en générations.
                function ancestorsOf(id) {
                    let dist = new Map([[id, 0]]), queue = [id];
                    while (queue.length) {
                        let cur = queue.shift();
                        (parentsOf[cur] || []).forEach(p => {
                            if (!dist.has(p)) { dist.set(p, dist.get(cur) + 1); queue.push(p); }
                        });
                    }
                    return dist;
                }

                // Clé de parenté par le sang : « montées,descentes » via l'ancêtre commun le plus proche.
                function bloodKey(meAnc, id) {
                    if (id === data.me) return null;
                    let best = null;
                    ancestorsOf(id).forEach((down, anc) => {
                        if (meAnc.has(anc)) {
                            let up = meAnc.get(anc);
                            if (!best || up + down < best[0] + best[1]) best = [up, down];
                        }
                    });
                    return best ? best.join(',') : null;
                }

                const kinshipCache = {};
                function kinshipLabel(id) {
                    if (!data.me || !personsMap[data.me] || id === data.me) return null;
                    if (id in kinshipCache) return kinshipCache[id];
                    let meAnc = kinshipCache._meAnc || (kinshipCache._meAnc = ancestorsOf(data.me));
                    let key = personsMap[id] && personsMap[id].friend_of === data.me ? 'friend' : bloodKey(meAnc, id);
                    if (!key || !KINSHIP[key]) {
                        let mySpouses = spousesOf[data.me] || new Set();
                        let theirSpouses = [...(spousesOf[id] || [])];
                        if (mySpouses.has(id)) {
                            key = 'spouse';
                        } else if (theirSpouses.some(s => bloodKey(meAnc, s) === '1,0')) {
                            key = 'step-parent';         // conjoint d'un parent qui n'est pas mon parent
                        } else if ([...mySpouses].some(s => (parentsOf[id] || new Set()).has(s))) {
                            key = 'step-child';          // enfant de mon conjoint qui n'est pas le mien
                        } else if ([...mySpouses].some(s => (parentsOf[s] || new Set()).has(id))) {
                            key = 'parent-in-law';
                        } else if (theirSpouses.some(s => bloodKey(meAnc, s) === '0,1')) {
                            key = 'child-in-law';
                        } else if (theirSpouses.some(s => bloodKey(meAnc, s) === '1,1')
                            || [...mySpouses].some(s => [...(parentsOf[s] || [])].some(p => [...(parentsOf[id] || [])].includes(p)))) {
                            key = 'sibling-in-law';
                        } else {
                            // Conjoint d'un oncle, d'une tante, d'un grand-parent… : même appellation familière.
                            let k = theirSpouses.map(s => bloodKey(meAnc, s)).find(k => k === '2,1' || k === '3,1' || k === '2,0' || k === '3,0');
                            key = k || null;
                        }
                    }
                    let g = genderIndex(personsMap[id]);
                    kinshipCache[id] = key && KINSHIP[key] && g < 2 ? KINSHIP[key][g] : null;
                    return kinshipCache[id];
                }

                let allChildren = new Set();
                families.forEach(f => f.children.forEach(c => allChildren.add(c)));

                // Tri chronologique des individus (de gauche à droite)
                function comparePersonsByAge(idA, idB) {
                    let pA = personsMap[idA];
                    let pB = personsMap[idB];
                    let dateA = (pA && pA.birth_date) ? String(pA.birth_date).trim() : '';
                    let dateB = (pB && pB.birth_date) ? String(pB.birth_date).trim() : '';

                    if (dateA && dateB) {
                        if (dateA !== dateB) return dateA.localeCompare(dateB);
                    } else if (dateA) {
                        return -1;
                    } else if (dateB) {
                        return 1;
                    }
                    return String(idA || '').localeCompare(String(idB || ''));
                }

                function getFamilyEarliestDate(fam) {
                    let dates = (fam.children || [])
                        .map(cId => personsMap[cId] && personsMap[cId].birth_date ? String(personsMap[cId].birth_date).trim() : '')
                        .filter(Boolean);
                    if (dates.length > 0) {
                        dates.sort();
                        return dates[0];
                    }
                    return '9999';
                }

                // Construction hiérarchique récursive
                function buildHierarchyNode(personId, visitedPersons = new Set()) {
                    let person = personsMap[personId];
                    if (!person || visitedPersons.has(personId)) return null;

                    let directFamilies = families.filter(f => f.parent_1 === personId || f.parent_2 === personId);

                    if (directFamilies.length === 0) {
                        visitedPersons.add(personId);
                        let personOffsets = {};
                        personOffsets[personId] = 0;
                        return {
                            id: `person_${personId}`,
                            isFamily: false,
                            bloodPersonId: personId,
                            birthDate: person.birth_date || '',
                            chain: [ person ],
                            unions: [],
                            personOffsets: personOffsets,
                            totalWidth: cardWidth,
                            children: []
                        };
                    }

                    // Regroupement des familles du cluster (multi-unions)
                    let clusterFamilies = [];
                    let clusterPersonsSet = new Set([ personId ]);

                    directFamilies.forEach(f => {
                        if (!clusterFamilies.includes(f)) clusterFamilies.push(f);
                        let sp = (f.parent_1 === personId) ? f.parent_2 : f.parent_1;
                        if (sp && sp !== '') clusterPersonsSet.add(sp);
                    });

                    Array.from(clusterPersonsSet).forEach(pId => {
                        families.forEach(f => {
                            if (f.parent_1 === pId || f.parent_2 === pId) {
                                if (!clusterFamilies.includes(f)) clusterFamilies.push(f);
                                let otherSp = (f.parent_1 === pId) ? f.parent_2 : f.parent_1;
                                if (otherSp && otherSp !== '') clusterPersonsSet.add(otherSp);
                            }
                        });
                    });

                    clusterPersonsSet.forEach(pId => visitedPersons.add(pId));

                    // Tri des familles du cluster chronologiquement
                    clusterFamilies.sort((fA, fB) => getFamilyEarliestDate(fA).localeCompare(getFamilyEarliestDate(fB)));

                    // Chaîne de conjoints : l'individu au centre, ses conjoints de part et d'autre,
                    // puis les conjoints de ces conjoints (famille étendue) vers l'extérieur
                    const spousesOf = (pId) => [...new Set(clusterFamilies
                        .filter(f => f.parent_1 === pId || f.parent_2 === pId)
                        .map(f => (f.parent_1 === pId) ? f.parent_2 : f.parent_1)
                        .filter(sp => sp && personsMap[sp]))];

                    let chainIds = [ personId ];
                    let ownSpouses = spousesOf(personId);
                    if (ownSpouses.length === 1) {
                        chainIds.push(ownSpouses[0]);
                    } else if (ownSpouses.length > 1) {
                        chainIds = [ ownSpouses[0], personId, ...ownSpouses.slice(1) ];
                    }

                    let extended = true;
                    while (extended) {
                        extended = false;
                        let leftNext = spousesOf(chainIds[0]).find(id => !chainIds.includes(id));
                        if (leftNext) { chainIds.unshift(leftNext); extended = true; }
                        let rightNext = spousesOf(chainIds[chainIds.length - 1]).find(id => !chainIds.includes(id));
                        if (rightNext) { chainIds.push(rightNext); extended = true; }
                    }

                    chainIds = chainIds.filter(id => id && personsMap[id]);
                    clusterPersonsSet.forEach(pId => {
                        if (pId && personsMap[pId] && !chainIds.includes(pId)) chainIds.push(pId);
                    });

                    let chainPersons = chainIds.map(id => personsMap[id]).filter(Boolean);
                    let N = Math.max(1, chainPersons.length);
                    let totalWidth = N * cardWidth + (N - 1) * spouseGap;
                    let startX = -totalWidth / 2;

                    let personOffsets = {};
                    chainPersons.forEach((p, idx) => {
                        personOffsets[p.id] = startX + idx * (cardWidth + spouseGap) + cardWidth / 2;
                    });

                    let unions = [];
                    let childrenNodes = [];
                    let addedChildren = new Set();

                    clusterFamilies.forEach(fam => {
                        let i1 = chainIds.indexOf(fam.parent_1);
                        let i2 = chainIds.indexOf(fam.parent_2);
                        let junctionX;

                        if (i1 >= 0 && i2 >= 0 && Math.abs(i1 - i2) === 1) {
                            // Couple côte à côte : jonction entre les deux cartes
                            let i = Math.min(i1, i2);
                            junctionX = startX + i * (cardWidth + spouseGap) + cardWidth + spouseGap / 2;
                            unions.push({ familyId: fam.id, junctionX: junctionX, index: i });
                        } else {
                            // Parent seul (ou conjoints non adjacents) : jonction sous la carte du parent
                            if (!fam.children || fam.children.length === 0) return;
                            let candidates = [ i1, i2 ].filter(i => i >= 0);
                            let idx = candidates.find(i => chainIds[i] !== personId);
                            if (idx === undefined) idx = candidates[0];
                            if (idx === undefined) return;
                            junctionX = personOffsets[chainIds[idx]];
                            unions.push({ familyId: fam.id, junctionX: junctionX, index: idx, single: true });
                        }

                        let sortedChildren = (fam.children || []).slice().sort(comparePersonsByAge);
                        sortedChildren.forEach(cId => {
                            if (!clusterPersonsSet.has(cId) && !addedChildren.has(cId)) {
                                addedChildren.add(cId);
                                let cNode = buildHierarchyNode(cId, visitedPersons);
                                if (cNode) {
                                    cNode.unionJunctionX = junctionX;
                                    childrenNodes.push(cNode);
                                }
                            }
                        });
                    });

                    // Tri des enfants de gauche à droite : par union (évite les croisements), puis par date de naissance
                    childrenNodes.sort((a, b) =>
                        (a.unionJunctionX - b.unionJunctionX) || comparePersonsByAge(a.bloodPersonId, b.bloodPersonId));

                    return {
                        id: `fam_${personId}`,
                        isFamily: true,
                        bloodPersonId: personId,
                        birthDate: person.birth_date || '',
                        chain: chainPersons,
                        unions: unions,
                        personOffsets: personOffsets,
                        totalWidth: totalWidth,
                        children: childrenNodes
                    };
                }

                let rootPersons = Object.keys(personsMap)
                    .filter(id => !allChildren.has(id))
                    .sort(comparePersonsByAge);

                let rootId = rootPersons.find(id => families.some(f => f.parent_1 === id || f.parent_2 === id)) || rootPersons[0];
                let rootNode = buildHierarchyNode(rootId);

                if (!rootNode) return;

                // Algorithme de disposition compacte sans chevauchement ni couloir vide.
                // Escalier : les contours sont indexés en paliers verticaux (lvl) ; dans une fratrie, chaque
                // cadet descend d'un palier sous l'aîné qui le précède, ce qui permet aux branches de s'imbriquer.
                const rowSteps = 6;                                         // Paliers entre deux générations
                const stepHeight = (cardHeight + levelGap) / rowSteps;
                const cardSteps = Math.ceil((cardHeight + 15) / stepHeight); // Paliers occupés par une carte et sa jonction
                const staggerOverlap = cardWidth / 2 - 10; // Chevauchement horizontal permis sous une carte plus haute
                let maxDepthFound = 0;
                function layoutCompactTree(node, depth = 0, lvl = 0) {
                    node.depth = depth;
                    if (depth > maxDepthFound) maxDepthFound = depth;
                    node.y = lvl * stepHeight + 40;
                    let w = node.totalWidth || cardWidth;

                    if (!node.children || node.children.length === 0) {
                        node.x = 0;
                        node.contour = {};
                        for (let k = 0; k < cardSteps; k++) node.contour[lvl + k] = [ -w / 2, w / 2 ];
                        return;
                    }

                    // 1. Positionner chaque sous-arbre récursivement
                    // Cascade : chaque cadet descend d'une carte entière pour se glisser en diagonale sous l'aîné
                    // (les contours empêchent toute collision avec les descendants de l'aîné)
                    node.children.forEach((child, i) => layoutCompactTree(child, depth + 1, lvl + rowSteps + i * cardSteps));

                    // 2. Fusion des contours horizontaux au plus près
                    let mergedContour = {};

                    node.children.forEach((child, i) => {
                        if (i === 0) {
                            mergedContour = { ...child.contour };
                        } else {
                            let maxShift = 0;
                            Object.keys(child.contour).forEach(dKey => {
                                let d = Number(dKey);
                                let [ cLeft ] = child.contour[d];
                                if (mergedContour[d]) {
                                    let reqShift = (mergedContour[d][1] + siblingGap) - cLeft;
                                    if (reqShift > maxShift) maxShift = reqShift;
                                }
                                // Cartes situées juste au-dessus : chevauchement partiel autorisé (le lien reste visible)
                                for (let nd = d - cardSteps; nd < d; nd++) {
                                    if (mergedContour[nd]) {
                                        let reqShift = (mergedContour[nd][1] - staggerOverlap + siblingGap) - cLeft;
                                        if (reqShift > maxShift) maxShift = reqShift;
                                    }
                                }
                            });

                            function shiftSubtree(n, s) {
                                n.x += s;
                                Object.keys(n.contour).forEach(dKey => {
                                    let [ l, r ] = n.contour[dKey];
                                    n.contour[dKey] = [ l + s, r + s ];
                                });
                                if (n.children) {
                                    n.children.forEach(c => shiftSubtree(c, s));
                                }
                            }

                            shiftSubtree(child, maxShift);

                            Object.keys(child.contour).forEach(dKey => {
                                let d = Number(dKey);
                                if (mergedContour[d]) {
                                    let [ mLeft, mRight ] = mergedContour[d];
                                    let [ cLeft, cRight ] = child.contour[d];
                                    mergedContour[d] = [ Math.min(mLeft, cLeft), Math.max(mRight, cRight) ];
                                } else {
                                    mergedContour[d] = [ ...child.contour[d] ];
                                }
                            });
                        }
                    });

                    // 3. Centrer le parent au-dessus de ses enfants
                    let firstChild = node.children[0];
                    let lastChild = node.children[node.children.length - 1];
                    let childrenCenter = (firstChild.x + lastChild.x) / 2;
                    node.x = childrenCenter;

                    let parentLeft = node.x - w / 2;
                    let parentRight = node.x + w / 2;

                    let nodeContour = {};
                    Object.keys(mergedContour).forEach(dKey => {
                        nodeContour[Number(dKey)] = [ ...mergedContour[dKey] ];
                    });
                    for (let k = 0; k < cardSteps; k++) {
                        let d = lvl + k;
                        nodeContour[d] = nodeContour[d]
                            ? [ Math.min(parentLeft, nodeContour[d][0]), Math.max(parentRight, nodeContour[d][1]) ]
                            : [ parentLeft, parentRight ];
                    }

                    // Réserver le trajet des liens (de la jonction jusqu'au haut de chaque carte enfant) :
                    // une carte d'une branche voisine ne peut pas venir se poser dessus
                    node.children.forEach(child => {
                        let fromX = node.x + (child.unionJunctionX || 0);
                        let toX = child.x + ((child.personOffsets && child.personOffsets[child.bloodPersonId]) || 0);
                        let childLvl = Math.round((child.y - 40) / stepHeight);
                        for (let d = lvl + cardSteps; d < childLvl; d++) {
                            let [ l, r ] = nodeContour[d] || [ Infinity, -Infinity ];
                            nodeContour[d] = [ Math.min(l, fromX, toX), Math.max(r, fromX, toX) ];
                        }
                    });
                    node.contour = nodeContour;
                }

                layoutCompactTree(rootNode, 0);

                // Génération de la légende des générations
                const legendContainer = document.getElementById("hlraiz-generation-legend");
                if (legendContainer) {
                    legendContainer.innerHTML = "";
                    for (let d = 0; d <= maxDepthFound; d++) {
                        let theme = getGenTheme(d);
                        let item = document.createElement("div");
                        item.className = "hlraiz-legend-item";
                        item.style.backgroundColor = theme.bg;
                        item.style.color = theme.text;
                        item.style.border = `1px solid ${theme.border}`;
                        item.innerHTML = `<span class="hlraiz-legend-dot" style="background-color: ${theme.accent}"></span>${theme.label}`;
                        legendContainer.appendChild(item);
                    }
                }

                // Collecte des éléments pour le rendu D3
                let allNodes = [];
                let allLinks = [];

                function collectElements(node) {
                    allNodes.push(node);
                    if (node.children && node.children.length > 0) {
                        node.children.forEach(child => {
                            allLinks.push({ source: node, target: child });
                            collectElements(child);
                        });
                    }
                }

                collectElements(rootNode);

                let myCardPosition = null; // position (coordonnées de l'arbre) de la carte du membre connecté
                const linkGroup = gWorld.append("g").attr("class", "links");
                const sproutGroup = gBack.append("g").attr("class", "hlraiz-sprouts");
                const nodeGroup = gWorld.append("g").attr("class", "nodes");

                const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

                // Arabesque dessinée « à la plume » : une tige qui s'enroule en volute (courbure croissante),
                // parfois accompagnée d'une petite vrille qui part dans l'autre sens. Points en repère local
                // (départ en 0,0, cap vers +x).
                function arabesquePoints(length, side, kMax, startHeading = 0, x = 0, y = 0) {
                    let pts = [[x, y]], h = startHeading, ds = 1.2;
                    for (let s = 0; s < length; s += ds) {
                        let t = s / length;
                        h += side * (0.004 + Math.pow(t, 3) * kMax) * ds;
                        x += Math.cos(h) * ds;
                        y += Math.sin(h) * ds;
                        pts.push([x, y]);
                    }
                    return pts;
                }
                const toPath = pts => "M" + pts.map(p => p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" L");

                // Feuille au trait (repère local : attache en 0,0, pointe vers +x) : contour en amande + nervure
                function leafPaths(L) {
                    let w = L * 0.42;
                    return {
                        outline: `M0 0 C${(L * .25).toFixed(1)} ${(-w).toFixed(1)} ${(L * .75).toFixed(1)} ${(-w).toFixed(1)} ${L.toFixed(1)} 0 `
                            + `C${(L * .75).toFixed(1)} ${w.toFixed(1)} ${(L * .25).toFixed(1)} ${w.toFixed(1)} 0 0`,
                        vein: `M${(L * .12).toFixed(1)} 0 L${(L * .8).toFixed(1)} 0`
                    };
                }
                // Fleur au trait : cinq pétales en boucles, tracés d'un seul geste, l'un après l'autre
                function flowerPath(P, rot) {
                    let pt = (a, r) => `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
                    let d = "";
                    for (let i = 0; i < 5; i++) {
                        let a = rot + i * Math.PI * 2 / 5;
                        d += `M0 0 C${pt(a - 0.55, P * 0.6)} ${pt(a - 0.32, P)} ${pt(a, P)} C${pt(a + 0.32, P)} ${pt(a + 0.55, P * 0.6)} 0 0 `;
                    }
                    return d;
                }
                const flowerInks = [
                    { stroke: "#d27a95", fill: "#f6b8c8" }, // rose
                    { stroke: "#c9962e", fill: "#f9d77e" }, // bouton d'or
                    { stroke: "#6f93c6", fill: "#b9d3f0" }, // bleuet
                    { stroke: "#9a7cc4", fill: "#d7c6f0" }, // lavande
                    { stroke: "#d98a5f", fill: "#fbd3b8" }  // pêche
                ];

                // Une arabesque sur la plupart des liens : tige en volute (+ vrille), deux ou trois feuilles
                // et une fleur, toutes cachées au départ ; l'ordonnanceur les fait pousser.
                function growArabesques(pathNode, rand, depth, color) {
                    let total = pathNode.getTotalLength();
                    if (total < 120 || rand() > 0.85) return;
                    let count = total > 420 && rand() < 0.4 ? 2 : 1;
                    for (let i = 0; i < count; i++) {
                        let at = total * (count === 1 ? 0.3 + rand() * 0.4 : 0.2 + i * 0.45 + rand() * 0.15);
                        let p = pathNode.getPointAtLength(at);
                        let q = pathNode.getPointAtLength(Math.min(total, at + 1));
                        let angle = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI;
                        let side = rand() < 0.5 ? -1 : 1;
                        let len = 55 + rand() * 45;
                        let main = arabesquePoints(len, side, 0.32 + rand() * 0.12);
                        let g = sproutGroup.append("g")
                            .attr("class", "hlraiz-arabesque")
                            .attr("data-x", p.x.toFixed(0))
                            .attr("data-y", p.y.toFixed(0))
                            .attr("transform", `translate(${p.x.toFixed(1)}, ${p.y.toFixed(1)}) rotate(${(angle + side * (28 + rand() * 22)).toFixed(0)})`);
                        let stem = (d, cls, width) => g.append("path")
                            .attr("class", `hlraiz-stem ${cls}`)
                            .attr("d", d)
                            .attr("pathLength", 1)
                            .attr("stroke", color)
                            .attr("stroke-width", width);
                        stem(toPath(main), "hlraiz-stem--main", 1.4);
                        // Petite vrille secondaire, partie du milieu de la tige, enroulée dans l'autre sens
                        if (rand() < 0.7) {
                            let k = Math.floor(main.length * (0.35 + rand() * 0.2));
                            let [x0, y0] = main[k], [x1, y1] = main[k + 1];
                            let heading = Math.atan2(y1 - y0, x1 - x0) - side * 0.9;
                            stem(toPath(arabesquePoints(len * (0.32 + rand() * 0.15), -side, 0.6, heading, x0, y0)), "hlraiz-stem--curl", 1.1);
                        }

                        // Floraison : cachée au repos, elle pousse, s'épanouit puis fane
                        let bloom = g.append("g").attr("class", "hlraiz-bloom");
                        let tangentAt = f => {
                            let k = Math.min(main.length - 2, Math.floor(main.length * f));
                            let [ax, ay] = main[k], [bx, by] = main[k + 1];
                            return { x: ax, y: ay, deg: Math.atan2(by - ay, bx - ax) * 180 / Math.PI };
                        };
                        let leafCount = 2 + (rand() < 0.35 ? 1 : 0);
                        for (let l = 0; l < leafCount; l++) {
                            let lAt = tangentAt(0.2 + l * 0.22 + rand() * 0.06);
                            let leafSide = l % 2 === 0 ? -side : side;
                            let L = 9 + rand() * 4;
                            let lp = leafPaths(L);
                            let leaf = bloom.append("g")
                                .attr("class", "hlraiz-leaf")
                                .attr("transform", `translate(${lAt.x.toFixed(1)}, ${lAt.y.toFixed(1)}) rotate(${(lAt.deg + leafSide * (40 + rand() * 20)).toFixed(0)})`);
                            leaf.append("path").attr("class", "hlraiz-wash").attr("d", lp.outline).attr("pathLength", 1)
                                .attr("stroke", "#5f8f4e").attr("stroke-width", 0.9)
                                .attr("fill", "#a3c585").attr("fill-opacity", 0);
                            leaf.append("path").attr("class", "hlraiz-vein").attr("d", lp.vein).attr("pathLength", 1)
                                .attr("stroke", "#5f8f4e").attr("stroke-width", 0.6);
                        }
                        let fAt = tangentAt(0.68 + rand() * 0.08);
                        let ink = flowerInks[Math.floor(rand() * flowerInks.length)];
                        let P = 6 + rand() * 2.2;
                        let flower = bloom.append("g")
                            .attr("transform", `translate(${fAt.x.toFixed(1)}, ${fAt.y.toFixed(1)}) rotate(${(fAt.deg - side * (65 + rand() * 20)).toFixed(0)})`);
                        flower.append("path").attr("class", "hlraiz-pedicel").attr("d", "M0 0 Q4 -1.6 8 0").attr("pathLength", 1)
                            .attr("stroke", "#5f8f4e").attr("stroke-width", 0.9);
                        let head = flower.append("g").attr("class", "hlraiz-flower")
                            .attr("transform", `translate(${(8 + P * 0.35).toFixed(1)}, 0)`);
                        head.append("path").attr("class", "hlraiz-wash").attr("d", flowerPath(P, rand() * Math.PI)).attr("pathLength", 1)
                            .attr("stroke", ink.stroke).attr("stroke-width", 0.8)
                            .attr("fill", ink.fill).attr("fill-opacity", 0);
                        head.append("circle").attr("class", "hlraiz-heart").attr("r", 1.5)
                            .attr("fill", "#e9a23b").attr("opacity", 0);
                    }
                }

                // Tracé des liaisons courbes de Bézier fluides
                allLinks.forEach((link, linkIdx) => {
                    let source = link.source;
                    let target = link.target;

                    let startX = source.x + (target.unionJunctionX !== undefined ? target.unionJunctionX : 0);
                    let startY = source.y + cardHeight + 15; // Point de jonction sous les parents

                    let endX = target.x;
                    if (target.personOffsets && target.bloodPersonId && target.personOffsets[target.bloodPersonId] !== undefined) {
                        endX = target.x + target.personOffsets[target.bloodPersonId];
                    }

                    let endY = target.y; // Haut de la carte enfant

                    let srcDepth = (source.depth || 0) % generationThemes.length;
                    let tgtDepth = (target.depth || (srcDepth + 1)) % generationThemes.length;
                    let srcTheme = generationThemes[srcDepth];
                    let tgtTheme = generationThemes[tgtDepth];

                    // Dégradé en coordonnées absolues (userSpaceOnUse) pour garantir l'affichage des lignes droites comme des courbes
                    let linkGradId = `hlraiz-link-grad-${linkIdx}`;
                    let linkGrad = defs.append("linearGradient")
                        .attr("id", linkGradId)
                        .attr("gradientUnits", "userSpaceOnUse")
                        .attr("x1", startX)
                        .attr("y1", startY)
                        .attr("x2", endX)
                        .attr("y2", endY);

                    linkGrad.append("stop")
                        .attr("offset", "0%")
                        .attr("stop-color", srcTheme.accent)
                        .attr("stop-opacity", 0.85);

                    linkGrad.append("stop")
                        .attr("offset", "100%")
                        .attr("stop-color", tgtTheme.accent)
                        .attr("stop-opacity", 0.95);

                    // Courbe de Bézier de bout en bout : trajet presque horizontal au ras de la jonction, puis
                    // virage arrondi qui plonge sur le haut de la carte (évite les aînés placés en diagonale au-dessus)
                    // Touche organique : légère variation des points de contrôle, tirée d'un hasard déterministe
                    // (graine = identifiants du lien) pour que chaque lien garde la même forme à chaque chargement.
                    // L'arrivée reste quasi verticale (± 8 px) pour ne pas couper les aînés placés en diagonale.
                    let seed = 0;
                    for (const ch of `${source.id}>${target.id}`) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
                    const rand = () => {
                        seed = (seed * 1664525 + 1013904223) >>> 0;
                        return seed / 4294967296;
                    };
                    let dx = endX - startX;
                    let dy = endY - startY;
                    // Courbe de base (trajet au ras de la jonction puis virage vers la carte), échantillonnée puis
                    // frisée perpendiculairement : vagues serrées (une tous les 140 à 210 px), nulles aux deux extrémités
                    const bez = (t, p0, p1, p2, p3) => {
                        let u = 1 - t;
                        return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
                    };
                    let bx = [ startX, startX + dx * 0.5, endX, endX ];
                    let by = [ startY, startY, startY, endY ];
                    let pathLength = 0;
                    for (let k = 1; k <= 20; k++) {
                        pathLength += Math.hypot(bez(k / 20, ...bx) - bez((k - 1) / 20, ...bx), bez(k / 20, ...by) - bez((k - 1) / 20, ...by));
                    }
                    let amplitude = 3.5 + rand() * 2;
                    let waves = Math.max(1, pathLength / (140 + rand() * 70));
                    let phase = rand() * Math.PI * 2;
                    let samples = Math.max(40, Math.ceil(waves * 12));
                    let points = [];
                    let travelled = 0, prevX = startX, prevY = startY;
                    for (let k = 0; k <= samples; k++) {
                        let t = k / samples;
                        let x = bez(t, ...bx), y = bez(t, ...by);
                        travelled += Math.hypot(x - prevX, y - prevY);
                        prevX = x;
                        prevY = y;
                        let along = Math.min(1, travelled / pathLength); // Position selon la longueur parcourue
                        let tx = bez(Math.min(1, t + 0.01), ...bx) - bez(Math.max(0, t - 0.01), ...bx);
                        let ty = bez(Math.min(1, t + 0.01), ...by) - bez(Math.max(0, t - 0.01), ...by);
                        let len = Math.hypot(tx, ty) || 1;
                        let taper = Math.min(1, along * 8, (1 - along) * 8); // Atténuation sur les bords seulement
                        let offset = amplitude * Math.sin(phase + along * waves * Math.PI * 2) * taper;
                        points.push([ x - (ty / len) * offset, y + (tx / len) * offset ]);
                    }
                    let curvePath = d3.line().curve(d3.curveBasis)(points);

                    let linkPath = linkGroup.append("path")
                        .attr("class", "hlraiz-tree-link")
                        .attr("d", curvePath)
                        .attr("fill", "none")
                        .attr("stroke", `url(#${linkGradId})`)
                        .attr("stroke-width", (2 + rand() * 0.8).toFixed(2))
                        .attr("stroke-linecap", "round")
                        .attr("stroke-opacity", 0.85);

                    // Le lien « pousse » du parent vers l'enfant, génération après génération
                    let linkLength = linkPath.node().getTotalLength();
                    if (!reduceMotion) {
                        linkPath
                            .attr("stroke-dasharray", `${linkLength} ${linkLength}`)
                            .attr("stroke-dashoffset", linkLength)
                            .transition()
                            .delay(200 + (source.depth || 0) * 350)
                            .duration(900 + Math.min(900, linkLength))
                            .ease(d3.easeCubicOut)
                            .attr("stroke-dashoffset", 0)
                            .on("end", function () { d3.select(this).attr("stroke-dasharray", null).attr("stroke-dashoffset", null); });
                    }
                    growArabesques(linkPath.node(), rand, source.depth || 0, tgtTheme.accent);
                });

                // Tracé des cartes individuelles et des jonctions de couple
                allNodes.forEach(node => {
                    let nodeG = nodeGroup.append("g")
                        .attr("transform", `translate(${node.x}, ${node.y})`);

                    let theme = getGenTheme(node.depth || 0);
                    let chain = node.chain || [];
                    let N = Math.max(1, chain.length);
                    let totalWidth = node.totalWidth || (N * cardWidth + (N - 1) * spouseGap);
                    let startX = -totalWidth / 2;

                    // 1. Dessin de chaque carte individuelle
                    chain.forEach((person, idx) => {
                        let cardX = startX + idx * (cardWidth + spouseGap);
                        drawCard(nodeG, cardX, 0, person, theme, node.depth || 0, node.x, node.y);
                    });

                    // 2. Dessin des liaisons d'union de couple
                    if (node.unions && node.unions.length > 0) {
                        node.unions.forEach(u => {
                            let i = u.index;
                            let lineLeft = startX + i * (cardWidth + spouseGap) + cardWidth;
                            let lineRight = lineLeft + spouseGap;
                            let juncX = u.junctionX;

                            if (u.single) {
                                // Tige sous la carte d'un parent seul
                                nodeG.append("line")
                                    .attr("x1", juncX)
                                    .attr("y1", cardHeight)
                                    .attr("x2", juncX)
                                    .attr("y2", cardHeight + 15)
                                    .attr("stroke", "#d97706")
                                    .attr("stroke-width", 2);
                            } else {
                                // Ligne pointillée dorée entre conjoints
                                nodeG.append("line")
                                    .attr("x1", lineLeft)
                                    .attr("y1", cardHeight / 2)
                                    .attr("x2", lineRight)
                                    .attr("y2", cardHeight / 2)
                                    .attr("stroke", "#d97706")
                                    .attr("stroke-width", 2)
                                    .attr("stroke-dasharray", "3,3");

                                // Tige verticale vers le point de jonction
                                nodeG.append("line")
                                    .attr("x1", juncX)
                                    .attr("y1", cardHeight / 2)
                                    .attr("x2", juncX)
                                    .attr("y2", cardHeight + 15)
                                    .attr("stroke", "#d97706")
                                    .attr("stroke-width", 2);
                            }

                            // Point de jonction (anneau circulaire élégant)
                            nodeG.append("circle")
                                .attr("cx", juncX)
                                .attr("cy", cardHeight + 15)
                                .attr("r", 4.5)
                                .attr("fill", "#ffffff")
                                .attr("stroke", "#d97706")
                                .attr("stroke-width", 2.5);
                        });
                    }
                });

                // ---------------------------------------------------------------
                // Amis de la famille : rattachés à une personne de l'arbre (« ami·e de »),
                // placés à côté d'elle, sur une place libre, et reliés par un trait pointillé.
                // ---------------------------------------------------------------
                const cardRects = {};   // id → {x, y} (coin supérieur gauche, repère de l'arbre)
                allNodes.forEach(node => {
                    let chain = node.chain || [];
                    let N = Math.max(1, chain.length);
                    let totalWidth = node.totalWidth || (N * cardWidth + (N - 1) * spouseGap);
                    chain.forEach((person, idx) => {
                        if (person) cardRects[person.id] = { x: node.x - totalWidth / 2 + idx * (cardWidth + spouseGap), y: node.y };
                    });
                });

                // Points le long des liens familiaux : une carte d'ami ne doit pas se poser dessus.
                const linkPoints = [];
                linkGroup.selectAll("path").each(function () {
                    let len = this.getTotalLength ? this.getTotalLength() : 0;
                    for (let l = 0; l <= len; l += 10) {
                        let p = this.getPointAtLength(l);
                        linkPoints.push([p.x, p.y]);
                    }
                });

                function overlaps(x, y) {
                    const m = 14;
                    return Object.values(cardRects).some(r =>
                        x < r.x + cardWidth + m && x + cardWidth + m > r.x && y < r.y + cardHeight + m && y + cardHeight + m > r.y)
                        || linkPoints.some(([px, py]) => px > x - 8 && px < x + cardWidth + 8 && py > y - 8 && py < y + cardHeight + 8);
                }

                function freeSpotNear(anchor) {
                    const stepX = cardWidth + 24, stepY = cardHeight + 30;
                    let candidates = [];
                    for (let dx = -4; dx <= 4; dx++) {
                        for (let dy = -2; dy <= 4; dy++) {
                            if (!dx && !dy) continue;
                            // Préférence : en dessous et à droite, puis au plus près.
                            let cost = Math.hypot(dx * 1.1, dy) + (dy < 0 ? 1.5 : 0) + (dx < 0 ? 0.3 : 0);
                            candidates.push({ x: anchor.x + dx * stepX, y: anchor.y + dy * stepY, cost });
                        }
                    }
                    candidates.sort((a, b) => a.cost - b.cost);
                    let spot = candidates.find(c => !overlaps(c.x, c.y));
                    // Repli : tout à droite de l'arbre, à la hauteur de la personne.
                    if (!spot) {
                        let maxX = Math.max(...Object.values(cardRects).map(r => r.x));
                        spot = { x: maxX + stepX, y: anchor.y };
                    }
                    return spot;
                }

                const friendIds = [];
                let pending = Object.keys(personsMap).filter(id => personsMap[id].friend_of && !cardRects[id]);
                // Plusieurs passes : un ami peut être rattaché à un autre ami.
                for (let pass = 0; pass < 5 && pending.length; pass++) {
                    pending = pending.filter(id => {
                        let anchor = cardRects[personsMap[id].friend_of];
                        if (!anchor) return true;
                        cardRects[id] = freeSpotNear(anchor);
                        personsMap[id]._friend = true;
                        friendIds.push(id);
                        return false;
                    });
                }

                friendIds.forEach(id => {
                    let a = cardRects[personsMap[id].friend_of], f = cardRects[id];
                    let x1 = a.x + cardWidth / 2, y1 = a.y + cardHeight / 2;
                    let x2 = f.x + cardWidth / 2, y2 = f.y + cardHeight / 2;
                    // Le trait part du bord de la carte la plus proche (dessous, dessus ou côté).
                    if (Math.abs(y2 - y1) > cardHeight) {
                        y1 += (y2 > y1 ? 1 : -1) * cardHeight / 2;
                        y2 += (y2 > y1 ? -1 : 1) * cardHeight / 2;
                    } else {
                        x1 += (x2 > x1 ? 1 : -1) * cardWidth / 2;
                        x2 += (x2 > x1 ? -1 : 1) * cardWidth / 2;
                    }
                    let my = (y1 + y2) / 2;
                    linkGroup.append("path")
                        .attr("class", "hlraiz-friend-link")
                        .attr("d", `M ${x1} ${y1} C ${x1} ${my}, ${x2} ${my}, ${x2} ${y2}`)
                        .attr("fill", "none")
                        .attr("stroke", friendTheme.accent)
                        .attr("stroke-width", 2)
                        .attr("stroke-dasharray", "2,5")
                        .attr("stroke-linecap", "round");
                    drawCard(nodeGroup, f.x, f.y, personsMap[id], friendTheme, 'friend', 0, 0);
                });

                if (friendIds.length && legendContainer) {
                    let item = document.createElement("div");
                    item.className = "hlraiz-legend-item";
                    item.style.backgroundColor = friendTheme.bg;
                    item.style.color = friendTheme.text;
                    item.style.border = `1px dashed ${friendTheme.accent}`;
                    item.innerHTML = `<span class="hlraiz-legend-dot" style="background-color: ${friendTheme.accent}"></span>${escapeHtml(friendTheme.label)}`;
                    legendContainer.appendChild(item);
                }

                function drawCard(container, x, y, person, theme, depth, originX = 0, originY = 0) {
                    if (!person) return;

                    let card = container.append("g")
                        .attr("transform", `translate(${x}, ${y})`)
                        .attr("class", "hlraiz-person-card");

                    // Carte du membre connecté : halo doré et étiquette « C'est toi ! »
                    let isMe = data.me && person.id === data.me;
                    if (isMe) {
                        card.classed("hlraiz-is-me", true);
                        if (!myCardPosition) myCardPosition = { x: originX + x, y: originY + y };
                        // Contour fixe dans l'arbre ; le remplissage pulsant est sur le calque d'arrière-plan
                        card.append("rect")
                            .attr("class", "hlraiz-me-halo")
                            .attr("x", -6)
                            .attr("y", -6)
                            .attr("width", cardWidth + 12)
                            .attr("height", cardHeight + 12)
                            .attr("rx", 13)
                            .attr("fill", "none")
                            .attr("stroke", "#f59e0b")
                            .attr("stroke-width", 2.5);
                        gBack.append("rect")
                            .attr("class", "hlraiz-me-glow")
                            .attr("x", originX + x - 6)
                            .attr("y", originY + y - 6)
                            .attr("width", cardWidth + 12)
                            .attr("height", cardHeight + 12)
                            .attr("rx", 13)
                            .attr("fill", "#fde68a")
                            .attr("fill-opacity", 0.55);
                    }

                    // Tooltip natif SVG
                    let tooltipText = person.name || '';
                    if (person.birth_date) tooltipText += '\n' + sprintf(__('Born: %s', 'hastalaraiz'), formatDate(person.birth_date, person.birth_approx));
                    if (person.death_date) tooltipText += '\n' + sprintf(__('Died: %s', 'hastalaraiz'), formatDate(person.death_date, person.death_approx));
                    card.append("title").text(tooltipText);
                    if (personsMap[person.id]) personsMap[person.id]._depth = depth; // pour la navigation entre fiches
                    card.on("click", (event) => {
                        if (event.defaultPrevented) return; // fin d'un glisser-déposer
                        openPersonDetail(person.id, theme, depth);
                    });

                    // Fond de la carte avec ombre portée
                    card.append("rect")
                        .attr("width", cardWidth)
                        .attr("height", cardHeight)
                        .attr("rx", 8)
                        .attr("fill", "#ffffff")
                        .attr("stroke", theme.border)
                        .attr("stroke-width", 1.4)
                        .attr("filter", "url(#hlraiz-card-shadow)");

                    // Bandeau supérieur coloré de la génération
                    card.append("path")
                        .attr("d", `M 0 8 Q 0 0 8 0 L ${cardWidth - 8} 0 Q ${cardWidth} 0 ${cardWidth} 8 L ${cardWidth} 4 L 0 4 Z`)
                        .attr("fill", theme.accent);

                    if (isMe) {
                        let tagW = 58;
                        let tag = card.append("g").attr("transform", `translate(${(cardWidth - tagW) / 2}, -19)`);
                        tag.append("rect")
                            .attr("width", tagW)
                            .attr("height", 15)
                            .attr("rx", 7.5)
                            .attr("fill", "#f59e0b");
                        tag.append("text")
                            .attr("x", tagW / 2)
                            .attr("y", 10.8)
                            .attr("text-anchor", "middle")
                            .attr("font-size", "9px")
                            .attr("font-weight", "800")
                            .attr("fill", "#ffffff")
                            .text(__('That’s you!', 'hastalaraiz'));
                    }

                    // Lien de parenté avec le membre connecté : étiquette posée sur le bord supérieur
                    let kin = kinshipLabel(person.id);
                    if (kin) {
                        let kinW = Math.min(cardWidth - 10, Math.round(kin.length * 5 + 16));
                        let kinTag = card.append("g")
                            .attr("class", "hlraiz-kin-tag")
                            .attr("transform", `translate(${(cardWidth - kinW) / 2}, -8)`);
                        kinTag.append("rect")
                            .attr("width", kinW)
                            .attr("height", 14)
                            .attr("rx", 7)
                            .attr("fill", theme.bg)
                            .attr("stroke", theme.accent)
                            .attr("stroke-width", 1);
                        kinTag.append("text")
                            .attr("x", kinW / 2)
                            .attr("y", 10)
                            .attr("text-anchor", "middle")
                            .attr("font-size", "8.5px")
                            .attr("font-weight", "700")
                            .attr("fill", theme.text)
                            .text(kin);
                    }

                    // Badge de génération discret en haut à droite
                    let badgeText = depth === 'friend' ? '♥' : sprintf(/* translators: %d: generation number (short badge). */ __('G%d', 'hastalaraiz'), depth + 1);
                    let badgeW = 22;
                    let badgeH = 12;
                    let badgeX = cardWidth - badgeW - 5;
                    let badgeY = 6;
                    
                    card.append("rect")
                        .attr("x", badgeX)
                        .attr("y", badgeY)
                        .attr("width", badgeW)
                        .attr("height", badgeH)
                        .attr("rx", 4)
                        .attr("fill", theme.bg)
                        .attr("stroke", theme.border)
                        .attr("stroke-width", 0.8);

                    card.append("text")
                        .attr("x", badgeX + badgeW / 2)
                        .attr("y", badgeY + 9)
                        .attr("text-anchor", "middle")
                        .attr("font-size", "8px")
                        .attr("font-weight", "700")
                        .attr("fill", theme.text)
                        .text(badgeText);

                    // Vignette photo avec masque rectangulaire ou placeholder
                    if (person.photo) {
                        card.append("image")
                            .attr("href", person.photo)
                            .attr("xlink:href", person.photo)
                            .attr("x", avatarX)
                            .attr("y", avatarY)
                            .attr("width", avatarSize)
                            .attr("height", avatarSize)
                            .attr("preserveAspectRatio", "xMidYMid slice")
                            .attr("clip-path", "url(#hlraiz-avatar-clip)");

                        // Anneau de bordure autour de la photo
                        card.append("rect")
                            .attr("x", avatarX)
                            .attr("y", avatarY)
                            .attr("width", avatarSize)
                            .attr("height", avatarSize)
                            .attr("rx", avatarRadius)
                            .attr("ry", avatarRadius)
                            .attr("fill", "none")
                            .attr("stroke", theme.accent)
                            .attr("stroke-width", 1.4);
                    } else {
                        // Avatar de substitution stylisé avec couleur de génération
                        card.append("rect")
                            .attr("x", avatarX)
                            .attr("y", avatarY)
                            .attr("width", avatarSize)
                            .attr("height", avatarSize)
                            .attr("rx", avatarRadius)
                            .attr("ry", avatarRadius)
                            .attr("fill", theme.bg)
                            .attr("stroke", theme.border)
                            .attr("stroke-width", 1.2);

                        let initial = person.name ? person.name.trim().charAt(0).toUpperCase() : "?";
                        card.append("text")
                            .attr("x", avatarX + avatarSize / 2)
                            .attr("y", avatarY + avatarSize / 2 + 5)
                            .attr("text-anchor", "middle")
                            .attr("font-size", "14px")
                            .attr("font-weight", "700")
                            .attr("fill", theme.accent)
                            .text(initial);
                    }

                    // Nom de l'individu
                    let displayName = person.name || __('Unknown', 'hastalaraiz');
                    if (displayName.length > 11) {
                        displayName = displayName.substring(0, 10) + '…';
                    }

                    card.append("text")
                        .attr("x", textStartX)
                        .attr("y", 22)
                        .attr("font-size", "11.5px")
                        .attr("font-weight", "600")
                        .attr("fill", "#0f172a")
                        .text(displayName);

                    // Date de naissance
                    let birthText = person.birth_date ? `° ${formatDate(person.birth_date, person.birth_approx, true)}` : bornUnknownLabel(person);
                    if (birthText.length > 13) {
                        birthText = birthText.substring(0, 11) + '…';
                    }

                    card.append("text")
                        .attr("x", textStartX)
                        .attr("y", 38)
                        .attr("font-size", "9.5px")
                        .attr("font-weight", "400")
                        .attr("fill", "#64748b")
                        .text(birthText);
                }

                function escapeHtml(str) {
                    return String(str == null ? '' : str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
                }

                function getRelatives(personId) {
                    let parents = [], spouses = [], children = [], siblings = [];
                    families.forEach(f => {
                        let fParents = [f.parent_1, f.parent_2].filter(Boolean);
                        if (fParents.includes(personId)) {
                            fParents.forEach(id => { if (id !== personId) spouses.push(id); });
                            children.push(...(f.children || []));
                        }
                        if ((f.children || []).includes(personId)) {
                            parents.push(...fParents);
                            siblings.push(...f.children.filter(id => id !== personId));
                        }
                    });
                    const uniq = arr => [...new Set(arr)].filter(id => personsMap[id]);
                    let friendOf = personsMap[personId] && personsMap[personId].friend_of ? [personsMap[personId].friend_of] : [];
                    let friends = Object.keys(personsMap).filter(id => personsMap[id].friend_of === personId);
                    return { parents: uniq(parents), spouses: uniq(spouses), siblings: uniq(siblings), children: uniq(children), friendOf: uniq(friendOf), friends: uniq(friends) };
                }

                const overlayEl = document.getElementById("hlraiz-detail-overlay");
                const contentEl = document.getElementById("hlraiz-detail-content");
                const closeBtn = document.getElementById("hlraiz-detail-close");

                function closePersonDetail() {
                    overlayEl.classList.remove("is-open");
                    overlayEl.setAttribute("aria-hidden", "true");
                }

                function openPersonDetail(personId, theme, depth) {
                    let person = personsMap[personId];
                    if (!person) return;
                    if (!theme) {
                        depth = person._depth;
                        theme = depth !== undefined ? getGenTheme(depth) : { accent: '#64748b', bg: '#f1f5f9' };
                    }

                    let panel = overlayEl.querySelector(".hlraiz-detail-panel");
                    panel.style.setProperty("--hlraiz-accent", theme.accent);
                    panel.style.setProperty("--hlraiz-bg", theme.bg);

                    let photoSrc = person.photo_large || person.photo;
                    let photoHtml = photoSrc
                        ? `<img class="hlraiz-detail-photo" src="${escapeHtml(photoSrc)}" alt="">`
                        : `<div class="hlraiz-detail-photo hlraiz-detail-initial">${escapeHtml((person.name || '?').trim().charAt(0).toUpperCase())}</div>`;

                    let dates = [];
                    if (person.birth_date) dates.push(sprintf(escapeHtml(__('Born: %s', 'hastalaraiz')), `<strong>${escapeHtml(formatDate(person.birth_date, person.birth_approx))}</strong>`));
                    if (person.death_date) dates.push(sprintf(escapeHtml(__('Died: %s', 'hastalaraiz')), `<strong>${escapeHtml(formatDate(person.death_date, person.death_approx))}</strong>`));

                    let rel = getRelatives(personId);
                    const section = (title, ids) => ids.length ? `
                        <div class="hlraiz-detail-section">
                            <h4>${title}</h4>
                            <div class="hlraiz-detail-links">
                                ${ids.map(id => `<button type="button" data-person="${escapeHtml(id)}">${escapeHtml(personsMap[id].name)}</button>`).join('')}
                            </div>
                        </div>` : '';

                    contentEl.innerHTML = `
                        <div class="hlraiz-detail-head">
                            ${photoHtml}
                            <div>
                                <h3 class="hlraiz-detail-name" id="hlraiz-detail-name">${escapeHtml(person.name || __('Unknown', 'hastalaraiz'))}</h3>
                                ${kinshipLabel(personId) ? `<span class="hlraiz-detail-gen hlraiz-detail-kin">${escapeHtml(kinshipLabel(personId))}</span>` : ''}
                                ${depth !== undefined ? `<span class="hlraiz-detail-gen">${escapeHtml(theme.label || '')}</span>` : ''}
                                ${data.me && personId === data.me ? `<span class="hlraiz-detail-me">${escapeHtml(__('That’s you!', 'hastalaraiz'))}</span>` : ''}
                            </div>
                        </div>
                        <p class="hlraiz-detail-dates">${dates.length ? dates.join('<br>') : escapeHtml(__('Dates unknown', 'hastalaraiz'))}</p>
                        ${section(escapeHtml(__('Parents', 'hastalaraiz')), rel.parents)}
                        ${section(escapeHtml(__('Partner(s)', 'hastalaraiz')), rel.spouses)}
                        ${section(escapeHtml(__('Siblings', 'hastalaraiz')), rel.siblings)}
                        ${section(escapeHtml(__('Children', 'hastalaraiz')), rel.children)}
                        ${section(escapeHtml(__('Friend of', 'hastalaraiz')), rel.friendOf)}
                        ${section(escapeHtml(__('Friends', 'hastalaraiz')), rel.friends)}
                        ${person.bio ? `<div class="hlraiz-detail-section"><h4>${escapeHtml(__('Biography', 'hastalaraiz'))}</h4><div class="hlraiz-detail-bio">${person.bio}</div></div>` : ''}
                        ${person.permalink ? `<a class="hlraiz-detail-permalink" href="${escapeHtml(person.permalink)}">${escapeHtml(__('View full page →', 'hastalaraiz'))}</a>` : ''}
                    `;

                    contentEl.querySelectorAll("[data-person]").forEach(btn => {
                        btn.addEventListener("click", () => openPersonDetail(btn.dataset.person));
                    });

                    overlayEl.classList.add("is-open");
                    overlayEl.setAttribute("aria-hidden", "false");
                    closeBtn.focus();
                }

                closeBtn.onclick = closePersonDetail;
                overlayEl.onclick = (event) => { if (event.target === overlayEl) closePersonDetail(); };
                document.addEventListener("keydown", (event) => {
                    if (event.key === "Escape" && overlayEl.classList.contains("is-open")) closePersonDetail();
                });

                // Vue initiale : l'arbre entier, centré dans le cadre (sans dépasser le zoom 0.85).
                // Les décorations (fleurs, feuilles) sont exclues du calcul pour ne cadrer que l'arbre.
                function fitTransform() {
                    let rect = svg.node().getBoundingClientRect();
                    let w = rect.width || 900, h = rect.height || 780;
                    let b = linkGroup.node().getBBox(), n = nodeGroup.node().getBBox();
                    let x0 = Math.min(b.x, n.x), y0 = Math.min(b.y, n.y);
                    let x1 = Math.max(b.x + b.width, n.x + n.width), y1 = Math.max(b.y + b.height, n.y + n.height);
                    let pad = 24, toolbar = 64; // marge, et place pour la barre d'outils à droite
                    let k = Math.min((w - pad * 2 - toolbar) / (x1 - x0 || 1), (h - pad * 2) / (y1 - y0 || 1), 0.85);
                    k = Math.max(k, zoom.scaleExtent()[0]);
                    return d3.zoomIdentity
                        .translate((w - toolbar) / 2 - ((x0 + x1) / 2) * k, h / 2 - ((y0 + y1) / 2) * k)
                        .scale(k);
                }
                // Petit écran : l'arbre entier serait illisible. On cadre la carte du membre connecté
                // (ou le haut de l'arbre) à une taille où les noms se lisent ; ⤢ montre toujours tout.
                function readableTransform() {
                    let rect = svg.node().getBoundingClientRect();
                    let w = rect.width || 360, h = rect.height || 600;
                    let fit = fitTransform();
                    if (w >= 640 || fit.k >= 0.6) return fit;
                    let k = 0.75, cx, cy;
                    if (myCardPosition) {
                        cx = myCardPosition.x + cardWidth / 2;
                        cy = myCardPosition.y + cardHeight / 2;
                    } else {
                        let n = nodeGroup.node().getBBox();
                        cx = n.x + n.width / 2;
                        cy = n.y + h / (2 * k) - 24 / k;
                    }
                    return d3.zoomIdentity.translate(w / 2 - cx * k, h / 2 - cy * k).scale(k);
                }
                const initialTransform = readableTransform();
                svg.call(zoom.transform, initialTransform);

                // Boutons de la barre d'outils
                const btnZoomIn = document.getElementById("hlraiz-btn-zoom-in");
                const btnZoomOut = document.getElementById("hlraiz-btn-zoom-out");
                const btnZoomReset = document.getElementById("hlraiz-btn-zoom-reset");

                if (btnZoomIn) {
                    btnZoomIn.onclick = () => svg.transition().duration(250).call(zoom.scaleBy, 1.25);
                }
                if (btnZoomOut) {
                    btnZoomOut.onclick = () => svg.transition().duration(250).call(zoom.scaleBy, 0.8);
                }
                if (btnZoomReset) {
                    btnZoomReset.onclick = () => svg.transition().duration(400).call(zoom.transform, fitTransform());
                }

                // Plein écran : l'arbre occupe tout l'écran et se manipule librement au doigt.
                const btnFullscreen = document.getElementById("hlraiz-btn-fullscreen");
                if (btnFullscreen && wrapperEl) {
                    const setFullscreen = (on) => {
                        wrapperEl.classList.toggle("hlraiz-is-fullscreen", on);
                        document.documentElement.classList.toggle("hlraiz-noscroll", on);
                        btnFullscreen.setAttribute("aria-pressed", on ? "true" : "false");
                        btnFullscreen.title = on ? __('Exit full screen', 'hastalaraiz') : __('Full screen', 'hastalaraiz');
                        requestAnimationFrame(() => svg.transition().duration(300).call(zoom.transform, readableTransform()));
                    };
                    btnFullscreen.onclick = () => setFullscreen(!wrapperEl.classList.contains("hlraiz-is-fullscreen"));
                    document.addEventListener("keydown", (e) => {
                        if (e.key === "Escape" && wrapperEl.classList.contains("hlraiz-is-fullscreen")
                            && !overlayEl.classList.contains("is-open")) {
                            setFullscreen(false);
                        }
                    });
                }

                // « Me trouver » : centre l'arbre sur la carte du membre connecté
                const btnFindMe = document.getElementById("hlraiz-btn-find-me");
                if (btnFindMe && myCardPosition) {
                    btnFindMe.style.display = "";
                    btnFindMe.onclick = () => {
                        let rect = svg.node().getBoundingClientRect();
                        let k = 1.15;
                        let t = d3.zoomIdentity
                            .translate(rect.width / 2 - (myCardPosition.x + cardWidth / 2) * k, rect.height / 2 - (myCardPosition.y + cardHeight / 2) * k)
                            .scale(k);
                        svg.transition().duration(700).call(zoom.transform, t);
                    };
                }

                // Export PDF vectoriel de l'arbre entier (bibliothèques chargées au premier clic)
                function loadScript(src) {
                    return new Promise((resolve, reject) => {
                        let el = document.createElement("script");
                        el.src = src;
                        el.onload = resolve;
                        el.onerror = () => reject(new Error("Chargement impossible : " + src));
                        document.head.appendChild(el);
                    });
                }

                async function exportTreePdf() {
                    if (!window.jspdf) {
                        await loadScript(hlraizSettings.jspdfUrl);
                    }
                    if (!window.jspdf.jsPDF.API.svg) {
                        await loadScript(hlraizSettings.svg2pdfUrl);
                    }

                    // Copie du SVG cadrée sur l'arbre complet, indépendamment du zoom courant
                    const margin = 30;
                    // Cadre calculé sur les liens et les cartes, sans le fond (immense) ni les arabesques
                    let lb = linkGroup.node().getBBox(), nb = nodeGroup.node().getBBox();
                    let bx0 = Math.min(lb.x, nb.x), by0 = Math.min(lb.y, nb.y);
                    let bbox = { x: bx0, y: by0,
                        width: Math.max(lb.x + lb.width, nb.x + nb.width) - bx0,
                        height: Math.max(lb.y + lb.height, nb.y + nb.height) - by0 };
                    let width = bbox.width + margin * 2;
                    let height = bbox.height + margin * 2;

                    let clone = svg.node().cloneNode(true);
                    clone.setAttribute("width", width);
                    clone.setAttribute("height", height);
                    clone.setAttribute("viewBox", `0 0 ${width} ${height}`);
                    clone.querySelector("g.world").setAttribute("transform", `translate(${margin - bbox.x}, ${margin - bbox.y})`);
                    clone.querySelectorAll("title").forEach(t => t.remove());
                    // Les arabesques animées n'ont pas leur place sur papier ; liens tracés en entier
                    // Le halo pulsant vit sur le calque d'arrière-plan : on remet un remplissage fixe sur papier
                    clone.querySelectorAll("rect.hlraiz-me-halo").forEach(r => {
                        r.setAttribute("fill", "#fde68a");
                        r.setAttribute("fill-opacity", "0.55");
                    });
                    clone.querySelectorAll("path.hlraiz-tree-link").forEach(p => {
                        p.removeAttribute("stroke-dasharray");
                        p.removeAttribute("stroke-dashoffset");
                    });

                    // svg2pdf ne sait pas tracer un trait en dégradé : chaque lien prend la couleur
                    // médiane de son dégradé (mélange des teintes parent et enfant)
                    clone.querySelectorAll("path.hlraiz-tree-link").forEach(path => {
                        let match = /url\(#([^)]+)\)/.exec(path.getAttribute("stroke") || "");
                        let grad = match && clone.querySelector(`[id="${match[1]}"]`);
                        if (!grad) return;
                        let colors = Array.from(grad.querySelectorAll("stop")).map(st => d3.color(st.getAttribute("stop-color")));
                        let solid = colors.length > 1 ? d3.interpolateRgb(colors[0], colors[colors.length - 1])(0.5) : colors[0];
                        if (solid) path.setAttribute("stroke", d3.color(solid).formatHex());
                    });

                    // svg2pdf a besoin que la copie soit dans le document pour calculer les styles
                    let holder = document.createElement("div");
                    holder.style.cssText = "position: fixed; left: -100000px; top: 0;";
                    holder.appendChild(clone);
                    document.body.appendChild(holder);

                    try {
                        const { jsPDF } = window.jspdf;
                        let doc = new jsPDF({
                            orientation: width > height ? "landscape" : "portrait",
                            unit: "pt",
                            format: [ width, height ]
                        });
                        await doc.svg(clone, { x: 0, y: 0, width: width, height: height });
                        doc.save("arbre-genealogique.pdf");
                    } finally {
                        holder.remove();
                    }
                }

                const btnExportPdf = document.getElementById("hlraiz-btn-export-pdf");
                if (btnExportPdf) {
                    btnExportPdf.onclick = () => {
                        btnExportPdf.disabled = true;
                        btnExportPdf.textContent = "…";
                        exportTreePdf()
                            .catch(err => {
                                console.error("Erreur export PDF :", err);
                                alert(sprintf(__('PDF export failed: %s', 'hastalaraiz'), err.message));
                            })
                            .finally(() => {
                                btnExportPdf.disabled = false;
                                btnExportPdf.textContent = "PDF";
                            });
                    };
                }
            }
        }

        if (document.readyState === "complete" || document.readyState === "interactive") {
            initGenealogyTree();
        } else {
            window.addEventListener("DOMContentLoaded", initGenealogyTree);
            window.addEventListener("load", initGenealogyTree);
        }
    })();
