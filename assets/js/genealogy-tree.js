    (function() {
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
                            loadingEl.innerText = "Aucun individu trouvé.";
                            loadingEl.style.display = "block";
                        }
                        return;
                    }

                    try {
                        renderTree(data);
                    } catch (e) {
                        console.error("Erreur lors de la génération de l'arbre :", e);
                        if (loadingEl) {
                            loadingEl.innerText = "Erreur d'affichage : " + e.message;
                            loadingEl.style.display = "block";
                        }
                    }
                })
                .catch(err => {
                    console.error("Erreur API :", err);
                    if (loadingEl) {
                        loadingEl.innerText = "Impossible de charger les données généalogiques.";
                        loadingEl.style.display = "block";
                    }
                });

            function renderTree(data) {
                const svg = d3.select("#hlraiz-genealogy-svg");
                svg.selectAll("*").remove();

                const gWorld = svg.append("g").attr("class", "world");
                const zoom = d3.zoom()
                    .scaleExtent([0.05, 3])
                    .on("zoom", (event) => gWorld.attr("transform", event.transform));

                svg.call(zoom);

                // Palette de couleurs distinctes par génération
                const generationThemes = [
                    { accent: '#2563eb', bg: '#eff6ff', border: '#bfdbfe', text: '#1e40af', label: 'Génération I' },   // Bleu Royal
                    { accent: '#059669', bg: '#ecfdf5', border: '#a7f3d0', text: '#065f46', label: 'Génération II' },  // Émeraude
                    { accent: '#d97706', bg: '#fffbeb', border: '#fde68a', text: '#92400e', label: 'Génération III' }, // Ambre
                    { accent: '#7c3aed', bg: '#f5f3ff', border: '#ddd6fe', text: '#5b21b6', label: 'Génération IV' },  // Pourpre
                    { accent: '#db2777', bg: '#fdf2f8', border: '#fbcfe8', text: '#9d174d', label: 'Génération V' },   // Framboise
                    { accent: '#0891b2', bg: '#ecfeff', border: '#a5f3fc', text: '#155e75', label: 'Génération VI' }   // Cyan
                ];

                function getGenTheme(depth) {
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
                const nodeGroup = gWorld.append("g").attr("class", "nodes");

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

                    linkGroup.append("path")
                        .attr("class", "hlraiz-tree-link")
                        .attr("d", curvePath)
                        .attr("fill", "none")
                        .attr("stroke", `url(#${linkGradId})`)
                        .attr("stroke-width", (2 + rand() * 0.8).toFixed(2))
                        .attr("stroke-linecap", "round")
                        .attr("stroke-opacity", 0.85);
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
                        card.append("rect")
                            .attr("class", "hlraiz-me-halo")
                            .attr("x", -6)
                            .attr("y", -6)
                            .attr("width", cardWidth + 12)
                            .attr("height", cardHeight + 12)
                            .attr("rx", 13)
                            .attr("fill", "#fde68a")
                            .attr("fill-opacity", 0.55)
                            .attr("stroke", "#f59e0b")
                            .attr("stroke-width", 2.5);
                    }

                    // Tooltip natif SVG
                    let tooltipText = person.name || '';
                    if (person.birth_date) tooltipText += `\nNaissance : ${person.birth_date}`;
                    if (person.death_date) tooltipText += `\nDécès : ${person.death_date}`;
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
                            .text("C'est toi !");
                    }

                    // Badge de génération discret en haut à droite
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
                        .text(`G${depth + 1}`);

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
                    let displayName = person.name || 'Inconnu';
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
                    let birthText = person.birth_date ? `° ${person.birth_date}` : 'Né(e) : —';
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
                    return { parents: uniq(parents), spouses: uniq(spouses), siblings: uniq(siblings), children: uniq(children) };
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
                    if (person.birth_date) dates.push(`Naissance : <strong>${escapeHtml(person.birth_date)}</strong>`);
                    if (person.death_date) dates.push(`Décès : <strong>${escapeHtml(person.death_date)}</strong>`);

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
                                <h3 class="hlraiz-detail-name" id="hlraiz-detail-name">${escapeHtml(person.name || 'Inconnu')}</h3>
                                ${depth !== undefined ? `<span class="hlraiz-detail-gen">${escapeHtml(theme.label || '')}</span>` : ''}
                                ${data.me && personId === data.me ? `<span class="hlraiz-detail-me">C'est toi !</span>` : ''}
                            </div>
                        </div>
                        <p class="hlraiz-detail-dates">${dates.length ? dates.join('<br>') : 'Dates inconnues'}</p>
                        ${section('Parents', rel.parents)}
                        ${section('Conjoint(s)', rel.spouses)}
                        ${section('Frères et sœurs', rel.siblings)}
                        ${section('Enfants', rel.children)}
                        ${person.bio ? `<div class="hlraiz-detail-section"><h4>Biographie</h4><div class="hlraiz-detail-bio">${person.bio}</div></div>` : ''}
                        ${person.permalink ? `<a class="hlraiz-detail-permalink" href="${escapeHtml(person.permalink)}">Voir la page complète →</a>` : ''}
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

                // Centrage et zoom automatique au chargement
                let containerRect = svg.node().getBoundingClientRect();
                let containerWidth = containerRect.width || 900;
                let initialX = containerWidth / 2 - (rootNode.x || 0);
                const initialTransform = d3.zoomIdentity.translate(initialX, 50).scale(0.85);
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
                    btnZoomReset.onclick = () => svg.transition().duration(400).call(zoom.transform, initialTransform);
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
                    let bbox = gWorld.node().getBBox();
                    let width = bbox.width + margin * 2;
                    let height = bbox.height + margin * 2;

                    let clone = svg.node().cloneNode(true);
                    clone.setAttribute("width", width);
                    clone.setAttribute("height", height);
                    clone.setAttribute("viewBox", `0 0 ${width} ${height}`);
                    clone.querySelector("g.world").setAttribute("transform", `translate(${margin - bbox.x}, ${margin - bbox.y})`);
                    clone.querySelectorAll("title").forEach(t => t.remove());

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
                                alert("L'export PDF a échoué : " + err.message);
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
