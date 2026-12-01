const GITHUB_USER = 'fitzypopper';
const CACHE_TTL = 60 * 60 * 1000; // 1 hour

function cacheGet(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const { data, ts } = JSON.parse(raw);
    if (Date.now() - ts > CACHE_TTL) return null;
    return data;
  } catch { return null; }
}

function cacheSet(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify({ data, ts: Date.now() }));
  } catch {}
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[ch]);
}

function safeUrl(value, fallback = '#') {
  try {
    const url = new URL(value, window.location.href);
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.href : fallback;
  } catch {
    return fallback;
  }
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

let flashTimeout;
function flashMessage(text) {
  const msg = document.getElementById('easter-egg-msg');
  if (!msg) return;
  msg.textContent = text;
  msg.classList.add('show');
  clearTimeout(flashTimeout);
  flashTimeout = setTimeout(() => msg.classList.remove('show'), 3000);
}

async function ghFetch(url) {
  const res = await fetch(url);
  if (!res.ok) {
    const remaining = res.headers.get('x-ratelimit-remaining');
    if (res.status === 403 && remaining === '0') {
      throw new Error('GitHub API rate limit reached');
    }
    throw new Error(`GitHub API ${res.status}`);
  }
  return res.json();
}

const FEATURED_REPOS = [
  { name: 'ChatCPU', tag: 'Cpu emulator' },
  { name: 'fitzypopper.github.io', tag: 'Portfolio (You are here)' },
  { name: 'blog', tag: 'Rants mostly' },
];

// ======================== LANGUAGE COLORS ========================
const LANG_COLORS = {
  Python: '#3572A5',
  Java: '#b07219',
  JavaScript: '#f1e05a',
  TypeScript: '#3178c6',
  HTML: '#e34c26',
  CSS: '#563d7c',
  Shell: '#89e051',
  Bash: '#89e051',
  'C++': '#f34b7d',
  C: '#555555',
  Rust: '#dea584',
  Go: '#00ADD8',
  Lua: '#000080',
  Ruby: '#701516',
  PHP: '#4F5D95',
  Dart: '#00B4AB',
  Kotlin: '#A97BFF',
  Swift: '#F05138',
  Makefile: '#427819',
  Dockerfile: '#384d54',
  'Batch File': '#C1F12E',
  JSON: '#292929',
  YAML: '#cb171e',
  Markdown: '#083fa1',
  VimScript: '#199f4b',
  Assembly: '#6E4C13',
  Zsh: '#120010',
};

function getColor(lang) {
  return LANG_COLORS[lang] || '#8b949e';
}

function getPagesUrl(repo) {
  if (!repo.has_pages) return null;
  const base = 'https://fitzypopper.dpdns.org';
  return repo.name === 'fitzypopper.github.io' ? `${base}/` : `${base}/${repo.name}/`;
}

// ======================== FETCH FEATURED ========================
async function fetchFeatured() {
  const grid = document.getElementById('featured-grid');
  if (!grid) return;
  try {
    const cacheKey = 'featured';
    let data = cacheGet(cacheKey);
    if (!data) {
      data = await Promise.all(
        FEATURED_REPOS.map(async (f) => {
          try {
            const repo = await ghFetch(`https://api.github.com/repos/${GITHUB_USER}/${encodeURIComponent(f.name)}`);
            return { ...f, repo };
          } catch {
            return null;
          }
        })
      );
      cacheSet(cacheKey, data);
    }

    grid.innerHTML = '';
    const cards = data.filter(Boolean);
    if (!cards.length) {
      FEATURED_REPOS.forEach((f) => {
        const card = document.createElement('a');
        card.className = 'featured-card';
        card.href = `https://github.com/${GITHUB_USER}/${encodeURIComponent(f.name)}`;
        card.target = '_blank';
        card.rel = 'noopener';
        card.innerHTML = `
          <h3>${escapeHtml(f.name)}</h3>
          <p>${escapeHtml(f.tag)}</p>
          <span class="featured-tag">${escapeHtml(f.tag)}</span>
        `;
        grid.appendChild(card);
      });
      return;
    }

    cards.forEach(({ name, tag, repo }) => {
      const pagesUrl = getPagesUrl(repo);
      const card = document.createElement('a');
      card.className = 'featured-card';
      card.href = safeUrl(
        pagesUrl || repo.html_url,
        `https://github.com/${GITHUB_USER}/${encodeURIComponent(name)}`
      );
      card.target = '_blank';
      card.rel = 'noopener';
      card.innerHTML = `
        <h3>${escapeHtml(repo.name)}</h3>
        <p>${repo.description ? escapeHtml(repo.description) : '<em>No description</em>'}</p>
        <span class="featured-tag">${escapeHtml(tag)}</span>
      `;
      grid.appendChild(card);
    });
  } catch (err) {
    grid.innerHTML = '<p class="loading-spinner">Failed to load featured repos. <a href="https://github.com/fitzypopper" target="_blank" rel="noopener">View on GitHub</a></p>';
    console.error(err);
  }
}

// ======================== FETCH REPOS ========================
async function fetchRepos() {
  const grid = document.getElementById('projects-grid');
  if (!grid) return;
  try {
    const cacheKey = `repos_${GITHUB_USER}`;
    let repos = cacheGet(cacheKey);
    if (!repos) {
      repos = await ghFetch(
        `https://api.github.com/users/${GITHUB_USER}/repos?per_page=100&sort=updated&direction=desc`
      );
      cacheSet(cacheKey, repos);
    }

    const count = document.getElementById('repo-count');
    if (count) count.textContent = repos.length;

    const visible = repos.filter(
      (r) => !r.fork && (!r.archived || r.stargazers_count > 0)
    );

    if (visible.length === 0) {
      grid.innerHTML = '<p class="loading-spinner">No public repos yet.</p>';
      return;
    }

    grid.innerHTML = '';
    visible.forEach((repo) => {
      const card = document.createElement('div');
      card.className = 'project-card';

      const archivedBadge = repo.archived
        ? '<span class="project-archived">Archived</span>'
        : '';

      card.innerHTML = `
        <div class="project-header">
          <span class="project-name">
            <a href="${safeUrl(repo.html_url)}" target="_blank" rel="noopener">${escapeHtml(repo.name)}</a>
          </span>
          ${archivedBadge}
        </div>
        <p class="project-desc">${repo.description ? escapeHtml(repo.description) : '<em>No description</em>'}</p>
        <div class="project-meta">
          ${
            repo.language
              ? `<span><span class="project-lang-dot" style="background:${getColor(repo.language)}"></span>${escapeHtml(repo.language)}</span>`
              : ''
          }
          ${
            getPagesUrl(repo)
              ? `<span class="project-pages"><a href="${safeUrl(getPagesUrl(repo))}" target="_blank" rel="noopener">&#128279; Live</a></span>`
              : ''
          }
          <span>&#9733; ${Number(repo.stargazers_count) || 0}</span>
          <span>&#9741; ${Number(repo.forks_count) || 0}</span>
        </div>
      `;
      grid.appendChild(card);
    });
  } catch (err) {
    grid.innerHTML = `<p class="loading-spinner">Failed to load repos. <a href="https://github.com/${GITHUB_USER}" target="_blank">View on GitHub</a></p>`;
    console.error(err);
  }
}

// ======================== MOBILE NAV ========================
function initNav() {
  const toggle = document.querySelector('.nav-toggle');
  const links = document.getElementById('primary-nav');
  if (!toggle || !links) return;

  function setOpen(open) {
    links.classList.toggle('active', open);
    toggle.classList.toggle('active', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  }

  toggle.addEventListener('click', () => {
    setOpen(!links.classList.contains('active'));
  });

  links.querySelectorAll('a').forEach((a) => {
    a.addEventListener('click', () => setOpen(false));
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && links.classList.contains('active')) {
      setOpen(false);
      toggle.focus();
    }
  });
  document.addEventListener('click', (event) => {
    if (
      links.classList.contains('active') &&
      !links.contains(event.target) &&
      !toggle.contains(event.target)
    ) {
      setOpen(false);
    }
  });
}

// ======================== NAVBAR SCROLL ========================
function initScrollNav() {
  const navbar = document.getElementById('navbar');
  if (!navbar) return;
  let ticking = false;

  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(() => {
      navbar.style.boxShadow = window.scrollY > 80 ? '0 1px 12px rgba(0,0,0,0.4)' : 'none';
      ticking = false;
    });
  }, { passive: true });
}

// ======================== ACTIVE NAV LINK ========================
function initActiveNav() {
  const links = Array.from(document.querySelectorAll('.nav-links a'));
  const sections = links
    .map((link) => document.getElementById(link.getAttribute('href')?.slice(1)))
    .filter(Boolean);
  if (!sections.length || !('IntersectionObserver' in window)) return;

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        links.forEach((link) => {
          link.classList.toggle('active', link.getAttribute('href') === `#${entry.target.id}`);
        });
      });
    },
    { rootMargin: '-30% 0px -60% 0px' }
  );
  sections.forEach((section) => observer.observe(section));
}

