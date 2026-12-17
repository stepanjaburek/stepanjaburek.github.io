(function () {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var W = 960;
  var H = 412;
  var MORPH_MS = 650;
  var POINTER_FIELD = 64;
  var POINTER_DRIFT = 4.6;
  var NODE_R = 9;

  var CANONICAL_FIELDS = [
    {
      slug: 'comparative-politics-ir',
      name: 'Comparative Politics & IR',
      short: 'Comp. Politics & IR',
      aliases: ['comparative politics & ir', 'comparative politics and ir', 'ir', 'comparative politics', 'international relations/ipe', 'ir/ipe', 'ipe', 'eu/ir']
    },
    {
      slug: 'political-ideology',
      name: 'Political Ideology',
      short: 'Political Ideology',
      aliases: ['political ideology', 'ideology']
    },
    {
      slug: 'methods-data',
      name: 'Methods & Data',
      short: 'Methods & Data',
      aliases: ['methods & data', 'methods and data', 'methods', 'methodology', 'data', 'datasets']
    },
    {
      slug: 'science-of-science',
      name: 'Science of Science',
      short: 'Science of Science',
      aliases: ['science of science']
    }
  ];

  // Balanced organic 2x2 constellation for Stepan's 4 fields:
  // Substantive fields top, Methods & Data / Science of Science bottom
  var CANONICAL_MAP_ANCHORS = {
    'comparative-politics-ir': { x: 280, y: 118, labelPos: 'top' },
    'political-ideology': { x: 675, y: 124, labelPos: 'top' },
    'methods-data': { x: 300, y: 292, labelPos: 'bottom' },
    'science-of-science': { x: 660, y: 288, labelPos: 'bottom' }
  };

  var EXTRA_COLOR_VARS = ['--rmap-f-extra-1', '--rmap-f-extra-2'];

  function slugify(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function el(tag, attrs, parent) {
    var node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (var k in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, k)) {
          node.setAttribute(k, attrs[k]);
        }
      }
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  function htmlEl(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function normalizeField(rawField) {
    var raw = String(rawField || 'Other').trim();
    var low = raw.toLowerCase();
    for (var i = 0; i < CANONICAL_FIELDS.length; i++) {
      var cf = CANONICAL_FIELDS[i];
      if (cf.name.toLowerCase() === low || cf.aliases.indexOf(low) !== -1) {
        return { slug: cf.slug, name: cf.name, short: cf.short, colorVar: '--rmap-f-' + cf.slug, order: i };
      }
    }
    var sl = slugify(raw) || 'other';
    return { slug: sl, name: raw, short: raw, colorVar: EXTRA_COLOR_VARS[0], order: 99 };
  }

  function normalizeStatus(rawStatus) {
    var st = String(rawStatus || 'wp').trim().toLowerCase();
    if (st === 'published' || st === 'published in journal' || st === 'accepted') {
      return { key: 'published', label: st === 'accepted' ? 'Accepted' : 'Published' };
    }
    if (st === 'minor revisions' || st === 'minor revision' || st === 'r&r' || st === 'revise and resubmit' || st === 'revise & resubmit') {
      return { key: 'revisions', label: st.indexOf('minor') !== -1 ? 'Minor Revisions' : 'R&R' };
    }
    if (st === 'preprint') {
      return { key: 'wp', label: 'Preprint' };
    }
    return { key: 'wp', label: 'Working Paper' };
  }

  function resolveAssetUrl(path, baseUrl) {
    if (!path) return '';
    if (/^(https?:|data:|blob:|\/|file:)/i.test(path)) return path;
    var base = baseUrl || '/';
    if (!base.endsWith('/')) base += '/';
    return base + path.replace(/^\/+/, '');
  }

  function buildShortTitle(title, shortTitle) {
    if (shortTitle && String(shortTitle).trim()) return String(shortTitle).trim();
    var clean = String(title || '').split(':')[0].trim();
    if (clean.length <= 28) return clean;
    return clean.slice(0, 26).replace(/\s+\S*$/, '') + '…';
  }

  function parsePayload(raw) {
    var me = raw.me || 'Štěpán Jabůrek';
    var coauthorUrls = raw.coauthors || {};
    var coauthorUrlsLower = {};
    Object.keys(coauthorUrls).forEach(function (k) {
      coauthorUrlsLower[k.toLowerCase()] = coauthorUrls[k];
    });

    function lookupCoauthorUrl(name) {
      return coauthorUrls[name] || coauthorUrlsLower[String(name || '').toLowerCase()] || '';
    }

    var items = [];
    var rawPapers = Array.isArray(raw.papers) ? raw.papers : [];
    var rawDatasets = Array.isArray(raw.datasets) ? raw.datasets : [];

    function ingest(entry, kind) {
      if (!entry || !entry.title) return;
      var effectiveKind = (entry.type && String(entry.type).toLowerCase() === 'dataset') ? 'dataset' : kind;
      var fInfo = normalizeField(entry.field || (effectiveKind === 'dataset' ? 'Methods & Data' : 'Other'));
      var st = normalizeStatus(entry.status);
      var id = entry.id ? String(entry.id).trim() : slugify(entry.title);
      var authors = Array.isArray(entry.authors) ? entry.authors.slice() : [];
      var coauthors = authors.filter(function (a) { return a && a !== me; });
      var year = parseInt(entry.year, 10) || new Date().getFullYear();
      var tags = Array.isArray(entry.tags) ? entry.tags.filter(Boolean).map(String) : [];
      var hasRelatedKey = Array.isArray(entry.related);
      var related = hasRelatedKey ? entry.related.filter(Boolean).map(String) : [];
      var summary = entry.summary || entry.abstract || entry.description || '';

      items.push({
        idx: items.length,
        id: id,
        kind: effectiveKind,
        title: String(entry.title),
        shortTitle: buildShortTitle(entry.title, entry.short_title),
        authors: authors,
        coauthors: coauthors,
        isSolo: coauthors.length === 0,
        year: year,
        fieldSlug: fInfo.slug,
        fieldName: fInfo.name,
        fieldShort: fInfo.short,
        fieldOrder: fInfo.order,
        colorVar: fInfo.colorVar,
        statusKey: st.key,
        statusLabel: st.label,
        venue: entry.venue ? String(entry.venue) : '',
        link: entry.link ? String(entry.link) : '',
        pdf: entry.pdf ? String(entry.pdf) : '',
        doi: entry.doi ? String(entry.doi) : '',
        code: entry.code ? String(entry.code) : '',
        image: entry.image ? String(entry.image) : '',
        tags: tags,
        tagsLower: tags.map(function (t) { return t.toLowerCase(); }),
        hasRelatedKey: hasRelatedKey,
        related: related,
        summary: String(summary).trim()
      });
    }

    rawPapers.forEach(function (p) { ingest(p, 'paper'); });
    rawDatasets.forEach(function (d) { ingest(d, 'dataset'); });

    // Discover active fields sorted canonically
    var fieldMap = {};
    var fields = [];
    items.forEach(function (it) {
      if (!fieldMap[it.fieldSlug]) {
        var extraIdx = Math.max(0, fields.length - CANONICAL_FIELDS.length);
        var colorVar = it.fieldOrder < CANONICAL_FIELDS.length
          ? it.colorVar
          : EXTRA_COLOR_VARS[extraIdx % EXTRA_COLOR_VARS.length];
        fieldMap[it.fieldSlug] = {
          slug: it.fieldSlug,
          name: it.fieldName,
          short: it.fieldShort,
          order: it.fieldOrder,
          colorVar: colorVar,
          items: []
        };
        fields.push(fieldMap[it.fieldSlug]);
      }
      fieldMap[it.fieldSlug].items.push(it);
      it.colorVar = fieldMap[it.fieldSlug].colorVar;
    });

    fields.sort(function (a, b) {
      if (a.order !== b.order) return a.order - b.order;
      return a.name.localeCompare(b.name);
    });
    fields.forEach(function (f, i) {
      f.idx = i;
      f.items.forEach(function (it) { it.fieldIdx = i; });
    });

    // Build conceptual / topic similarity edges
    var byId = {};
    items.forEach(function (it) { byId[it.id] = it; });

    var candidateEdges = [];
    for (var i = 0; i < items.length; i++) {
      for (var j = i + 1; j < items.length; j++) {
        var a = items[i];
        var b = items[j];
        var isRelated = a.related.indexOf(b.id) !== -1 || b.related.indexOf(a.id) !== -1;
        var shared = [];
        for (var t = 0; t < a.tagsLower.length; t++) {
          if (b.tagsLower.indexOf(a.tagsLower[t]) !== -1) {
            shared.push(a.tags[t]);
          }
        }
        var weight = (isRelated ? 0.52 : 0) + Math.min(shared.length * 0.14, 0.48);
        if (isRelated || shared.length >= 1) {
          candidateEdges.push({
            a: i,
            b: j,
            isRelated: isRelated,
            sharedTags: shared,
            weight: clamp(weight, 0.12, 1),
            crossField: a.fieldSlug !== b.fieldSlug
          });
        }
      }
    }

    // Drawn edges come strictly from explicit `related:` links.
    // Shared tags are only used as an automatic fallback for future items that omit `related:` entirely.
    var edges = [];
    var edgeSeen = {};
    var degree = new Array(items.length).fill(0);

    candidateEdges.sort(function (e1, e2) { return e2.weight - e1.weight; });
    candidateEdges.forEach(function (e) {
      if (e.isRelated) {
        edges.push(e);
        edgeSeen[e.a + ':' + e.b] = true;
        degree[e.a]++;
        degree[e.b]++;
      }
    });

    // Fallback ONLY for future items that omit `related:` altogether and have no incoming `related:` link
    var fallbackAdded = new Array(items.length).fill(0);
    candidateEdges.forEach(function (e) {
      var key = e.a + ':' + e.b;
      if (edgeSeen[key] || e.sharedTags.length < 2) return;
      var aNeeds = !items[e.a].hasRelatedKey && degree[e.a] === 0 && fallbackAdded[e.a] < 3;
      var bNeeds = !items[e.b].hasRelatedKey && degree[e.b] === 0 && fallbackAdded[e.b] < 3;
      if (aNeeds || bNeeds) {
        edges.push(e);
        edgeSeen[key] = true;
        if (aNeeds) fallbackAdded[e.a]++;
        if (bNeeds) fallbackAdded[e.b]++;
      }
    });
    candidateEdges.forEach(function (e) {
      var key = e.a + ':' + e.b;
      if (edgeSeen[key] || e.sharedTags.length < 1) return;
      var aNeeds = !items[e.a].hasRelatedKey && degree[e.a] === 0 && fallbackAdded[e.a] === 0;
      var bNeeds = !items[e.b].hasRelatedKey && degree[e.b] === 0 && fallbackAdded[e.b] === 0;
      if (aNeeds || bNeeds) {
        edges.push(e);
        edgeSeen[key] = true;
        if (aNeeds) fallbackAdded[e.a]++;
        if (bNeeds) fallbackAdded[e.b]++;
      }
    });

    var neighbors = items.map(function () { return {}; });
    edges.forEach(function (e, ei) {
      neighbors[e.a][e.b] = ei;
      neighbors[e.b][e.a] = ei;
    });

    // Build co-author entities (+ Solo group)
    var coauthorMap = {};
    var coauthors = [];
    var soloItems = [];

    items.forEach(function (it) {
      if (it.isSolo) {
        soloItems.push(it.idx);
      } else {
        it.coauthors.forEach(function (name) {
          if (!coauthorMap[name]) {
            coauthorMap[name] = {
              id: 'co-' + slugify(name),
              name: name,
              url: lookupCoauthorUrl(name),
              isSolo: false,
              items: [],
              collaborators: {}
            };
            coauthors.push(coauthorMap[name]);
          }
          coauthorMap[name].items.push(it.idx);
        });
        // Record co-collaborator pairs
        for (var p = 0; p < it.coauthors.length; p++) {
          for (var q = p + 1; q < it.coauthors.length; q++) {
            coauthorMap[it.coauthors[p]].collaborators[it.coauthors[q]] = true;
            coauthorMap[it.coauthors[q]].collaborators[it.coauthors[p]] = true;
          }
        }
      }
    });

    // Order co-authors by connected components + chain BFS to minimize crossings
    var visitedCo = {};
    var components = [];
    coauthors.forEach(function (c) {
      if (visitedCo[c.name]) return;
      var comp = [];
      var queue = [c.name];
      visitedCo[c.name] = true;
      while (queue.length) {
        var cur = queue.shift();
        comp.push(coauthorMap[cur]);
        Object.keys(coauthorMap[cur].collaborators).forEach(function (nb) {
          if (!visitedCo[nb]) {
            visitedCo[nb] = true;
            queue.push(nb);
          }
        });
      }
      components.push(comp);
    });

    // Order components: singletons/small first then largest core chain, or sort nicely so bridges sit centrally
    components.sort(function (c1, c2) {
      if (c1.length !== c2.length) return c1.length - c2.length;
      return c1[0].name.localeCompare(c2[0].name);
    });

    // Place the largest connected component in the center-right for great balance
    if (components.length >= 3) {
      var largest = components.pop();
      components.splice(Math.floor(components.length / 2), 0, largest);
    }

    var orderedAuthors = [];
    if (soloItems.length > 0) {
      orderedAuthors.push({
        id: 'co-solo',
        name: 'Solo',
        url: '',
        isSolo: true,
        items: soloItems.slice(),
        collaborators: {}
      });
    }

    components.forEach(function (comp) {
      if (comp.length <= 2) {
        comp.sort(function (a, b) { return a.name.localeCompare(b.name); });
        comp.forEach(function (c) { orderedAuthors.push(c); });
        return;
      }
      // Deterministic chain BFS starting from lowest-degree node (prefers leaves of the collaboration bridge)
      var start = comp.slice().sort(function (a, b) {
        var da = Object.keys(a.collaborators).length;
        var db = Object.keys(b.collaborators).length;
        if (da !== db) return da - db;
        return b.items.length - a.items.length || a.name.localeCompare(b.name);
      })[0];

      var seen = {};
      var q = [start];
      seen[start.name] = true;
      while (q.length) {
        var curr = q.shift();
        orderedAuthors.push(curr);
        var nexts = Object.keys(curr.collaborators)
          .filter(function (n) { return !seen[n]; })
          .map(function (n) { return coauthorMap[n]; })
          .sort(function (a, b) {
            // Keep tightly coupled peers (sharing same paper set) adjacent before advancing across bridges
            var sharedA = a.items.filter(function (id) { return curr.items.indexOf(id) !== -1; }).length;
            var sharedB = b.items.filter(function (id) { return curr.items.indexOf(id) !== -1; }).length;
            if (sharedA !== sharedB) return sharedB - sharedA;
            return b.items.length - a.items.length || a.name.localeCompare(b.name);
          });
        nexts.forEach(function (nx) {
          seen[nx.name] = true;
          q.push(nx);
        });
      }
    });

    orderedAuthors.forEach(function (a, i) { a.idx = i; });

    return {
      me: me,
      baseUrl: raw.baseUrl || '/',
      context: raw.context || 'embedded',
      researchUrl: raw.researchUrl || '/research/',
      items: items,
      fields: fields,
      fieldMap: fieldMap,
      edges: edges,
      neighbors: neighbors,
      authors: orderedAuthors,
      byId: byId
    };
  }

  function computeLayouts(data) {
    var items = data.items;
    var fields = data.fields;
    var edges = data.edges;
    var authors = data.authors;

    // ------------------------------------------------------------------
    // 1. MAP LAYOUT (Field halos + packed dots + cross-field bands)
    // ------------------------------------------------------------------
    var halos = [];
    var mapPos = new Array(items.length);
    var useCanonical = fields.every(function (f) { return !!CANONICAL_MAP_ANCHORS[f.slug]; });

    fields.forEach(function (f, fi) {
      var cx, cy, labelPos;
      if (useCanonical) {
        var anchor = CANONICAL_MAP_ANCHORS[f.slug];
        cx = anchor.x;
        cy = anchor.y;
        labelPos = anchor.labelPos;
      } else {
        var cols = Math.ceil(fields.length / 2);
        var row = fi < cols ? 0 : 1;
        var col = row === 0 ? fi : fi - cols;
        var countInRow = row === 0 ? cols : fields.length - cols;
        var stepX = (W - 220) / Math.max(1, countInRow - 1);
        cx = countInRow === 1 ? W / 2 : 110 + col * stepX;
        cy = row === 0 ? 126 : 288;
        labelPos = row === 0 ? 'top' : 'bottom';
      }

      var n = f.items.length;
      var r = clamp(44 + Math.sqrt(n) * 16.5, 56, 86);
      halos.push({
        field: f,
        x: cx,
        y: cy,
        r: r,
        labelPos: labelPos
      });

      // Deterministic packing inside halo
      var pts = [];
      if (n === 1) {
        pts.push({ x: cx, y: cy });
      } else if (n === 2) {
        pts.push({ x: cx - 22, y: cy + 5 });
        pts.push({ x: cx + 22, y: cy - 5 });
      } else if (n === 3) {
        for (var k = 0; k < 3; k++) {
          var ang = -Math.PI / 2 + k * (2 * Math.PI / 3);
          pts.push({ x: cx + Math.cos(ang) * 26, y: cy + Math.sin(ang) * 26 });
        }
      } else if (n === 4) {
        // Crisp balanced 4-node constellation inside halo (left-to-right year intuitive)
        pts.push({ x: cx - 28, y: cy - 11 });
        pts.push({ x: cx - 12, y: cy + 24 });
        pts.push({ x: cx + 15, y: cy - 22 });
        pts.push({ x: cx + 29, y: cy + 14 });
      } else {
        var golden = 2.399963229728653;
        for (var g = 0; g < n; g++) {
          var rad = 16 * Math.sqrt(g + 0.55);
          var th = g * golden;
          pts.push({ x: cx + Math.cos(th) * rad, y: cy + Math.sin(th) * rad });
        }
        // Short deterministic repulsion pass to keep dots separated and inside halo
        var minDist = 26;
        var maxR = r - 18;
        for (var iter = 0; iter < 18; iter++) {
          for (var p1 = 0; p1 < pts.length; p1++) {
            for (var p2 = p1 + 1; p2 < pts.length; p2++) {
              var dx = pts[p2].x - pts[p1].x;
              var dy = pts[p2].y - pts[p1].y;
              var d = Math.hypot(dx, dy) || 0.01;
              if (d < minDist) {
                var push = (minDist - d) * 0.5;
                var ux = dx / d;
                var uy = dy / d;
                pts[p1].x -= ux * push;
                pts[p1].y -= uy * push;
                pts[p2].x += ux * push;
                pts[p2].y += uy * push;
              }
            }
            var rx = pts[p1].x - cx;
            var ry = pts[p1].y - cy;
            var rd = Math.hypot(rx, ry);
            if (rd > maxR) {
              pts[p1].x = cx + (rx / rd) * maxR;
              pts[p1].y = cy + (ry / rd) * maxR;
            }
          }
        }
      }

      // Sort items by year ascending left-to-right for visual intuition
      var sortedItems = f.items.slice().sort(function (a, b) {
        return a.year - b.year || a.title.localeCompare(b.title);
      });
      sortedItems.forEach(function (it, idx) {
        mapPos[it.idx] = { x: pts[idx].x, y: pts[idx].y };
      });
    });

    // Cross-field bands between halos
    var bandCounts = {};
    edges.forEach(function (e) {
      if (!e.crossField) return;
      var f1 = Math.min(items[e.a].fieldIdx, items[e.b].fieldIdx);
      var f2 = Math.max(items[e.a].fieldIdx, items[e.b].fieldIdx);
      var key = f1 + '-' + f2;
      bandCounts[key] = (bandCounts[key] || 0) + (e.isRelated ? 1.2 : 0.7);
    });

    var bands = Object.keys(bandCounts).map(function (key) {
      var parts = key.split('-');
      var h1 = halos[parseInt(parts[0], 10)];
      var h2 = halos[parseInt(parts[1], 10)];
      return {
        h1: h1,
        h2: h2,
        weight: bandCounts[key]
      };
    });

    // ------------------------------------------------------------------
    // 2. TIMELINE LAYOUT (Field swimlanes x dynamic year axis)
    // ------------------------------------------------------------------
    var years = items.map(function (it) { return it.year; });
    var minYear = Math.min.apply(null, years);
    var maxYear = Math.max.apply(null, years);
    var span = Math.max(0, maxYear - minYear);

    var tlLeft = 198;
    var tlRight = W - 44;
    var tlTop = 30;
    var tlBottom = H - 54;
    var laneH = (tlBottom - tlTop) / Math.max(1, fields.length);

    var innerPad = span <= 3 ? 92 : (span <= 7 ? 56 : 36);
    var xStart = tlLeft + innerPad;
    var xEnd = tlRight - innerPad;

    function yearToX(yr) {
      if (span === 0) return (xStart + xEnd) / 2;
      return xStart + ((yr - minYear) / span) * (xEnd - xStart);
    }

    var tickYears = [];
    var step = span > 10 ? 2 : 1;
    for (var y = minYear; y <= maxYear; y += step) {
      tickYears.push(y);
    }
    if (tickYears[tickYears.length - 1] !== maxYear) {
      tickYears.push(maxYear);
    }

    var lanes = fields.map(function (f, fi) {
      return {
        field: f,
        yTop: tlTop + fi * laneH,
        yMid: tlTop + (fi + 0.5) * laneH,
        yBottom: tlTop + (fi + 1) * laneH
      };
    });

    var timePos = new Array(items.length);
    var bucketMap = {};
    items.forEach(function (it) {
      var bk = it.fieldIdx + ':' + it.year;
      if (!bucketMap[bk]) bucketMap[bk] = [];
      bucketMap[bk].push(it);
    });

    var yearGapPx = span === 0 ? 180 : (xEnd - xStart) / span;
    Object.keys(bucketMap).forEach(function (bk) {
      var group = bucketMap[bk];
      var fIdx = group[0].fieldIdx;
      var yr = group[0].year;
      var bx = yearToX(yr);
      var by = lanes[fIdx].yMid;

      if (group.length === 1) {
        timePos[group[0].idx] = { x: bx, y: by };
      } else if (group.length === 2) {
        var off = Math.min(18, yearGapPx * 0.22);
        timePos[group[0].idx] = { x: bx - off, y: by };
        timePos[group[1].idx] = { x: bx + off, y: by };
      } else {
        var perRow = Math.ceil(group.length / 2);
        var dx = Math.min(28, (yearGapPx * 0.65) / Math.max(1, perRow - 1));
        var dy = Math.min(14, laneH * 0.22);
        group.forEach(function (it, gi) {
          var row = gi < perRow ? 0 : 1;
          var col = row === 0 ? gi : gi - perRow;
          var rowCount = row === 0 ? perRow : group.length - perRow;
          var rx = bx + (col - (rowCount - 1) / 2) * dx;
          var ry = by + (row === 0 ? -dy : dy);
          timePos[it.idx] = { x: rx, y: ry };
        });
      }
    });

    // ------------------------------------------------------------------
    // 3. CO-AUTHORS LAYOUT (Barycenter-ordered two-tier constellation)
    // ------------------------------------------------------------------
    var coPadLeft = 78;
    var coPadRight = W - 74;
    var authorPos = [];
    var nAuthors = authors.length;

    authors.forEach(function (au, ai) {
      var frac = nAuthors === 1 ? 0.5 : ai / (nAuthors - 1);
      var ax = coPadLeft + frac * (coPadRight - coPadLeft);
      // Stagger co-authors vertically in 2 gentle tiers so full names never collide
      var ay = au.isSolo ? 116 : (ai % 2 === 1 ? 82 : 148);
      var r = au.isSolo ? 14 : clamp(9 + Math.min(au.items.length, 6) * 2.2, 10, 21);
      authorPos.push({
        author: au,
        x: ax,
        y: ay,
        r: r
      });
    });

    var authorXByName = {};
    var soloAnchor = null;
    authorPos.forEach(function (ap) {
      if (ap.author.isSolo) {
        soloAnchor = ap;
      } else {
        authorXByName[ap.author.name] = ap;
      }
    });

    // Place items at the barycenter X of their authors on the lower tier
    var soloItemsList = items.filter(function (it) { return it.isSolo; });
    var soloRankByIdx = {};
    soloItemsList
      .slice()
      .sort(function (a, b) { return a.fieldOrder - b.fieldOrder || a.year - b.year || a.title.localeCompare(b.title); })
      .forEach(function (it, si) { soloRankByIdx[it.idx] = si; });

    var rawItemCo = items.map(function (it) {
      var bx;
      if (it.isSolo && soloAnchor) {
        // Fan solo items cleanly from the left edge so they never stack on one coordinate
        var sRank = soloRankByIdx[it.idx] || 0;
        bx = soloAnchor.x + sRank * 40;
      } else if (it.coauthors.length > 0) {
        var sumX = 0;
        var cnt = 0;
        it.coauthors.forEach(function (nm) {
          if (authorXByName[nm]) {
            sumX += authorXByName[nm].x;
            cnt++;
          }
        });
        bx = cnt > 0 ? sumX / cnt : W / 2;
      } else {
        bx = W / 2;
      }
      return { idx: it.idx, targetX: bx, x: bx, fieldOrder: it.fieldOrder, year: it.year };
    });

    rawItemCo.sort(function (a, b) {
      if (Math.abs(a.targetX - b.targetX) > 1) return a.targetX - b.targetX;
      return a.fieldOrder - b.fieldOrder || a.year - b.year;
    });

    // Deterministic collision-free horizontal spacing with strict monotonic projection
    var leftBound = 66;
    var rightBound = W - 56;
    var minGap = clamp((rightBound - leftBound) / Math.max(1, items.length + 1), 34, 52);

    for (var pass = 0; pass < 16; pass++) {
      for (var m = 0; m < rawItemCo.length; m++) {
        rawItemCo[m].x += (rawItemCo[m].targetX - rawItemCo[m].x) * 0.16;
      }
      for (var m2 = 1; m2 < rawItemCo.length; m2++) {
        var gap = rawItemCo[m2].x - rawItemCo[m2 - 1].x;
        if (gap < minGap) {
          var shift = (minGap - gap) * 0.5;
          rawItemCo[m2 - 1].x -= shift;
          rawItemCo[m2].x += shift;
        }
      }
      for (var m3 = 0; m3 < rawItemCo.length; m3++) {
        rawItemCo[m3].x = clamp(rawItemCo[m3].x, leftBound, rightBound);
      }
    }

    // Strict left-to-right + right-to-left sweep guarantees x[i] - x[i-1] >= strictGap
    if (rawItemCo.length > 1) {
      var maxFeasibleGap = (rightBound - leftBound) / (rawItemCo.length - 1);
      var strictGap = Math.min(minGap, maxFeasibleGap);
      rawItemCo[0].x = clamp(rawItemCo[0].x, leftBound, rightBound - (rawItemCo.length - 1) * strictGap);
      for (var s1 = 1; s1 < rawItemCo.length; s1++) {
        if (rawItemCo[s1].x < rawItemCo[s1 - 1].x + strictGap) {
          rawItemCo[s1].x = rawItemCo[s1 - 1].x + strictGap;
        }
      }
      var lastIdx = rawItemCo.length - 1;
      if (rawItemCo[lastIdx].x > rightBound) {
        rawItemCo[lastIdx].x = rightBound;
        for (var s2 = lastIdx - 1; s2 >= 0; s2--) {
          if (rawItemCo[s2].x > rawItemCo[s2 + 1].x - strictGap) {
            rawItemCo[s2].x = rawItemCo[s2 + 1].x - strictGap;
          }
        }
      }
    }

    var coauthorItemPos = new Array(items.length);
    rawItemCo.forEach(function (rc, orderIdx) {
      // Crisp single horizontal baseline when spacious; gentle stagger only if very dense
      var yBase = items.length > 16 ? (orderIdx % 2 === 0 ? 286 : 320) : 302;
      coauthorItemPos[rc.idx] = { x: rc.x, y: yBase };
    });

    // Build co-author <-> item edges
    var coauthorEdges = [];
    authorPos.forEach(function (ap, aIdx) {
      ap.author.items.forEach(function (itemIdx) {
        coauthorEdges.push({
          authorIdx: aIdx,
          itemIdx: itemIdx,
          isSolo: ap.author.isSolo
        });
      });
    });

    return {
      halos: halos,
      bands: bands,
      mapPos: mapPos,
      lanes: lanes,
      tickYears: tickYears,
      yearToX: yearToX,
      tlLeft: tlLeft,
      tlRight: tlRight,
      tlTop: tlTop,
      tlBottom: tlBottom,
      timePos: timePos,
      authorPos: authorPos,
      coauthorItemPos: coauthorItemPos,
      coauthorEdges: coauthorEdges
    };
  }

  function curvedEdgePath(x1, y1, x2, y2, bend) {
    var mx = (x1 + x2) / 2;
    var my = (y1 + y2) / 2;
    var dx = x2 - x1;
    var dy = y2 - y1;
    var dist = Math.hypot(dx, dy) || 1;
    var nx = -dy / dist;
    var ny = dx / dist;
    var offset = clamp(dist * (bend || 0.14), 12, 46);
    var cx = mx + nx * offset;
    var cy = my + ny * offset;
    return 'M' + x1.toFixed(1) + ',' + y1.toFixed(1) +
           ' Q' + cx.toFixed(1) + ',' + cy.toFixed(1) +
           ' ' + x2.toFixed(1) + ',' + y2.toFixed(1);
  }

  function bipartiteCurvePath(ax, ay, ar, ix, iy) {
    var y1 = ay + ar + 2;
    var y2 = iy - NODE_R - 2;
    var midY = y1 + (y2 - y1) * 0.52;
    return 'M' + ax.toFixed(1) + ',' + y1.toFixed(1) +
           ' C' + ax.toFixed(1) + ',' + midY.toFixed(1) +
           ' ' + ix.toFixed(1) + ',' + midY.toFixed(1) +
           ' ' + ix.toFixed(1) + ',' + y2.toFixed(1);
  }

  function initWidget(widget) {
    var dataEl = widget.querySelector('script[type="application/json"]') ||
                 document.getElementById('research-map-data');
    if (!dataEl) return;

    var rawPayload;
    try {
      rawPayload = JSON.parse(dataEl.textContent);
    } catch (err) {
      return;
    }

    var data = parsePayload(rawPayload);
    if (!data.items.length) return;

    var layouts = computeLayouts(data);
    var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;

    // State
    var mode = 'map'; // 'map' | 'timeline' | 'coauthors'
    var prevMode = 'map';
    var morphStart = 0;
    var morphing = false;
    var hoveredItem = -1;
    var selectedItem = -1;
    var hoveredAuthor = -1;
    var pinnedAuthor = -1;
    var pinnedField = -1;

    // Live item positions + pointer physics
    var curPos = layouts.mapPos.map(function (p) { return { x: p.x, y: p.y }; });
    var fromPos = layouts.mapPos.map(function (p) { return { x: p.x, y: p.y }; });
    var drift = data.items.map(function () { return { x: 0, y: 0 }; });
    var pointer = { active: false, x: 0, y: 0 };
    var rafId = 0;

    // DOM handles
    var stage = widget.querySelector('.rmap-stage');
    var svg = widget.querySelector('.rmap-svg');
    var popover = widget.querySelector('.rmap-popover');
    var mobileWrap = widget.querySelector('.rmap-mobile');
    var statsEl = widget.querySelector('.rmap-stats');
    var filterChip = widget.querySelector('.rmap-active-filter');
    var modeBtns = Array.prototype.slice.call(widget.querySelectorAll('.rmap-mode-btn'));
    var hintEl = widget.querySelector('.rmap-hint');

    if (statsEl) {
      var paperCount = data.items.filter(function (d) { return d.kind === 'paper'; }).length;
      var datasetCount = data.items.length - paperCount;
      var coCount = data.authors.filter(function (a) { return !a.isSolo; }).length;
      statsEl.textContent = paperCount + ' papers' +
        (datasetCount ? ' · ' + datasetCount + ' datasets' : '') +
        ' · ' + data.fields.length + ' fields · ' + coCount + ' co-authors';
    }

    // Build SVG Layer Hierarchy
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.innerHTML = '';

    var mapLayer = el('g', { class: 'rmap-layer rmap-layer-map' }, svg);
    var timelineLayer = el('g', { class: 'rmap-layer rmap-layer-timeline', opacity: '0', style: 'pointer-events:none' }, svg);
    var coauthorLayer = el('g', { class: 'rmap-layer rmap-layer-coauthors', opacity: '0', style: 'pointer-events:none' }, svg);
    var edgeLayer = el('g', { class: 'rmap-layer rmap-layer-edges' }, svg);
    var nodeLayer = el('g', { class: 'rmap-layer rmap-layer-nodes' }, svg);
    var labelLayer = el('g', { class: 'rmap-layer rmap-layer-hover' }, svg);

    // ------------------------------------------------------------------
    // Render Map Layer (Bands + Halos + Field Labels)
    // ------------------------------------------------------------------
    var bandGroup = el('g', { class: 'rmap-bands' }, mapLayer);
    layouts.bands.forEach(function (b) {
      var bend = (b.h1.y === b.h2.y) ? (b.h1.y < H / 2 ? -0.18 : 0.18) : 0.12;
      el('path', {
        class: 'rmap-band',
        d: curvedEdgePath(b.h1.x, b.h1.y, b.h2.x, b.h2.y, bend),
        'stroke-width': (1.4 + Math.min(b.weight, 6) * 1.15).toFixed(1)
      }, bandGroup);
    });

    layouts.halos.forEach(function (h, fi) {
      var g = el('g', {
        class: 'rmap-halo-group',
        style: '--field-color: var(' + h.field.colorVar + ')',
        tabindex: '0',
        role: 'button',
        'aria-label': 'Field: ' + h.field.name + ' (' + h.field.items.length + ' items)'
      }, mapLayer);

      el('circle', {
        class: 'rmap-halo',
        cx: h.x.toFixed(1),
        cy: h.y.toFixed(1),
        r: h.r.toFixed(1)
      }, g);

      var ly = h.labelPos === 'top' ? h.y - h.r - 12 : h.y + h.r + 18;
      var lbl = el('text', {
        class: 'rmap-field-label',
        x: h.x.toFixed(1),
        y: ly.toFixed(1),
        'text-anchor': 'middle'
      }, g);
      lbl.textContent = h.field.name + ' ';
      var cnt = el('tspan', { class: 'rmap-field-count' }, lbl);
      cnt.textContent = '· ' + h.field.items.length;

      function handleFieldActivate(ev) {
        ev.stopPropagation();
        closePopover();
        if (data.context === 'embedded') {
          var target = document.getElementById('field-' + h.field.slug) ||
                       document.querySelector('[data-field="' + h.field.name + '"]');
          if (target) {
            target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
            return;
          }
        }
        pinnedField = pinnedField === fi ? -1 : fi;
        pinnedAuthor = -1;
        updateFilterChip();
        applyHighlight();
      }

      g.addEventListener('click', handleFieldActivate);
      g.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          handleFieldActivate(ev);
        }
      });
    });

    // ------------------------------------------------------------------
    // Render Timeline Layer (Swimlanes + Year Grid + Axis)
    // ------------------------------------------------------------------
    layouts.tickYears.forEach(function (yr) {
      var x = layouts.yearToX(yr);
      el('line', {
        class: 'rmap-year-line',
        x1: x.toFixed(1),
        y1: layouts.tlTop.toFixed(1),
        x2: x.toFixed(1),
        y2: (layouts.tlBottom + 6).toFixed(1)
      }, timelineLayer);

      var tick = el('text', {
        class: 'rmap-year-tick',
        x: x.toFixed(1),
        y: (layouts.tlBottom + 26).toFixed(1)
      }, timelineLayer);
      tick.textContent = String(yr);
    });

    layouts.lanes.forEach(function (ln, fi) {
      el('line', {
        class: 'rmap-lane-line',
        x1: '18',
        y1: ln.yBottom.toFixed(1),
        x2: String(layouts.tlRight),
        y2: ln.yBottom.toFixed(1)
      }, timelineLayer);

      var lg = el('g', {
        style: '--field-color: var(' + ln.field.colorVar + ')'
      }, timelineLayer);

      el('circle', {
        cx: '24',
        cy: (ln.yMid - 1).toFixed(1),
        r: '3.6',
        fill: 'var(' + ln.field.colorVar + ')'
      }, lg);

      var txt = el('text', {
        class: 'rmap-lane-label',
        x: '35',
        y: (ln.yMid + 3).toFixed(1)
      }, lg);
      txt.textContent = ln.field.short;

      lg.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (data.context === 'embedded') {
          var target = document.getElementById('field-' + ln.field.slug);
          if (target) {
            target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
            return;
          }
        }
        pinnedField = pinnedField === fi ? -1 : fi;
        pinnedAuthor = -1;
        updateFilterChip();
        applyHighlight();
      });
    });

    // ------------------------------------------------------------------
    // Render Co-authors Layer (Tier labels + Curved links + Author nodes)
    // ------------------------------------------------------------------
    var tierTop = el('text', { class: 'rmap-coauthor-tier-label', x: '22', y: '34' }, coauthorLayer);
    tierTop.textContent = 'COLLABORATORS';
    var tierBot = el('text', { class: 'rmap-coauthor-tier-label', x: '22', y: '376' }, coauthorLayer);
    tierBot.textContent = 'PAPERS & DATASETS';

    var coauthorEdgeEls = layouts.coauthorEdges.map(function (ce) {
      var ap = layouts.authorPos[ce.authorIdx];
      var ip = layouts.coauthorItemPos[ce.itemIdx];
      var p = el('path', {
        class: 'rmap-coauthor-edge',
        d: bipartiteCurvePath(ap.x, ap.y, ap.r, ip.x, ip.y)
      }, coauthorLayer);
      return { el: p, data: ce };
    });

    var coauthorNodeEls = layouts.authorPos.map(function (ap, aIdx) {
      var au = ap.author;
      var g = el('g', {
        class: 'rmap-coauthor-node' + (au.isSolo ? ' is-solo' : ''),
        transform: 'translate(' + ap.x.toFixed(1) + ',' + ap.y.toFixed(1) + ')',
        tabindex: '0',
        role: 'button',
        'aria-label': (au.isSolo ? 'Solo works' : 'Co-author ' + au.name) + ' (' + au.items.length + ' items)'
      }, coauthorLayer);

      el('circle', {
        class: 'rmap-coauthor-circle',
        cx: '0',
        cy: '0',
        r: ap.r.toFixed(1)
      }, g);

      var cnt = el('text', { class: 'rmap-coauthor-count', x: '0', y: '0' }, g);
      cnt.textContent = String(au.items.length);

      var nameEl = el('text', {
        class: 'rmap-coauthor-name',
        x: '0',
        y: (-ap.r - 9).toFixed(1)
      }, g);
      nameEl.textContent = au.name + (au.url ? ' ↗' : '');

      g.addEventListener('mouseenter', function () {
        if (isTouch || mode !== 'coauthors') return;
        hoveredAuthor = aIdx;
        applyHighlight();
      });

      g.addEventListener('mouseleave', function () {
        if (isTouch || mode !== 'coauthors') return;
        hoveredAuthor = -1;
        applyHighlight();
      });

      function togglePinAuthor(ev) {
        ev.stopPropagation();
        closePopover();
        pinnedAuthor = pinnedAuthor === aIdx ? -1 : aIdx;
        pinnedField = -1;
        updateFilterChip();
        applyHighlight();
      }

      g.addEventListener('click', togglePinAuthor);
      g.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          togglePinAuthor(ev);
        }
      });

      return g;
    });

    // ------------------------------------------------------------------
    // Render Conceptual / Topic Edges (hidden at rest, lit on hover/select)
    // ------------------------------------------------------------------
    var topicEdgeEls = data.edges.map(function (edge) {
      var p = el('path', {
        class: 'rmap-topic-edge' + (edge.isRelated ? ' is-related' : ''),
        'stroke-width': (0.9 + edge.weight * 2.1).toFixed(2)
      }, edgeLayer);
      return { el: p, data: edge };
    });

    // ------------------------------------------------------------------
    // Render Item Nodes (Circles for papers, Rounded Diamonds for datasets)
    // ------------------------------------------------------------------
    var nodeEls = data.items.map(function (it, idx) {
      var g = el('g', {
        class: 'rmap-node rmap-node--' + it.statusKey + ' rmap-node--' + it.kind,
        style: '--field-color: var(' + it.colorVar + ')',
        transform: 'translate(' + curPos[idx].x.toFixed(1) + ',' + curPos[idx].y.toFixed(1) + ')',
        tabindex: '0',
        role: 'button',
        'aria-label': it.title + ' (' + it.year + ', ' + it.fieldName + ', ' + it.statusLabel + ')'
      }, nodeLayer);

      // Generous invisible hit target for easy clicking & touch
      el('circle', { class: 'rmap-node-hit', cx: '0', cy: '0', r: '15' }, g);

      var vis = el('g', { class: 'rmap-node-visual' }, g);

      if (it.kind === 'dataset') {
        // Crisp rounded diamond
        el('rect', {
          class: 'rmap-node-ring',
          x: '-10.5', y: '-10.5', width: '21', height: '21', rx: '4',
          transform: 'rotate(45)'
        }, vis);
        el('rect', {
          class: 'rmap-node-shape',
          x: '-6.8', y: '-6.8', width: '13.6', height: '13.6', rx: '2.4',
          transform: 'rotate(45)'
        }, vis);
        if (it.statusKey === 'revisions') {
          el('rect', {
            class: 'rmap-node-core',
            x: '-3.1', y: '-3.1', width: '6.2', height: '6.2', rx: '1',
            transform: 'rotate(45)'
          }, vis);
        }
      } else {
        // Crisp circle
        el('circle', { class: 'rmap-node-ring', cx: '0', cy: '0', r: String(NODE_R + 4.5) }, vis);
        el('circle', { class: 'rmap-node-shape', cx: '0', cy: '0', r: String(NODE_R) }, vis);
        if (it.statusKey === 'revisions') {
          el('circle', { class: 'rmap-node-core', cx: '0', cy: '0', r: '4.3' }, vis);
        }
      }

      g.addEventListener('mouseenter', function () {
        if (isTouch) return;
        hoveredItem = idx;
        applyHighlight();
        showHoverLabel(idx);
        kickAnim();
      });

      g.addEventListener('mouseleave', function () {
        if (isTouch) return;
        if (hoveredItem === idx) hoveredItem = -1;
        applyHighlight();
        hideHoverLabel();
        kickAnim();
      });

      g.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (selectedItem === idx) {
          closePopover();
        } else {
          openPopover(idx);
        }
      });

      g.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          if (selectedItem === idx) closePopover();
          else openPopover(idx);
        }
      });

      return g;
    });

    // ------------------------------------------------------------------
    // Floating SVG Hover Label Pill
    // ------------------------------------------------------------------
    var hoverLabelG = el('g', { class: 'rmap-hover-label' }, labelLayer);
    var hoverLabelBg = el('rect', { class: 'rmap-hover-label-bg', x: '-60', y: '-22', width: '120', height: '22' }, hoverLabelG);
    var hoverLabelText = el('text', { class: 'rmap-hover-label-text', x: '0', y: '-7.5' }, hoverLabelG);

    function showHoverLabel(idx) {
      if (idx < 0 || idx === selectedItem) {
        hideHoverLabel();
        return;
      }
      var it = data.items[idx];
      var pos = getDisplayPos(idx);
      hoverLabelText.textContent = it.shortTitle + ' · ' + it.year;
      var bbox;
      try {
        bbox = hoverLabelText.getBBox();
      } catch (e) {
        bbox = { width: it.shortTitle.length * 6.5 + 36, height: 14 };
      }
      var padX = 9;
      var bw = Math.max(70, bbox.width + padX * 2);
      var lx = clamp(pos.x, bw / 2 + 8, W - bw / 2 - 8);
      var ly = pos.y < 52 ? pos.y + 38 : pos.y - 18;

      hoverLabelBg.setAttribute('x', (-bw / 2).toFixed(1));
      hoverLabelBg.setAttribute('width', bw.toFixed(1));
      hoverLabelG.setAttribute('transform', 'translate(' + lx.toFixed(1) + ',' + ly.toFixed(1) + ')');
      hoverLabelG.classList.add('is-visible');
    }

    function hideHoverLabel() {
      hoverLabelG.classList.remove('is-visible');
    }

    // ------------------------------------------------------------------
    // Geometry & Animation Loop (650ms Cubic Morph + Cursor Field)
    // ------------------------------------------------------------------
    function getTargetPositions(m) {
      if (m === 'timeline') return layouts.timePos;
      if (m === 'coauthors') return layouts.coauthorItemPos;
      return layouts.mapPos;
    }

    function getDisplayPos(idx) {
      return {
        x: curPos[idx].x + drift[idx].x,
        y: curPos[idx].y + drift[idx].y
      };
    }

    function updateTopicEdgePaths() {
      for (var i = 0; i < topicEdgeEls.length; i++) {
        var te = topicEdgeEls[i];
        var pa = getDisplayPos(te.data.a);
        var pb = getDisplayPos(te.data.b);
        var bend = mode === 'timeline' ? -0.18 : 0.14;
        te.el.setAttribute('d', curvedEdgePath(pa.x, pa.y, pb.x, pb.y, bend));
      }
    }

    function updateNodeTransforms() {
      for (var i = 0; i < nodeEls.length; i++) {
        var p = getDisplayPos(i);
        nodeEls[i].setAttribute('transform', 'translate(' + p.x.toFixed(2) + ',' + p.y.toFixed(2) + ')');
      }
      if (hoveredItem >= 0 && hoveredItem !== selectedItem) {
        showHoverLabel(hoveredItem);
      }
    }

    function setLayerOpacity(layer, op) {
      layer.setAttribute('opacity', op.toFixed(3));
      layer.style.pointerEvents = op > 0.65 ? 'auto' : 'none';
    }

    function applyLayerVisibility(m, progress) {
      var layers = { map: mapLayer, timeline: timelineLayer, coauthors: coauthorLayer };
      Object.keys(layers).forEach(function (k) {
        if (k === m && k === prevMode) {
          setLayerOpacity(layers[k], 1);
        } else if (k === m) {
          setLayerOpacity(layers[k], progress);
        } else if (k === prevMode) {
          setLayerOpacity(layers[k], 1 - progress);
        } else {
          setLayerOpacity(layers[k], 0);
        }
      });
    }

    function tick(now) {
      rafId = 0;
      var keepGoing = false;

      // 1. Mode morph interpolation
      if (morphing) {
        var rawT = reducedMotion ? 1 : clamp((now - morphStart) / MORPH_MS, 0, 1);
        var eased = easeInOutCubic(rawT);
        var targets = getTargetPositions(mode);
        for (var i = 0; i < curPos.length; i++) {
          curPos[i].x = fromPos[i].x + (targets[i].x - fromPos[i].x) * eased;
          curPos[i].y = fromPos[i].y + (targets[i].y - fromPos[i].y) * eased;
        }
        applyLayerVisibility(mode, eased);
        if (rawT < 1) {
          keepGoing = true;
        } else {
          morphing = false;
          prevMode = mode;
          applyLayerVisibility(mode, 1);
          if (selectedItem >= 0) positionPopover(selectedItem);
        }
      }

      // 2. Subtle pointer field & neighbor nudge (disabled in reduced-motion / touch / coauthors)
      var allowDrift = !reducedMotion && !isTouch && mode !== 'coauthors' && !morphing;
      for (var j = 0; j < curPos.length; j++) {
        var tx = 0;
        var ty = 0;
        if (allowDrift) {
          if (pointer.active && j !== hoveredItem && j !== selectedItem) {
            var dx = curPos[j].x - pointer.x;
            var dy = curPos[j].y - pointer.y;
            var dist = Math.hypot(dx, dy);
            // Zero right under cursor (dist <= 15) so dots never dodge clicks
            if (dist > 15 && dist < POINTER_FIELD) {
              var force = Math.sin(((dist - 15) / (POINTER_FIELD - 15)) * Math.PI) * POINTER_DRIFT;
              tx += (dx / dist) * force;
              ty += (dy / dist) * force;
            }
          }
          if (hoveredItem >= 0 && j !== hoveredItem) {
            var hx = curPos[j].x - curPos[hoveredItem].x;
            var hy = curPos[j].y - curPos[hoveredItem].y;
            var hdist = Math.hypot(hx, hy);
            if (hdist > 0.1 && hdist < 42) {
              var hpush = ((42 - hdist) / 42) * 5.2;
              tx += (hx / hdist) * hpush;
              ty += (hy / hdist) * hpush;
            }
          }
        }
        drift[j].x += (tx - drift[j].x) * 0.22;
        drift[j].y += (ty - drift[j].y) * 0.22;
        if (Math.abs(tx - drift[j].x) > 0.04 || Math.abs(ty - drift[j].y) > 0.04) {
          keepGoing = true;
        } else {
          drift[j].x = tx;
          drift[j].y = ty;
        }
      }

      updateNodeTransforms();
      if (mode !== 'coauthors') {
        updateTopicEdgePaths();
      }

      if (keepGoing) {
        rafId = window.requestAnimationFrame(tick);
      }
    }

    function kickAnim() {
      if (!rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    }

    // ------------------------------------------------------------------
    // Highlighting Logic across All 3 Modes
    // ------------------------------------------------------------------
    function applyHighlight() {
      var activeItem = hoveredItem >= 0 ? hoveredItem : selectedItem;
      var activeAuthor = mode === 'coauthors'
        ? (hoveredAuthor >= 0 ? hoveredAuthor : pinnedAuthor)
        : -1;

      // Reset classes
      for (var i = 0; i < nodeEls.length; i++) {
        nodeEls[i].classList.remove('is-dim', 'is-hovered', 'is-selected', 'is-neighbor');
        if (i === hoveredItem) nodeEls[i].classList.add('is-hovered');
        if (i === selectedItem) nodeEls[i].classList.add('is-selected');
      }
      for (var e = 0; e < topicEdgeEls.length; e++) {
        topicEdgeEls[e].el.classList.remove('is-lit');
      }
      for (var ca = 0; ca < coauthorNodeEls.length; ca++) {
        coauthorNodeEls[ca].classList.remove('is-dim', 'is-active', 'is-lit');
        if (ca === pinnedAuthor) coauthorNodeEls[ca].classList.add('is-active');
      }
      for (var ce = 0; ce < coauthorEdgeEls.length; ce++) {
        coauthorEdgeEls[ce].el.classList.remove('is-lit', 'is-dim');
      }

      // Case 1: Co-authors mode highlighting
      if (mode === 'coauthors') {
        if (activeAuthor >= 0) {
          var au = data.authors[activeAuthor];
          var auItems = {};
          au.items.forEach(function (idx) { auItems[idx] = true; });
          var coPeers = {};
          coPeers[activeAuthor] = true;
          if (!au.isSolo) {
            data.authors.forEach(function (other, oi) {
              if (au.collaborators[other.name]) coPeers[oi] = true;
            });
          }

          nodeEls.forEach(function (nel, idx) {
            if (!auItems[idx]) nel.classList.add('is-dim');
            else nel.classList.add('is-neighbor');
          });
          coauthorNodeEls.forEach(function (cel, ci) {
            if (ci === activeAuthor) cel.classList.add('is-lit');
            else if (coPeers[ci]) cel.classList.add('is-lit');
            else cel.classList.add('is-dim');
          });
          coauthorEdgeEls.forEach(function (edgeObj) {
            if (edgeObj.data.authorIdx === activeAuthor) {
              edgeObj.el.classList.add('is-lit');
            } else if (auItems[edgeObj.data.itemIdx]) {
              // Keep co-collaborators' edges on shared papers subtly visible
            } else {
              edgeObj.el.classList.add('is-dim');
            }
          });
          return;
        }

        if (activeItem >= 0) {
          var itemAuthors = {};
          coauthorEdgeEls.forEach(function (edgeObj) {
            if (edgeObj.data.itemIdx === activeItem) {
              edgeObj.el.classList.add('is-lit');
              itemAuthors[edgeObj.data.authorIdx] = true;
            } else {
              edgeObj.el.classList.add('is-dim');
            }
          });
          nodeEls.forEach(function (nel, idx) {
            if (idx !== activeItem) nel.classList.add('is-dim');
          });
          coauthorNodeEls.forEach(function (cel, ci) {
            if (itemAuthors[ci]) cel.classList.add('is-lit');
            else cel.classList.add('is-dim');
          });
          return;
        }
        return;
      }

      // Case 2: Map & Timeline modes — item hover/selection illuminates conceptual edges
      if (activeItem >= 0) {
        var nbrs = data.neighbors[activeItem] || {};
        var itemColor = 'var(' + data.items[activeItem].colorVar + ')';
        nodeEls.forEach(function (nel, idx) {
          if (idx === activeItem) return;
          if (Object.prototype.hasOwnProperty.call(nbrs, idx)) {
            nel.classList.add('is-neighbor');
          } else {
            nel.classList.add('is-dim');
          }
        });
        topicEdgeEls.forEach(function (te) {
          if (te.data.a === activeItem || te.data.b === activeItem) {
            te.el.style.setProperty('--edge-color', itemColor);
            te.el.classList.add('is-lit');
          }
        });
        return;
      }

      // Case 3: Pinned field filter (standalone mode)
      if (pinnedField >= 0) {
        nodeEls.forEach(function (nel, idx) {
          if (data.items[idx].fieldIdx !== pinnedField) {
            nel.classList.add('is-dim');
          }
        });
      }
    }

    // ------------------------------------------------------------------
    // Active Filter Chip (for pinned co-author or field)
    // ------------------------------------------------------------------
    function updateFilterChip() {
      if (!filterChip) return;
      filterChip.innerHTML = '';

      if (pinnedAuthor >= 0 && mode === 'coauthors') {
        var au = data.authors[pinnedAuthor];
        var label = htmlEl('span', '', (au.isSolo ? 'Filter: Solo works' : 'Co-author: ' + au.name) + ' (' + au.items.length + ')');
        filterChip.appendChild(label);

        if (au.url) {
          var link = htmlEl('a', '', 'Website ↗');
          link.href = au.url;
          link.target = '_blank';
          link.rel = 'noopener';
          filterChip.appendChild(link);
        }

        var clr = htmlEl('button', 'rmap-filter-clear', '×');
        clr.type = 'button';
        clr.setAttribute('aria-label', 'Clear co-author filter');
        clr.addEventListener('click', function () {
          pinnedAuthor = -1;
          updateFilterChip();
          applyHighlight();
          renderMobile();
        });
        filterChip.appendChild(clr);
        filterChip.hidden = false;
        return;
      }

      if (pinnedField >= 0 && mode !== 'coauthors') {
        var f = data.fields[pinnedField];
        var flabel = htmlEl('span', '', 'Field: ' + f.name + ' (' + f.items.length + ')');
        filterChip.appendChild(flabel);
        var fclr = htmlEl('button', 'rmap-filter-clear', '×');
        fclr.type = 'button';
        fclr.setAttribute('aria-label', 'Clear field filter');
        fclr.addEventListener('click', function () {
          pinnedField = -1;
          updateFilterChip();
          applyHighlight();
          renderMobile();
        });
        filterChip.appendChild(fclr);
        filterChip.hidden = false;
        return;
      }

      filterChip.hidden = true;
    }

    // ------------------------------------------------------------------
    // Mode Switching
    // ------------------------------------------------------------------
    function setMode(nextMode, opts) {
      opts = opts || {};
      if (nextMode === mode) {
        if (opts.focusCoauthor) focusCoauthorByName(opts.focusCoauthor);
        return;
      }

      if (!opts.keepPopover) closePopover();
      prevMode = mode;
      mode = nextMode;

      // Capture current live positions as morph start
      for (var i = 0; i < curPos.length; i++) {
        fromPos[i].x = curPos[i].x + drift[i].x;
        fromPos[i].y = curPos[i].y + drift[i].y;
        curPos[i].x = fromPos[i].x;
        curPos[i].y = fromPos[i].y;
        drift[i].x = 0;
        drift[i].y = 0;
      }

      if (mode !== 'coauthors') {
        hoveredAuthor = -1;
        pinnedAuthor = -1;
      } else {
        pinnedField = -1;
      }

      if (opts.focusCoauthor) {
        focusCoauthorByName(opts.focusCoauthor);
      }

      modeBtns.forEach(function (btn) {
        var active = btn.getAttribute('data-mode') === mode;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      });

      if (hintEl) {
        if (mode === 'coauthors') {
          hintEl.textContent = 'Hover or click a co-author to trace shared works';
        } else if (mode === 'timeline') {
          hintEl.textContent = 'Hover to trace links across years · Click for details';
        } else {
          hintEl.textContent = 'Hover to trace links · Click any node for details';
        }
      }

      morphStart = window.performance.now();
      morphing = true;
      updateFilterChip();
      applyHighlight();
      kickAnim();
      renderMobile();
    }

    function focusCoauthorByName(name) {
      for (var i = 0; i < data.authors.length; i++) {
        if (data.authors[i].name === name) {
          pinnedAuthor = i;
          updateFilterChip();
          applyHighlight();
          renderMobile();
          return;
        }
      }
    }

    modeBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        setMode(btn.getAttribute('data-mode'));
      });
    });

    // ------------------------------------------------------------------
    // Non-Obstructive Rich Click Popover
    // ------------------------------------------------------------------
    function positionPopover(idx) {
      if (!popover || idx < 0) return;
      var stageRect = stage.getBoundingClientRect();
      var widgetRect = widget.getBoundingClientRect();
      var svgRect = svg.getBoundingClientRect();
      if (!svgRect.width || !svgRect.height) return;

      var p = getDisplayPos(idx);
      var nodeX = (p.x / W) * svgRect.width + (svgRect.left - widgetRect.left);
      var nodeY = (p.y / H) * svgRect.height + (svgRect.top - widgetRect.top);

      var popW = popover.offsetWidth || 440;
      var popH = popover.offsetHeight || 220;
      var margin = 14;
      var gap = 22;
      var wW = widget.clientWidth;

      var left, top;
      // Prefer placing to the right or left of the clicked node so it never obscures it
      if (nodeX + gap + popW + margin <= wW) {
        left = nodeX + gap;
        top = nodeY - popH * 0.42;
      } else if (nodeX - gap - popW >= margin) {
        left = nodeX - gap - popW;
        top = nodeY - popH * 0.42;
      } else {
        // Place cleanly above or below
        left = clamp(nodeX - popW / 2, margin, Math.max(margin, wW - popW - margin));
        var stageTopOffset = stageRect.top - widgetRect.top;
        if (nodeY - gap - popH >= stageTopOffset + 8) {
          top = nodeY - gap - popH;
        } else {
          top = nodeY + gap;
        }
      }

      // Clamp vertically inside widget (allowing slight tasteful overflow below toolbar if short)
      var toolbarH = (stageRect.top - widgetRect.top) + 8;
      var maxTop = Math.max(toolbarH, widget.clientHeight - popH - 10);
      top = clamp(top, toolbarH, maxTop);
      left = clamp(left, margin, Math.max(margin, wW - popW - margin));

      popover.style.left = Math.round(left) + 'px';
      popover.style.top = Math.round(top) + 'px';
    }

    function jumpToResearchItem(itemId) {
      var target = document.getElementById('item-' + itemId) ||
                   document.querySelector('[data-item-id="' + itemId + '"]');
      if (!target) return false;
      target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
      // Auto-expand abstract drawer if the item has one
      if (target.querySelector('.writing-drawer')) {
        target.classList.add('expanded');
      }
      target.classList.remove('rmap-row-flash');
      void target.offsetWidth;
      target.classList.add('rmap-row-flash');
      return true;
    }

    function openPopover(idx) {
      selectedItem = idx;
      hideHoverLabel();
      var it = data.items[idx];

      popover.style.setProperty('--pop-accent', 'var(' + it.colorVar + ')');
      popover.innerHTML = '';

      // Top metadata row
      var top = htmlEl('div', 'rmap-pop-top');
      var meta = htmlEl('div', 'rmap-pop-meta');

      var fieldBadge = htmlEl('span', 'rmap-pop-field');
      fieldBadge.appendChild(htmlEl('span', 'rmap-pop-field-dot'));
      fieldBadge.appendChild(document.createTextNode(it.fieldName));
      meta.appendChild(fieldBadge);

      var statusText = (it.kind === 'dataset' ? 'Dataset · ' : '') + it.statusLabel + ' · ' + it.year;
      meta.appendChild(htmlEl('span', 'rmap-pop-status', statusText));
      top.appendChild(meta);

      var closeBtn = htmlEl('button', 'rmap-pop-close', '×');
      closeBtn.type = 'button';
      closeBtn.setAttribute('aria-label', 'Close details');
      closeBtn.addEventListener('click', closePopover);
      top.appendChild(closeBtn);
      popover.appendChild(top);

      // Body (optional thumbnail + details)
      var body = htmlEl('div', 'rmap-pop-body');
      if (it.image) {
        var thumb = htmlEl('div', 'rmap-pop-thumb');
        var img = document.createElement('img');
        img.src = resolveAssetUrl(it.image, data.baseUrl);
        img.alt = it.shortTitle;
        img.loading = 'lazy';
        thumb.appendChild(img);
        body.appendChild(thumb);
      }

      var content = htmlEl('div', 'rmap-pop-content');
      content.appendChild(htmlEl('h4', 'rmap-pop-title', it.title));

      // Authors with clickable co-author pills
      var authRow = htmlEl('div', 'rmap-pop-authors');
      if (it.isSolo) {
        authRow.appendChild(htmlEl('span', 'rmap-pop-author-me', data.me));
        authRow.appendChild(htmlEl('span', 'rmap-pop-author-solo', '· Solo'));
      } else {
        it.authors.forEach(function (name) {
          if (name === data.me) {
            authRow.appendChild(htmlEl('span', 'rmap-pop-author-me', name));
          } else {
            var pill = htmlEl('button', 'rmap-coauthor-pill');
            pill.type = 'button';
            pill.title = 'View ' + name + ' in Co-authors network';
            pill.appendChild(document.createTextNode(name));
            var ico = htmlEl('span', 'rmap-coauthor-pill-icon', '◎');
            pill.appendChild(ico);
            pill.addEventListener('click', function () {
              setMode('coauthors', { focusCoauthor: name });
            });
            authRow.appendChild(pill);
          }
        });
      }
      content.appendChild(authRow);

      if (it.venue) {
        var venueP = htmlEl('p', 'rmap-pop-summary');
        venueP.style.marginBottom = '0.35rem';
        venueP.style.fontFamily = 'var(--font-mono)';
        venueP.style.fontSize = '0.72rem';
        venueP.textContent = it.venue;
        content.appendChild(venueP);
      }

      if (it.summary) {
        content.appendChild(htmlEl('p', 'rmap-pop-summary', it.summary));
      }

      if (it.tags.length) {
        var tagsWrap = htmlEl('div', 'rmap-pop-tags');
        it.tags.forEach(function (tg) {
          tagsWrap.appendChild(htmlEl('span', 'rmap-tag-chip', '#' + tg));
        });
        content.appendChild(tagsWrap);
      }

      body.appendChild(content);
      popover.appendChild(body);

      // Action links footer
      var actions = htmlEl('div', 'rmap-pop-actions');

      if (data.context === 'embedded') {
        var jumpBtn = htmlEl('button', 'rmap-pop-action-btn', 'Jump to list ↓');
        jumpBtn.type = 'button';
        jumpBtn.addEventListener('click', function () {
          closePopover();
          jumpToResearchItem(it.id);
        });
        actions.appendChild(jumpBtn);
      } else if (data.researchUrl) {
        var listLink = htmlEl('a', 'rmap-pop-action-link', 'View in Research list →');
        listLink.href = data.researchUrl + '#item-' + encodeURIComponent(it.id);
        actions.appendChild(listLink);
      }

      if (it.pdf) {
        var pdfA = htmlEl('a', 'rmap-pop-action-link', 'PDF ↗');
        pdfA.href = resolveAssetUrl(it.pdf, data.baseUrl);
        pdfA.target = '_blank';
        pdfA.rel = 'noopener';
        actions.appendChild(pdfA);
      }
      if (it.link) {
        var extLabel = it.kind === 'dataset' ? 'Harvard Dataverse ↗' : 'Paper link ↗';
        var extA = htmlEl('a', 'rmap-pop-action-link', extLabel);
        extA.href = it.link;
        extA.target = '_blank';
        extA.rel = 'noopener';
        actions.appendChild(extA);
      }
      if (it.doi && it.doi !== it.link) {
        var doiA = htmlEl('a', 'rmap-pop-action-link', 'DOI ↗');
        doiA.href = it.doi;
        doiA.target = '_blank';
        doiA.rel = 'noopener';
        actions.appendChild(doiA);
      }
      if (it.code) {
        var codeA = htmlEl('a', 'rmap-pop-action-link', 'Code ↗');
        codeA.href = it.code;
        codeA.target = '_blank';
        codeA.rel = 'noopener';
        actions.appendChild(codeA);
      }

      if (actions.children.length > 0) {
        popover.appendChild(actions);
      }

      popover.setAttribute('aria-hidden', 'false');
      popover.classList.add('is-open');
      positionPopover(idx);
      applyHighlight();
    }

    function closePopover() {
      if (selectedItem < 0 && !popover.classList.contains('is-open')) return;
      selectedItem = -1;
      popover.classList.remove('is-open');
      popover.setAttribute('aria-hidden', 'true');
      applyHighlight();
    }

    // ------------------------------------------------------------------
    // Pointer & Touch Events on SVG Stage
    // ------------------------------------------------------------------
    function clientToSvg(clientX, clientY) {
      var rect = svg.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / rect.width) * W,
        y: ((clientY - rect.top) / rect.height) * H
      };
    }

    svg.addEventListener('mousemove', function (ev) {
      if (isTouch || reducedMotion || mode === 'coauthors') return;
      var pt = clientToSvg(ev.clientX, ev.clientY);
      pointer.active = true;
      pointer.x = pt.x;
      pointer.y = pt.y;
      kickAnim();
    });

    svg.addEventListener('mouseleave', function () {
      pointer.active = false;
      hoveredItem = -1;
      hoveredAuthor = -1;
      hideHoverLabel();
      applyHighlight();
      kickAnim();
    });

    // Touch snap-to-nearest-node + click outside closes popover
    svg.addEventListener('click', function (ev) {
      if (isTouch) {
        var pt = clientToSvg(ev.clientX, ev.clientY);
        var best = -1;
        var bestDist = 30;
        for (var i = 0; i < curPos.length; i++) {
          var d = Math.hypot(curPos[i].x - pt.x, curPos[i].y - pt.y);
          if (d < bestDist) {
            bestDist = d;
            best = i;
          }
        }
        if (best >= 0) {
          openPopover(best);
          return;
        }
      }
      closePopover();
    });

    document.addEventListener('click', function (ev) {
      if (selectedItem >= 0 && !widget.contains(ev.target)) {
        closePopover();
      }
    });

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') {
        if (selectedItem >= 0) {
          closePopover();
        } else if (pinnedAuthor >= 0 || pinnedField >= 0) {
          pinnedAuthor = -1;
          pinnedField = -1;
          updateFilterChip();
          applyHighlight();
        }
      }
    });

    window.addEventListener('resize', function () {
      if (selectedItem >= 0) positionPopover(selectedItem);
    });

    // Observe Light/Dark theme switches so anything dynamically rendered stays crisp
    if (window.MutationObserver) {
      var themeObserver = new MutationObserver(function () {
        if (selectedItem >= 0) positionPopover(selectedItem);
      });
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme']
      });
    }

    // ------------------------------------------------------------------
    // Responsive Mobile Renderer (<= 640px)
    // ------------------------------------------------------------------
    var mobileSelectedField = 0;
    var mobileSelectedAuthor = 0;

    function buildMobileCard(it) {
      var card = htmlEl('article', 'rmap-mobile-card');
      card.style.setProperty('--field-color', 'var(' + it.colorVar + ')');

      var meta = htmlEl('div', 'rmap-mobile-card-meta');
      meta.appendChild(htmlEl('span', '', it.fieldShort + (it.kind === 'dataset' ? ' · Dataset' : '')));
      meta.appendChild(htmlEl('span', '', it.statusLabel + ' · ' + it.year));
      card.appendChild(meta);

      card.appendChild(htmlEl('h4', 'rmap-mobile-card-title', it.title));
      if (it.summary) {
        card.appendChild(htmlEl('p', 'rmap-mobile-card-summary', it.summary));
      }

      if (!it.isSolo) {
        var authWrap = htmlEl('div', 'rmap-mobile-card-authors');
        it.coauthors.forEach(function (nm) {
          var pill = htmlEl('button', 'rmap-coauthor-pill', nm);
          pill.type = 'button';
          pill.addEventListener('click', function () {
            for (var ai = 0; ai < data.authors.length; ai++) {
              if (data.authors[ai].name === nm) {
                mobileSelectedAuthor = ai;
                break;
              }
            }
            setMode('coauthors', { focusCoauthor: nm });
          });
          authWrap.appendChild(pill);
        });
        card.appendChild(authWrap);
      }

      var links = htmlEl('div', 'rmap-mobile-card-links');
      if (data.context === 'embedded') {
        var jb = htmlEl('button', 'rmap-pop-action-btn', 'Jump to list ↓');
        jb.type = 'button';
        jb.addEventListener('click', function () { jumpToResearchItem(it.id); });
        links.appendChild(jb);
      } else if (data.researchUrl) {
        var rl = htmlEl('a', 'rmap-pop-action-link', 'Research list →');
        rl.href = data.researchUrl + '#item-' + encodeURIComponent(it.id);
        links.appendChild(rl);
      }
      if (it.link) {
        var la = htmlEl('a', 'rmap-pop-action-link', it.kind === 'dataset' ? 'Dataverse ↗' : 'Link ↗');
        la.href = it.link;
        la.target = '_blank';
        la.rel = 'noopener';
        links.appendChild(la);
      }
      if (it.pdf) {
        var pa = htmlEl('a', 'rmap-pop-action-link', 'PDF ↗');
        pa.href = resolveAssetUrl(it.pdf, data.baseUrl);
        pa.target = '_blank';
        pa.rel = 'noopener';
        links.appendChild(pa);
      }
      if (links.children.length) card.appendChild(links);
      return card;
    }

    function renderMobile() {
      if (!mobileWrap) return;
      mobileWrap.innerHTML = '';

      if (mode === 'map') {
        var grid = htmlEl('div', 'rmap-mobile-grid');
        data.fields.forEach(function (f, fi) {
          var tile = htmlEl('button', 'rmap-mobile-tile' + (fi === mobileSelectedField ? ' is-selected' : ''));
          tile.type = 'button';
          tile.style.setProperty('--field-color', 'var(' + f.colorVar + ')');
          tile.appendChild(htmlEl('span', 'rmap-mobile-tile-name', f.name));
          tile.appendChild(htmlEl('span', 'rmap-mobile-tile-count', f.items.length + (f.items.length === 1 ? ' item' : ' items')));
          tile.addEventListener('click', function () {
            mobileSelectedField = fi;
            renderMobile();
          });
          grid.appendChild(tile);
        });
        mobileWrap.appendChild(grid);

        var activeF = data.fields[mobileSelectedField] || data.fields[0];
        if (activeF) {
          var list = htmlEl('div', 'rmap-mobile-list');
          activeF.items.forEach(function (it) { list.appendChild(buildMobileCard(it)); });
          mobileWrap.appendChild(list);
        }
        return;
      }

      if (mode === 'timeline') {
        var byYear = {};
        data.items.forEach(function (it) {
          if (!byYear[it.year]) byYear[it.year] = [];
          byYear[it.year].push(it);
        });
        var yrs = Object.keys(byYear).map(Number).sort(function (a, b) { return b - a; });
        yrs.forEach(function (yr) {
          mobileWrap.appendChild(htmlEl('div', 'rmap-mobile-year-head', String(yr) + ' · ' + byYear[yr].length + (byYear[yr].length === 1 ? ' item' : ' items')));
          var list = htmlEl('div', 'rmap-mobile-list');
          list.style.marginTop = '0.35rem';
          byYear[yr].forEach(function (it) { list.appendChild(buildMobileCard(it)); });
          mobileWrap.appendChild(list);
        });
        return;
      }

      // Mobile Co-authors view
      if (pinnedAuthor >= 0) mobileSelectedAuthor = pinnedAuthor;
      var pills = htmlEl('div', 'rmap-mobile-pills');
      data.authors.forEach(function (au, ai) {
        var p = htmlEl('button', 'rmap-mobile-pill' + (ai === mobileSelectedAuthor ? ' is-selected' : ''), au.name + ' (' + au.items.length + ')');
        p.type = 'button';
        p.addEventListener('click', function () {
          mobileSelectedAuthor = ai;
          pinnedAuthor = ai;
          updateFilterChip();
          renderMobile();
        });
        pills.appendChild(p);
      });
      mobileWrap.appendChild(pills);

      var chosen = data.authors[mobileSelectedAuthor] || data.authors[0];
      if (chosen) {
        var aList = htmlEl('div', 'rmap-mobile-list');
        chosen.items.forEach(function (idx) { aList.appendChild(buildMobileCard(data.items[idx])); });
        mobileWrap.appendChild(aList);
      }
    }

    // Initial render
    updateTopicEdgePaths();
    updateNodeTransforms();
    renderMobile();

    // Flash target row if arriving on /research/#item-<id> from /research-map/
    if (data.context === 'embedded' && window.location.hash && window.location.hash.indexOf('#item-') === 0) {
      var targetId = decodeURIComponent(window.location.hash.slice('#item-'.length));
      window.setTimeout(function () { jumpToResearchItem(targetId); }, 180);
    }
  }

  function boot() {
    var widgets = document.querySelectorAll('.rmap-widget');
    for (var i = 0; i < widgets.length; i++) {
      initWidget(widgets[i]);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