// ======================== SKILL BARS ========================
function initSkillBars() {
  const fills = document.querySelectorAll('.skill-fill');
  fills.forEach((el) => {
    el.style.setProperty('--level', el.dataset.level);
  });

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const bars = entry.target.querySelectorAll('.skill-fill');
          bars.forEach((bar, i) => {
            setTimeout(() => bar.classList.add('animated'), i * 80);
          });
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.2 }
  );

  document.querySelectorAll('.skill-category').forEach((cat) => observer.observe(cat));
}

// ======================== REPO WEB ========================
const FOLLOWED_USERS = [
  'fitzypopper',
  'face-hh',
  'rooootdev',
  'Ahmadv999',
];

const USER_COLORS = [
  '#7ee787',
  '#79c0ff',
  '#d2a8ff',
  '#ffa657',
  '#ff7b72',
  '#a5d6ff',
  '#f778ba',
  '#56d364',
];

function getUserColor(index) {
  return USER_COLORS[index % USER_COLORS.length];
}

async function fetchAllRepos() {
  const cacheKey = 'repos_all';
  const cached = cacheGet(cacheKey);
  if (cached) return cached;

  const allRepos = [];
  for (const user of FOLLOWED_USERS) {
    try {
      let repos;
      if (user === GITHUB_USER) {
        repos = cacheGet(`repos_${GITHUB_USER}`) || await ghFetch(
          `https://api.github.com/users/${user}/repos?per_page=100&sort=updated&direction=desc`
        );
        cacheSet(`repos_${GITHUB_USER}`, repos);
      } else {
        repos = await ghFetch(
          `https://api.github.com/users/${user}/repos?per_page=100&sort=updated&direction=desc`
        );
      }
      repos.forEach((r) => { r._owner = user; });
      allRepos.push(...repos);
    } catch (e) {
      console.error(`Failed to fetch repos for ${user}`, e);
    }
  }
  if (allRepos.length) cacheSet(cacheKey, allRepos);
  return allRepos;
}

async function fetchContributors(owner, repo) {
  const cacheKey = `contrib_${owner}_${repo}`;
  const cached = cacheGet(cacheKey);
  if (cached) return cached;

  try {
    const data = await ghFetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contributors?per_page=30`
    );
    cacheSet(cacheKey, data);
    return data;
  } catch {
    return [];
  }
}

function initRepoWeb() {
  const container = document.getElementById('web-graph');
  const section = document.getElementById('web');
  if (!container) return;

  if (typeof d3 === 'undefined') {
    container.innerHTML = '<p class="loading-spinner">Interactive graph unavailable (D3 failed to load).</p>';
    return;
  }

  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    buildRepoWeb(container).catch((err) => {
      console.error(err);
      container.innerHTML = '<p class="loading-spinner">Failed to load the repo web. <a href="https://github.com/fitzypopper" target="_blank" rel="noopener">Visit GitHub</a></p>';
    });
  };

  if (!('IntersectionObserver' in window)) { start(); return; }
  const observer = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting)) {
      observer.disconnect();
      start();
    }
  }, { rootMargin: '300px' });
  observer.observe(section || container);
}

async function buildRepoWeb(container) {
  container.innerHTML = '<div class="loading-spinner">Loading web...</div>';

  const allRepos = await fetchAllRepos();

  const visible = allRepos.filter(
    (r) => !r.fork && (!r.archived || r.stargazers_count > 0)
  );

  if (!visible.length) {
    container.innerHTML = '<p class="loading-spinner">No repos to graph.</p>';
    return;
  }

  const ownerNodes = {};
  FOLLOWED_USERS.forEach((user, i) => {
    ownerNodes[user] = {
      id: user,
      name: user,
      url: `https://github.com/${user}`,
      isCenter: true,
      color: getUserColor(i),
    };
  });

  const repoNodes = visible.map((repo) => ({
    id: repo.full_name,
    name: repo.name,
    url: getPagesUrl(repo) || repo.html_url,
    lang: repo.language,
    hasPages: !!getPagesUrl(repo),
    desc: repo.description || '',
    stars: repo.stargazers_count,
    owner: repo._owner,
    color: getUserColor(FOLLOWED_USERS.indexOf(repo._owner)),
  }));

  const nodes = [...Object.values(ownerNodes), ...repoNodes];

  const links = repoNodes.map((r) => ({
    source: r.owner,
    target: r.id,
    type: 'owner',
  }));

  const starredRepos = visible.filter((r) => r.stargazers_count > 0).slice(0, 8);

  await Promise.all(
    starredRepos.map(async (repo) => {
      const contribs = await fetchContributors(repo._owner, repo.name);
      const contribNames = contribs.map((c) => c.login);

      FOLLOWED_USERS.forEach((user) => {
        if (user !== repo._owner && contribNames.includes(user)) {
          links.push({
            source: user,
            target: repo.full_name,
            type: 'contributor',
          });
        }
      });
    })
  );

  container.innerHTML = '';
  const width = container.clientWidth;
  const height = container.clientHeight;

  const svg = d3
    .select(container)
    .append('svg')
    .attr('width', width)
    .attr('height', height)
    .attr('viewBox', [0, 0, width, height]);

  const g = svg.append('g');

  const link = g
    .append('g')
    .selectAll('line')
    .data(links)
    .join('line')
    .attr('stroke', (d) => d.type === 'contributor' ? '#d2a8ff' : '#30363d')
    .attr('stroke-opacity', (d) => d.type === 'contributor' ? 0.6 : 0.7)
    .attr('stroke-width', (d) => d.type === 'contributor' ? 1.5 : 1)
    .attr('stroke-dasharray', (d) => d.type === 'contributor' ? '6,3' : 'none');

  const node = g
    .append('g')
    .selectAll('circle')
    .data(nodes)
    .join('circle')
    .attr('r', (n) => (n.isCenter ? 16 : 7 + Math.min(7, Math.log2(1 + (n.stars || 0)))))
    .attr('fill', (n) => n.color || '#8b949e')
    .attr('stroke', '#0d1117')
    .attr('stroke-width', 2)
    .attr('tabindex', 0)
    .attr('role', 'link')
    .attr('aria-label', (n) => `${n.name}${n.desc ? ` :: ${n.desc}` : ''}`)
    .style('cursor', 'pointer');

  const labels = g
    .append('g')
    .selectAll('text')
    .data(nodes)
    .join('text')
    .text((n) => n.name)
    .attr('fill', '#8b949e')
    .attr('font-size', '11px')
    .attr('text-anchor', 'middle')
    .style('pointer-events', 'none');

  const tooltip = d3
    .select(container)
    .append('div')
    .attr('class', 'web-tooltip')
    .style('opacity', 0);

  const simulation = d3
    .forceSimulation(nodes)
    .force(
      'link',
      d3.forceLink(links).id((d) => d.id).distance(100).strength(0.3)
    )
    .force('charge', d3.forceManyBody().strength(-300))
    .force('collide', d3.forceCollide().radius(24))
    .force('x', d3.forceX(width / 2).strength(0.06))
    .force('y', d3.forceY(height / 2).strength(0.06));

  simulation.on('tick', () => {
    link
      .attr('x1', (d) => d.source.x)
      .attr('y1', (d) => d.source.y)
      .attr('x2', (d) => d.target.x)
      .attr('y2', (d) => d.target.y);
    node.attr('cx', (d) => d.x).attr('cy', (d) => d.y);
    labels
      .attr('x', (d) => d.x)
      .attr('y', (d) => d.y + (d.isCenter ? 30 : 16));
  });

  function showTooltip(event, d) {
    const box = container.getBoundingClientRect();
    const x = typeof event.pageX === 'number' ? event.pageX : box.left + window.scrollX + d.x;
    const y = typeof event.pageY === 'number' ? event.pageY : box.top + window.scrollY + d.y;
    tooltip
      .html(
        `<strong>${escapeHtml(d.name)}</strong>` +
          (d.lang ? ` <span class="tooltip-lang">${escapeHtml(d.lang)}</span>` : '') +
          (d.hasPages ? ' <span class="tooltip-live">Live</span>' : '') +
          (d.isCenter ? '' : `<br/><small>${escapeHtml(d.desc || d.url)}</small>`)
      )
      .style('left', x + 12 + 'px')
      .style('top', y - 30 + 'px')
      .style('opacity', 1);
  }

  node
    .on('mouseover', showTooltip)
    .on('mousemove', showTooltip)
    .on('mouseout', () => tooltip.style('opacity', 0))
    .on('focus', showTooltip)
    .on('blur', () => tooltip.style('opacity', 0))
    .on('click', (event, d) => window.open(safeUrl(d.url), '_blank', 'noopener'))
    .on('keydown', (event, d) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        window.open(safeUrl(d.url), '_blank', 'noopener');
      }
    });

  node.call(
    d3
      .drag()
      .on('start', (event, d) => {
        if (!event.active) simulation.alphaTarget(0.3).restart();
        event.sourceEvent.stopPropagation();
        d.fx = d.x;
        d.fy = d.y;
      })
      .on('drag', (event, d) => {
        d.fx = event.x;
        d.fy = event.y;
      })
      .on('end', (event, d) => {
        if (!event.active) simulation.alphaTarget(0);
        d.fx = null;
        d.fy = null;
      })
  );

  svg.call(
    d3
      .zoom()
      .scaleExtent([0.5, 3])
      .on('zoom', (event) => g.attr('transform', event.transform))
  );
}

// ======================== FETCH BLOG ========================
async function fetchBlog() {
  const grid = document.getElementById('blog-grid');
  try {
    const cacheKey = 'blog_posts';
    let posts = cacheGet(cacheKey);
    if (!posts) {
      const feedRes = await fetch('https://fitzypopper.dpdns.org/blog/feed.xml');
      if (feedRes.ok) {
        const doc = new DOMParser().parseFromString(await feedRes.text(), 'text/xml');
        const atomEntries = doc.getElementsByTagNameNS('*', 'entry');
        const entries = Array.from(
          atomEntries.length ? atomEntries : doc.getElementsByTagNameNS('*', 'item')
        );
        const first = (el, name) => el.getElementsByTagNameNS('*', name)[0];
        const textOf = (el, name) => first(el, name)?.textContent?.trim() || '';

        posts = entries.slice(0, 3).map((entry) => {
          const link = first(entry, 'link');
          const url = (link?.getAttribute('href') || link?.textContent || '')
            .replace('/blog/blog/', '/blog/');
          const summary = textOf(entry, 'summary') || textOf(entry, 'description');
          return {
            title: textOf(entry, 'title') || 'Untitled',
            url: url || 'https://fitzypopper.dpdns.org/blog/',
            date: formatDate(
              textOf(entry, 'published') || textOf(entry, 'pubDate') || textOf(entry, 'updated')
            ),
            excerpt: summary.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, 110),
          };
        });
        if (posts.length) cacheSet(cacheKey, posts);
      }

      if (!posts || !posts.length) {
        const res = await ghFetch(
          `https://api.github.com/repos/${GITHUB_USER}/blog/contents/_posts`
        );
        posts = res
          .filter((f) => f.name.endsWith('.md') || f.name.endsWith('.markdown'))
          .sort((a, b) => b.name.localeCompare(a.name))
          .slice(0, 3)
          .map((f) => {
            const match = f.name.match(/^(\d{4})-(\d{2})-(\d{2})-(.+)\.(md|markdown)$/);
            if (!match) return null;
            const [, year, month, day, slug] = match;
            return {
              title: slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
              url: `https://fitzypopper.dpdns.org/blog/${year}/${month}/${day}/${slug}/`,
              date: formatDate(`${year}-${month}-${day}`),
              excerpt: '',
            };
          })
          .filter(Boolean);
        cacheSet(cacheKey, posts);
      }
    }

    if (!posts || posts.length === 0) {
      grid.innerHTML = '<p class="loading-spinner">No posts yet.</p>';
      return;
    }

    grid.innerHTML = '';
    posts.forEach((post) => {
      const card = document.createElement('a');
      card.className = 'blog-card';
      card.href = safeUrl(post.url, 'https://fitzypopper.dpdns.org/blog/');
      card.target = '_blank';
      card.rel = 'noopener';
      card.innerHTML = `
        <span class="blog-card-title">${escapeHtml(post.title)}</span>
        ${post.date ? `<span class="blog-card-date">${escapeHtml(post.date)}</span>` : ''}
        ${post.excerpt ? `<span class="blog-card-excerpt">${escapeHtml(post.excerpt)}&hellip;</span>` : ''}
        <span class="blog-card-read">Read post &rarr;</span>
      `;
      grid.appendChild(card);
    });
  } catch (err) {
    grid.innerHTML = `<p class="loading-spinner">Failed to load posts. <a href="https://fitzypopper.dpdns.org/blog/" target="_blank">Visit blog</a></p>`;
    console.error(err);
  }
}

// ======================== RICKROLL ========================
function initRickroll() {
  const toggle = document.getElementById('theme-toggle');
  const overlay = document.getElementById('rickroll-overlay');
  const close = document.getElementById('rickroll-close');
  const video = document.getElementById('rickroll-video');
  if (!toggle || !overlay || !close || !video) return;

  function open() {
    overlay.classList.add('active');
    video.muted = false;
    if (!prefersReducedMotion()) video.play().catch(() => {});
    close.focus();
  }

  function shut() {
    overlay.classList.remove('active');
    video.muted = true;
    video.pause();
    video.currentTime = 0;
    toggle.focus();
  }

  toggle.addEventListener('click', open);
  close.addEventListener('click', shut);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && overlay.classList.contains('active')) shut();
  });
}

// ======================== EASTER EGGS ========================
function initEasterEggs() {
  const reduceMotion = prefersReducedMotion();
  const showMsg = flashMessage;

  const konamiCode = [
    'ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown',
    'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight',
    'b', 'a'
  ];
  let konamiIndex = 0;
  let typeBuffer = '';

  document.addEventListener('keydown', (e) => {
    if (e.key === konamiCode[konamiIndex]) {
      konamiIndex++;
      if (konamiIndex === konamiCode.length) {
        showMsg('You found the Konami Code! +30 lives (you still die)');
        if (!reduceMotion) {
          document.body.style.transition = 'transform 0.5s';
          document.body.style.transform = 'rotate(360deg)';
          setTimeout(() => {
            document.body.style.transform = '';
            document.body.style.transition = '';
          }, 600);
        }
        konamiIndex = 0;
        return;
      }
    } else {
      konamiIndex = 0;
    }

    typeBuffer += e.key.toLowerCase();
    if (typeBuffer.length > 20) typeBuffer = typeBuffer.slice(-20);

    if (typeBuffer.includes('cool')) {
      showMsg("You're pretty cool yourself.");
      typeBuffer = '';
    } else if (typeBuffer.includes('sudo')) {
      showMsg("Nice try. You're not root here.");
      typeBuffer = '';
    } else if (typeBuffer.includes('hello there')) {
      showMsg('General Kenobi!');
      typeBuffer = '';
    } else if (typeBuffer.includes('42')) {
      showMsg('The Answer to Life, the Universe, and Everything.');
      typeBuffer = '';
    } else if (typeBuffer.includes('party')) {
      showMsg('its party time');
      confetti();
      typeBuffer = '';
    } else if (typeBuffer.includes('rm -rf')) {
      showMsg("I'm watching you.");
      typeBuffer = '';
    } else if (typeBuffer.includes('help')) {
      showMsg('Easter eggs: type cool, sudo, hello there, 42, party, rm -rf');
      typeBuffer = '';
    }
  });

  let nameClicks = 0;
  const heroName = document.querySelector('.hero-name');
  if (heroName) {
    heroName.style.cursor = 'pointer';
    heroName.addEventListener('click', () => {
      nameClicks++;
      if (nameClicks === 5) {
        showMsg('ok stop clicking me');
        nameClicks = 0;
      }
    });
  }

  let footerClicks = 0;
  const footer = document.querySelector('footer');
  if (footer) {
    footer.style.cursor = 'pointer';
    footer.addEventListener('click', () => {
      footerClicks++;
      if (footerClicks === 10) {
        document.body.classList.toggle('power-user');
        showMsg(document.body.classList.contains('power-user') ? 'Power user mode ON' : 'Power user mode OFF');
        footerClicks = 0;
      }
    });
  }

  let lastScroll = 0;
  let fastScrollCount = 0;
  let scrollTicking = false;
  const secretSection = document.getElementById('secret-section');
  window.addEventListener('scroll', () => {
    if (scrollTicking) return;
    scrollTicking = true;
    window.requestAnimationFrame(() => {
      const current = window.scrollY;
      const scrollSpeed = Math.abs(current - lastScroll);
      lastScroll = current;
      if (scrollSpeed > 150) {
        if (!reduceMotion) {
          document.body.style.transition = 'transform 0.1s';
          document.body.style.transform = `rotate(${(Math.random() - 0.5) * 2}deg)`;
          setTimeout(() => { document.body.style.transform = ''; }, 100);
        }
        fastScrollCount++;
        if (fastScrollCount >= 5 && secretSection) {
          secretSection.classList.add('revealed');
          showMsg('You found the secret section!');
          fastScrollCount = -999;
        }
      }
      scrollTicking = false;
    });
  }, { passive: true });

  let tabMsgShown = false;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !tabMsgShown) {
      tabMsgShown = true;
    } else if (!document.hidden && tabMsgShown) {
      showMsg('Welcome back. We missed you.');
      tabMsgShown = false;
    }
  });

  let idleTimer = null;
  const aboutSection = document.getElementById('about');
  if (aboutSection) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          idleTimer = setTimeout(() => {
            showMsg('Are you still reading? Go touch some grass.');
          }, 120000);
        } else {
          clearTimeout(idleTimer);
        }
      });
    }, { threshold: 0.5 });
    observer.observe(aboutSection);
  }
}

function confetti() {
  if (prefersReducedMotion()) return;
  for (let i = 0; i < 50; i++) {
    const el = document.createElement('div');
    el.style.cssText = `
      position: fixed;
      top: -10px;
      left: ${Math.random() * 100}vw;
      width: ${6 + Math.random() * 6}px;
      height: ${6 + Math.random() * 6}px;
      background: hsl(${Math.random() * 360}, 80%, 60%);
      border-radius: ${Math.random() > 0.5 ? '50%' : '0'};
      z-index: 99999;
      pointer-events: none;
      animation: confetti-fall ${1 + Math.random() * 2}s linear forwards;
    `;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }
}

const confettiStyle = document.createElement('style');
confettiStyle.textContent = `
  @keyframes confetti-fall {
    to {
      transform: translateY(110vh) rotate(${360 + Math.random() * 720}deg);
      opacity: 0;
    }
  }
  .power-user .section-title::before {
    content: '[pro] ';
  }
`;
document.head.appendChild(confettiStyle);

// ======================== MUSIC ========================
function initMusic() {
  const btn = document.getElementById('music-toggle');
  const audio = document.getElementById('bg-music');
  if (!btn || !audio) return;

  const MUTED_KEY = 'aria_math_muted';
  const wasMuted = localStorage.getItem(MUTED_KEY) === 'true';

  audio.volume = 0.3;

  const iconPlay = btn.querySelector('.icon-play');
  const iconMute = btn.querySelector('.icon-mute');

  function setIcon(muted) {
    if (iconPlay) iconPlay.style.display = muted ? 'none' : '';
    if (iconMute) iconMute.style.display = muted ? '' : 'none';
    btn.setAttribute('aria-label', muted ? 'Play background music' : 'Mute background music');
    btn.setAttribute('aria-pressed', String(!muted));
  }

  if (!wasMuted) {
    audio.muted = false;
    audio.play().catch(() => {
      const unlock = () => {
        audio.muted = false;
        audio.play().catch(() => {});
        document.removeEventListener('click', unlock);
        document.removeEventListener('keydown', unlock);
      };
      document.addEventListener('click', unlock);
      document.addEventListener('keydown', unlock);
    });
    btn.classList.add('playing');
    setIcon(false);
  } else {
    audio.muted = true;
    btn.classList.remove('playing');
    setIcon(true);
  }

  btn.addEventListener('click', () => {
    const willMute = !audio.muted;
    audio.muted = willMute;
    localStorage.setItem(MUTED_KEY, willMute);
    btn.classList.toggle('playing', !willMute);
    setIcon(willMute);

    if (!willMute) {
      audio.play().catch(() => {});
    }
  });
}

// ======================== CUBE SPIN ========================
function initCube() {
  const wrap = document.querySelector('.hero-avatar-wrap');
  if (!wrap || prefersReducedMotion()) return;

  const SPEED_KEY = 'cube_spin_speed';
  const DIR_KEY = 'cube_spin_dir';
  const START_KEY = 'cube_spin_start';

  const params = new URLSearchParams(window.location.search);
  if (params.has('reset')) {
    [SPEED_KEY, DIR_KEY, START_KEY].forEach((key) => {
      try { localStorage.removeItem(key); } catch {}
    });
    params.delete('reset');
    const search = params.toString();
    window.history.replaceState(null, '', window.location.pathname + (search ? `?${search}` : '') + window.location.hash);
    flashMessage('Cube spin reset to 1x.');
  }

  const stored = Number(localStorage.getItem(SPEED_KEY));
  const speed = Number.isFinite(stored) && stored >= 1 ? stored * 1.5 : 1;
  try { localStorage.setItem(SPEED_KEY, String(speed)); } catch {}

  const loadJSON = (key) => {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  };
  const saveJSON = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
  };

  const dir = loadJSON(DIR_KEY) || {
    x: Math.random() < 0.5 ? -1 : 1,
    y: Math.random() < 0.5 ? -1 : 1,
    z: Math.random() < 0.5 ? -1 : 1,
  };
  saveJSON(DIR_KEY, dir);

  const start = loadJSON(START_KEY) || {
    x: Math.floor(Math.random() * 360),
    y: Math.floor(Math.random() * 360),
    z: Math.floor(Math.random() * 360),
  };
  saveJSON(START_KEY, start);

  const duration = (base) => `${(base / speed).toFixed(2)}s`;
  wrap.style.setProperty('--spin-z-duration', duration(10));
  wrap.style.setProperty('--spin-x-duration', duration(8));
  wrap.style.setProperty('--spin-y-duration', duration(6));

  wrap.style.setProperty('--start-x', `${start.x}deg`);
  wrap.style.setProperty('--start-y', `${start.y}deg`);
  wrap.style.setProperty('--start-z', `${start.z}deg`);
  wrap.style.setProperty('--end-x', `${start.x + dir.x * 360}deg`);
  wrap.style.setProperty('--end-y', `${start.y + dir.y * 360}deg`);
  wrap.style.setProperty('--end-z', `${start.z + dir.z * 360}deg`);

  const scene = document.querySelector('.cube-scene');
  if (scene) {
    scene.style.cursor = 'pointer';
    scene.title = 'Double-click to reset the cube spin';
    scene.addEventListener('dblclick', () => {
      try { localStorage.removeItem(SPEED_KEY); } catch {}
      flashMessage('Cube spin reset to 1x.');
      const base = { z: 10, x: 8, y: 6 };
      wrap.style.setProperty('--spin-z-duration', `${base.z}s`);
      wrap.style.setProperty('--spin-x-duration', `${base.x}s`);
      wrap.style.setProperty('--spin-y-duration', `${base.y}s`);
    });
  }
}

// ======================== UNKERNEL EMBED ========================
async function initUnkernel() {
  const container = document.getElementById('unkernel-terminal');
  const status = document.getElementById('unkernel-status');
  if (!container) return;

  // Don't pull the kernel image (or the CDN modules) until the section is near
  if ('IntersectionObserver' in window) {
    await new Promise((resolve) => {
      const observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          resolve();
        }
      }, { rootMargin: '400px' });
      observer.observe(document.getElementById('try-linux') || container);
    });
  }

  if (typeof WebAssembly.Suspending === 'undefined') {
    container.innerHTML = '<p style="padding:20px;color:var(--text-primary);font-family:var(--font-mono);">Your browser does not support JSPI. Use Chrome/Edge 137+, Firefox 153+, or Safari 27+.</p>';
    if (status) status.style.display = 'none';
    return;
  }

  if (status) status.style.display = 'block';

  try {
    const [{ createKernel }, { Terminal }, { FitAddon }] = await Promise.all([
      import('https://cdn.jsdelivr.net/npm/unkernel@0.3.0-261129-61519ce/+esm'),
      import('https://cdn.jsdelivr.net/npm/@xterm/xterm@5.5.0/+esm'),
      import('https://cdn.jsdelivr.net/npm/@xterm/addon-fit@0.10.0/+esm'),
    ]);

    const term = new Terminal({
      cursorBlink: true,
      fontFamily: 'ui-monospace, "JetBrains Mono", "SF Mono", "Menlo", monospace',
      fontSize: 13,
      theme: {
        background: '#0f0f0f',
        foreground: '#d4d0c8',
        cursor: '#d79921',
      },
      scrollback: 1000,
      convertEol: true,
      rows: 20,
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(container);

    requestAnimationFrame(() => {
      fitAddon.fit();
    });

    term.writeln('[33m[ system ] Booting Alpine on Unkernel...[0m');
    term.writeln('[90m[ system ] This takes a few seconds if emulating ARM64.[0m');
    term.writeln('');

    const vm = await createKernel({ distro: '/distros/alpine.erofs' });

    vm.onOutput((bytes) => term.write(bytes));
    term.onData((data) => vm.write(data));

    setTimeout(() => {
      vm.write('\n');
    }, 1000);

    // Let the wheel scroll the page while there is still page left;
    // at the page edges the terminal keeps its own scrollback.
    container.addEventListener('wheel', (event) => {
      const atTop = window.scrollY <= 0;
      const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1;
      if ((event.deltaY > 0 && !atBottom) || (event.deltaY < 0 && !atTop)) {
        event.preventDefault();
        window.scrollBy(0, event.deltaY);
      }
    }, { passive: false });

    const ro = new ResizeObserver(() => {
      fitAddon.fit();
    });
    ro.observe(container);

    if (status) status.style.display = 'none';
  } catch (err) {
    console.error('Unkernel boot failed:', err);
    container.innerHTML = '<p style="padding:20px;color:var(--text-primary);font-family:var(--font-mono);">Failed to boot. Range requests may be unsupported on this host. See console for details.</p>';
    if (status) status.style.display = 'none';
  }
}

// ======================== INIT ========================
document.addEventListener('DOMContentLoaded', () => {
  initMusic();
  initCube();
  initNav();
  initScrollNav();
  initActiveNav();
  initSkillBars();
  initRickroll();
  initEasterEggs();
  fetchFeatured();
  fetchBlog();
  fetchRepos();
  initRepoWeb();
  initUnkernel();
});