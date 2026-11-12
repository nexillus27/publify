const $ = (s, el = document) => el.querySelector(s);
const state = { view: 'dashboard', clients: [], id: null, tab: 'posts', search: '', month: new Date(), day: null };
const cur = () => state.clients.find((c) => c.id === state.id);

const POST_TYPES = [
  ['advice', 'Conseil'], ['showcase', 'Produit / service'], ['recommendation', 'Recommandation'], ['promo', 'Promo'],
  ['engagement', 'Engagement'], ['inspiration', 'Inspiration'], ['story', 'Histoire'],
];
const TYPE_LABEL = Object.fromEntries(POST_TYPES);
const TEMPLATES_ALL = ['poster', 'split', 'card', 'tips', 'promo', 'burst', 'product', 'quote', 'bold', 'minimal'];
const FONTS = ['Poppins', 'Montserrat', 'Playfair Display', 'DM Sans', 'Space Grotesk', 'Fraunces'];
const pimgs = (p) => p.images || (p.image ? [p.image] : []);
const fmtDate = (d) => new Date(d + 'T00:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

async function api(url, opts = {}) {
  if (opts.body && !(opts.body instanceof FormData)) {
    opts.headers = { 'Content-Type': 'application/json' };
    opts.body = JSON.stringify(opts.body);
  }
  const r = await fetch(url, opts);
  if (r.status === 401) { location.href = '/login'; throw new Error('Session expirée'); }
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || 'Erreur');
  return j;
}

function toast(msg) {
  $('#toast')?.remove();
  const t = document.createElement('div');
  t.id = 'toast';
  t.textContent = msg;
  t.style.cssText = 'position:fixed;bottom:24px;right:24px;background:#17122d;color:#fff;padding:14px 20px;border-radius:14px;box-shadow:0 10px 35px #0004;z-index:30;font-size:13px';
  document.body.append(t);
  setTimeout(() => t.remove(), 2800);
}

async function refresh() {
  if (!state.user) {
    state.user = (await api('/api/auth/status')).user;
    if (!state.user) { location.href = '/login'; return; }
  }
  state.clients = await api('/api/clients');
  if (!cur()) state.id = state.clients[0]?.id || null;
  render();
}

// ---------- modal ----------
function openModal(html, wide = false) {
  $('#modal').className = 'modal' + (wide ? ' wide' : '');
  $('#modal').innerHTML = html;
  $('#modalBack').classList.add('show');
}
const closeModal = () => $('#modalBack').classList.remove('show');
$('#modalBack').onclick = (e) => { if (e.target.id === 'modalBack') closeModal(); };

// ---------- main layout ----------
function topbarHtml() {
  const n = state.user.name;
  return `<header class="top"><div class="hello">Bonjour ${esc(n.split(' ')[0])} 👋</div><div class="tools"><div class="profile"><div class="avatar">${esc(n.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase())}</div><div><strong>${esc(n)}</strong><small>Admin · <a href="#" data-act="logout" style="color:inherit">Déconnexion</a></small></div></div></div></header>`;
}

// ---------- admin settings ----------
async function renderSettings() {
  const s = await api('/api/settings');
  const opt = (list, v) => [...new Set([v, ...list])].map((x) => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('');
  $('#main').innerHTML = `${topbarHtml()}
  <section class="hero" style="min-height:120px"><div><h1>Paramètres <span>& API</span></h1><p>Gérez la connexion à l’IA, les modèles et votre compte administrateur.</p></div></section>
  <div class="settings">
    <section class="panel"><h2>🔑 Clé API OpenAI</h2>
      <p class="hint" style="margin-top:-8px">${s.hasKey ? `Clé enregistrée : <b>${esc(s.keyHint)}</b> (source : ${s.keySource === 'admin' ? 'cette page' : 'fichier .env'})` : '<b style="color:#c0262d">Aucune clé configurée.</b> Sans clé, aucune publication ne peut être générée.'}</p>
      <label>Nouvelle clé API</label><input type="password" id="apikey" placeholder="sk-..." autocomplete="off">
      <div class="modal-actions" style="justify-content:flex-start">
        <button class="secondary" id="test">Tester la connexion</button>
        ${s.keySource === 'admin' ? '<button class="secondary danger" id="clearkey">Supprimer la clé enregistrée</button>' : ''}
      </div>
      <div id="testout" class="hint"></div>
    </section>
    <section class="panel"><h2>🧠 Modèles & qualité</h2>
      <div class="grid2">
        <div><label>Modèle de texte (légendes, titres)</label><input type="text" id="textModel" list="tm" value="${esc(s.textModel)}"><datalist id="tm"></datalist></div>
        <div><label>Modèle d’image (visuels)</label><input type="text" id="imageModel" list="im" value="${esc(s.imageModel)}"><datalist id="im"></datalist></div>
        <div><label>Qualité des images</label><select id="imageQuality">${opt(['low', 'medium', 'high', 'auto'], s.imageQuality)}</select></div>
        <div><label>Format des images</label><select id="imageSize">${[['1024x1024', 'Carré 1:1 (1024×1024)'], ['1024x1536', 'Portrait (1024×1536)'], ['1536x1024', 'Paysage (1536×1024)']].map(([v, n]) => `<option value="${v}" ${v === s.imageSize ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      </div>
      <p class="hint">Qualité plus élevée = meilleur texte dans les images, mais plus cher. Cliquez sur « Tester la connexion » pour lister les modèles disponibles avec votre clé.</p>
      <div class="modal-actions" style="justify-content:flex-start"><button class="primary" id="saveapi">Enregistrer</button></div>
    </section>
    <section class="panel"><h2>👤 Compte administrateur</h2>
      <p class="hint" style="margin-top:-8px">Connecté avec <b>${esc(s.admin.email)}</b></p>
      <div class="grid2">
        <div class="full"><label>Nom affiché</label><input type="text" id="accName" value="${esc(s.admin.name)}"></div>
        <div><label>Mot de passe actuel</label><input type="password" id="accCur" autocomplete="current-password"></div>
        <div><label>Nouveau mot de passe</label><input type="password" id="accNew" autocomplete="new-password" placeholder="8 caractères minimum"></div>
      </div>
      <div class="modal-actions" style="justify-content:flex-start"><button class="primary" id="saveacc">Mettre à jour</button></div>
    </section>
  </div>`;
  const put = (body) => api('/api/settings', { method: 'PUT', body });
  $('#test').onclick = async (e) => {
    const out = $('#testout');
    e.target.disabled = true;
    out.textContent = 'Test en cours…';
    try {
      const r = await api('/api/settings/test', { method: 'POST', body: { openaiKey: $('#apikey').value } });
      $('#tm').innerHTML = r.textModels.map((m) => `<option value="${esc(m)}">`).join('');
      $('#im').innerHTML = r.imageModels.map((m) => `<option value="${esc(m)}">`).join('');
      out.innerHTML = `<b style="color:#13824b">✓ Connexion réussie.</b> ${r.textModels.length} modèles de texte et ${r.imageModels.length} modèles d’image disponibles (cliquez dans les champs de modèle pour choisir).`;
    } catch (err) { out.innerHTML = `<b style="color:#c0262d">✕ ${esc(err.message)}</b>`; }
    e.target.disabled = false;
  };
  $('#clearkey')?.addEventListener('click', async () => { await put({ clearKey: true }); toast('Clé supprimée'); renderSettings(); });
  $('#saveapi').onclick = async () => {
    await put({ openaiKey: $('#apikey').value, textModel: $('#textModel').value, imageModel: $('#imageModel').value, imageQuality: $('#imageQuality').value, imageSize: $('#imageSize').value });
    toast('Paramètres enregistrés ✓');
    renderSettings();
  };
  $('#saveacc').onclick = async () => {
    try {
      const r = await api('/api/settings/account', { method: 'POST', body: { name: $('#accName').value, current: $('#accCur').value, password: $('#accNew').value } });
      state.user.name = r.name;
      toast('Compte mis à jour ✓');
      renderSettings();
    } catch (err) { toast(err.message); }
  };
}

function render() {
  if (state.view === 'settings') return renderSettings();
  const c = cur();
  const all = state.clients;
  const month = new Date().toISOString().slice(0, 7);
  const totalPosts = all.reduce((n, x) => n + x.posts.length, 0);
  const totalProds = all.reduce((n, x) => n + x.products.length, 0);
  const thisMonth = all.reduce((n, x) => n + x.posts.filter((p) => p.week.startsWith(month)).length, 0);
  $('#main').innerHTML = `
  ${topbarHtml()}
  <section class="hero"><div><h1>Gérez vos réseaux sociaux<br>de manière <span>intelligente.</span></h1><p>Créez des publications uniques pour tous vos clients, avec l’IA.</p></div>
    <button class="primary" data-act="new-client">＋ &nbsp; Nouveau client</button></section>
  <section class="stats">
    ${[['♧', all.length, 'Clients actifs'], ['▱', totalPosts, 'Publications créées'], ['▦', totalProds, 'Produits & services'], ['▣', thisMonth, 'Publications ce mois-ci']]
      .map(([i, n, l]) => `<div class="stat"><div class="stat-icon">${i}</div><div><strong>${n}</strong><small>${l}</small></div></div>`).join('')}
  </section>
  <div class="content">
    <section class="panel">
      <div class="clients-header"><h2>Mes clients <small>(${all.length})</small></h2></div>
      <input class="search" id="search" placeholder="Rechercher un client..." value="${esc(state.search)}">
      <div id="clientList" class="client-list"></div>
      <button class="add-client" data-act="new-client">＋ &nbsp; Ajouter un client</button>
    </section>
    <section class="panel" id="center"></section>
    <section class="right" id="right"></section>
  </div>`;
  $('#search').oninput = (e) => { state.search = e.target.value; renderClients(); };
  renderClients();
  renderCenter();
  renderRight();
}

function clientIcon(c, cls = '') {
  return `<div class="client-icon ${c.logo ? 'logo' : ''} ${cls}" ${c.logo ? `style="background-image:url('${c.logo}')"` : ''}>${c.logo ? '' : esc(c.name[0].toUpperCase())}</div>`;
}

function renderClients() {
  const q = state.search.toLowerCase();
  const list = state.clients.filter((c) => c.name.toLowerCase().includes(q));
  $('#clientList').innerHTML = list.map((c) => `
    <button class="client ${c.id === state.id ? 'active' : ''}" data-act="select" data-id="${c.id}">
      ${clientIcon(c)}<div class="client-info"><strong>${esc(c.name)}</strong><small>${c.posts.length} publications</small></div><span class="arrow">›</span></button>`).join('')
    || '<div class="empty">Aucun client trouvé</div>';
}

function renderCenter() {
  const c = cur();
  const el = $('#center');
  if (!c) {
    el.innerHTML = '<div class="empty"><h2>Bienvenue 👋</h2>Ajoutez votre premier client pour commencer à générer des publications.</div>';
    return;
  }
  const sw = c.colors ? `<div class="swatches">${Object.values(c.colors).map((x) => `<i style="background:${x}"></i>`).join('')}</div>` : '';
  el.innerHTML = `
    <div class="selected-banner">${clientIcon(c)}<div><h2>${esc(c.name)}</h2><small>${esc(c.sector || 'Entreprise')}</small></div>${sw}</div>
    <div class="tabs">${[['posts', '▣ &nbsp; Publications'], ['products', '▦ &nbsp; Produits & services'], ['profile', '⚙ &nbsp; Profil de marque']]
      .map(([k, n]) => `<button class="${state.tab === k ? 'active' : ''}" data-act="tab" data-tab="${k}">${n}</button>`).join('')}</div>
    <div id="tabBody"></div>`;
  ({ posts: tabPosts, products: tabProducts, profile: tabProfile })[state.tab](c, $('#tabBody'));
}

// ---------- calendar / right column ----------
function renderRight() {
  const c = cur();
  const d = state.month;
  const y = d.getFullYear(), m = d.getMonth();
  const first = (new Date(y, m, 1).getDay() + 6) % 7;
  const total = new Date(y, m + 1, 0).getDate();
  const has = new Set((c?.posts || []).map((p) => p.week));
  const key = (n) => `${y}-${String(m + 1).padStart(2, '0')}-${String(n).padStart(2, '0')}`;
  const label = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(d).replace(/^./, (s) => s.toUpperCase());
  const monthCount = (c?.posts || []).filter((p) => p.week.startsWith(key(1).slice(0, 7))).length;
  $('#right').innerHTML = `
    <div class="panel"><h2>Calendrier</h2>
      <div class="month"><button data-act="month" data-d="-1">‹</button><span>${label}</span><button data-act="month" data-d="1">›</button></div>
      <div class="week">${['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((x) => `<span>${x}</span>`).join('')}</div>
      <div class="days">${Array.from({ length: first }, () => '<span></span>').join('')}${Array.from({ length: total }, (_, i) => {
        const k = key(i + 1);
        return `<button class="${has.has(k) ? 'has' : ''} ${state.day === k ? 'current' : ''}" data-act="day" data-day="${k}">${i + 1}</button>`;
      }).join('')}</div>
    </div>
    <div><button class="ai-btn" data-act="gen">✧ &nbsp; Générer des posts avec l’IA</button>
      <div class="quick"><button data-act="tab" data-tab="products"><span>▦</span>Produits & services</button><button data-act="tab" data-tab="profile"><span>⚙</span>Profil de marque</button></div></div>
    <div class="planning"><div class="rocket">🚀</div><div><strong>${monthCount} publication${monthCount > 1 ? 's' : ''}</strong>créée${monthCount > 1 ? 's' : ''} ce mois pour ${c ? esc(c.name) : 'ce client'}.</div></div>`;
}

// ---------- tab: posts ----------
function tabPosts(c, el) {
  let posts = [...c.posts].reverse();
  if (state.day) posts = posts.filter((p) => p.week === state.day);
  el.innerHTML = `
    <div class="post-header"><h2>${state.day ? 'Publications du ' + fmtDate(state.day) : 'Publications récentes'}</h2>
      ${state.day ? '<button class="link" data-act="day" data-day="' + state.day + '">Voir tout →</button>' : '<button class="primary" data-act="gen">✧ Générer</button>'}</div>
    ${posts.map((p) => `<div class="prow" data-act="post" data-pid="${p.id}">
      ${p.final ? `<img class="post-thumb" src="${p.final}" alt="">` : '<div class="post-thumb"></div>'}
      <div class="post-info"><strong>${esc(p.headline || '(sans titre)')}</strong><small>▣ &nbsp; ${fmtDate(p.week)} · ${esc(TYPE_LABEL[p.type] || p.type)}</small></div>
      <span class="pill ${p.error ? 'err' : p.final ? '' : 'plan'}">${p.error ? 'Image échouée' : p.final ? 'Prête' : 'Sans image'}</span></div>`).join('')
      || `<div class="empty">Aucune publication${state.day ? ' ce jour-là' : ' pour le moment'}.<br>Cliquez sur « Générer » pour créer vos premiers posts.</div>`}`;
}

function genModal() {
  const c = cur();
  if (!c) return toast('Ajoutez d’abord un client');
  openModal(`<h2>✧ Assistant de création IA</h2>
    <label>Thème de la semaine (optionnel)</label><input type="text" id="theme" placeholder="ex. rentrée, Ramadan, soldes d’été">
    <div class="grid2"><div><label>Nombre de posts</label><select id="count">${[7, 3, 1, 5, 10, 14].map((n) => `<option>${n}</option>`).join('')}</select></div>
    <div><label>&nbsp;</label><label class="chip" style="margin-top:0!important"><input type="checkbox" id="imgs" checked> Générer les visuels</label></div></div>
    <label>Types de publications (les posts alternent entre ceux cochés)</label>
    <div class="chips" id="types">${POST_TYPES.map(([k, n]) => `<label class="chip"><input type="checkbox" value="${k}" checked> ${n}</label>`).join('')}</div>
    ${c.products.length ? `<label>Mettre en avant ces produits / services (aucun coché = l’IA choisit)</label>
      <div class="chips" id="prodsel">${c.products.map((p) => `<label class="chip"><input type="checkbox" value="${p.id}"> ${esc(p.name)}</label>`).join('')}</div>` : ''}
    <p class="hint">La génération prend environ 1 à 2 minutes. Chaque post a un style visuel différent.</p>
    <div class="modal-actions"><button class="secondary" onclick="closeModal()">Annuler</button><button class="primary" id="go">✧ Générer</button></div>`);
  $('#go').onclick = async (e) => {
    const checked = (sel) => [...$('#modal').querySelectorAll(sel + ' input:checked')].map((i) => i.value);
    const types = checked('#types');
    if (!types.length) return toast('Cochez au moins un type de publication');
    const b = e.target;
    b.disabled = true;
    b.innerHTML = '<span class="spin"></span>Génération en cours…';
    try {
      await api(`/api/clients/${c.id}/generate`, { method: 'POST', body: { theme: $('#theme').value, count: +$('#count').value, images: $('#imgs').checked, types, productIds: checked('#prodsel') } });
      closeModal();
      state.tab = 'posts';
      state.day = null;
      await refresh();
      toast('Publications générées ✓');
    } catch (err) { toast(err.message); b.disabled = false; b.textContent = '✧ Générer'; }
  };
}

function postModal(pid) {
  const c = cur();
  const p = c.posts.find((x) => x.id === pid);
  if (!p) return;
  openModal(`<div class="pm">
    <div class="pm-vis" id="pmVis">${p.final ? `<img src="${p.final}" alt="">` : renderPost(p, c)}</div>
    <div>
      <div class="meta"><span class="pill plan">${esc(TYPE_LABEL[p.type] || p.type)}</span><span class="pill ${p.error ? 'err' : ''}">${p.error ? 'Image échouée' : fmtDate(p.week)}</span></div>
      ${p.error ? `<p class="hint" style="color:#c0262d">${esc(p.error)}</p>` : ''}
      <h2 style="margin:14px 0 0">${esc(p.headline)}</h2>
      <div class="cap">${esc(p.caption)}\n\n${(p.hashtags || []).map((h) => '#' + esc(h)).join(' ')}</div>
      <div class="acts">
        <button class="primary" data-pm="dl" style="padding:12px 18px">⬇ Télécharger</button>
        <button class="secondary" data-pm="copy">Copier la légende</button>
        <button class="secondary" data-pm="edit">Modifier</button>
        <button class="secondary" data-pm="img">Nouvelle image</button>
        <button class="secondary danger" data-pm="rm">Supprimer</button>
      </div>
    </div></div>
    <div class="modal-actions"><button class="secondary" onclick="closeModal()">Fermer</button></div>`, true);
  const t = $('#pmVis .post');
  if (t) { const fit = () => (t.style.transform = `scale(${$('#pmVis').clientWidth / 1080})`); t.style.position = 'absolute'; t.style.transformOrigin = '0 0'; fit(); }
  $('#modal').onclick = async (e) => {
    const a = e.target.dataset.pm;
    if (!a) return;
    if (a === 'dl') return p.final ? saveLink(p.final, c, p) : download(p, c, e.target);
    if (a === 'copy') { await navigator.clipboard.writeText(`${p.caption}\n\n${(p.hashtags || []).map((h) => '#' + h).join(' ')}`); return toast('Légende copiée ✓'); }
    if (a === 'edit') return editModal(p, c);
    if (a === 'rm') {
      if (!confirm('Supprimer cette publication ?')) return;
      await api(`/api/clients/${c.id}/posts/${p.id}`, { method: 'DELETE' });
      closeModal();
      return refresh();
    }
    if (a === 'img') {
      e.target.innerHTML = '<span class="spin" style="border-color:#0003;border-top-color:#333"></span>Génération…';
      e.target.disabled = true;
      try { await api(`/api/clients/${c.id}/posts/${p.id}/image`, { method: 'POST', body: {} }); } catch (err) { toast(err.message); }
      state.clients = await api('/api/clients');
      render();
      postModal(p.id);
    }
  };
}

function saveLink(url, c, p) {
  const l = document.createElement('a');
  l.href = url;
  l.download = `${c.name}-${p.type}-${p.id}.png`.replace(/\s+/g, '_');
  l.click();
}

async function download(p, c, btn) {
  const label = btn.textContent;
  btn.textContent = '…';
  const holder = document.createElement('div');
  holder.style.cssText = 'position:fixed;left:-99999px;top:0';
  holder.innerHTML = renderPost(p, c);
  document.body.append(holder);
  try {
    await document.fonts.ready;
    const node = holder.firstElementChild;
    await htmlToImage.toPng(node, { width: 1080, height: 1080, pixelRatio: 1, cacheBust: true }); // warm-up: loads fonts/images
    saveLink(await htmlToImage.toPng(node, { width: 1080, height: 1080, pixelRatio: 1 }), c, p);
  } catch (err) { toast('Export impossible : ' + err.message); }
  holder.remove();
  btn.textContent = label;
}

function editModal(p, c) {
  openModal(`<h2>Modifier la publication</h2><form id="ef">
    <label>Titre</label><input type="text" name="headline" value="${esc(p.headline)}">
    <label>Sous-titre</label><input type="text" name="subheadline" value="${esc(p.subheadline)}">
    <label>Points clés (un par ligne)</label><textarea name="bullets" style="min-height:70px">${esc((p.bullets || []).join('\n'))}</textarea>
    <div class="grid2"><div><label>Badge</label><input type="text" name="badge" value="${esc(p.badge)}"></div><div><label>Bouton d’action</label><input type="text" name="cta" value="${esc(p.cta)}"></div></div>
    <label>Légende</label><textarea name="caption">${esc(p.caption)}</textarea>
    <label>Idée visuelle (utilisée par « Nouvelle image »)</label><textarea name="image_prompt" style="min-height:60px">${esc(p.image_prompt)}</textarea>
    <div class="modal-actions"><button class="secondary" type="button" id="cx">Annuler</button><button class="primary" type="submit">Enregistrer</button></div></form>`);
  $('#cx').onclick = () => postModal(p.id);
  $('#ef').onsubmit = async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    d.bullets = d.bullets.split('\n').map((x) => x.trim()).filter(Boolean);
    await api(`/api/clients/${c.id}/posts/${p.id}`, { method: 'PATCH', body: d });
    state.clients = await api('/api/clients');
    render();
    postModal(p.id);
  };
}

// ---------- tab: products ----------
function tabProducts(c, el) {
  el.innerHTML = `
  <h2 style="margin:0 0 4px">Ajouter un produit ou service</h2>
  <form id="prf" class="grid2">
    <div><label>Nom *</label><input type="text" name="name" required></div>
    <div><label>Prix (optionnel)</label><input type="text" name="price"></div>
    <div class="full"><label>Description</label><textarea name="description" style="min-height:60px"></textarea></div>
    <div><label>Images (plusieurs possibles)</label><input type="file" name="images" accept="image/*" multiple></div>
    <div style="align-self:end"><button class="primary" type="submit" style="width:100%">Ajouter</button></div>
  </form>
  <div class="prods">${c.products.map((p) => `<div class="prod"><div class="thumbs">${pimgs(p).map((u) => `<div class="th" style="background-image:url('${u}')"><button data-rmimg="${p.id}" data-url="${u}" title="Retirer l’image">×</button></div>`).join('') || '<div class="th"></div>'}</div>
    <div class="b"><b>${esc(p.name)}</b>${esc(p.price)}<div style="color:var(--muted);margin:4px 0 10px">${esc(p.description)}</div>
    <label class="btn" style="display:inline-block;cursor:pointer;margin:0">+ Images<input type="file" accept="image/*" multiple hidden data-addimg="${p.id}"></label> <button class="btn danger" data-del="${p.id}">Supprimer</button></div></div>`).join('') || '<div class="empty" style="grid-column:1/-1">Aucun produit ou service pour le moment.</div>'}</div>`;
  $('#prf').onsubmit = async (e) => {
    e.preventDefault();
    await api(`/api/clients/${c.id}/products`, { method: 'POST', body: new FormData(e.target) });
    await refresh();
  };
  el.onclick = async (e) => {
    const { del, rmimg, url } = e.target.dataset;
    if (rmimg) await api(`/api/clients/${c.id}/products/${rmimg}/images?url=${encodeURIComponent(url)}`, { method: 'DELETE' });
    else if (del) await api(`/api/clients/${c.id}/products/${del}`, { method: 'DELETE' });
    else return;
    await refresh();
  };
  el.onchange = async (e) => {
    const id = e.target.dataset.addimg;
    if (!id || !e.target.files.length) return;
    const fd = new FormData();
    [...e.target.files].forEach((f) => fd.append('images', f));
    await api(`/api/clients/${c.id}/products/${id}/images`, { method: 'POST', body: fd });
    await refresh();
  };
}

// ---------- tab: profile ----------
const PRESETS = [
  { n: 'Violet néon', g: ['#6a25f6', '#d52bee'], p: '#6a25f6', s: '#f3eaff', a: '#ff9f1c' },
  { n: 'Océan', g: ['#0ea5e9', '#6366f1'], p: '#0ea5e9', s: '#e0f2fe', a: '#f97316' },
  { n: 'Coucher de soleil', g: ['#f97316', '#ec4899'], p: '#f97316', s: '#fff1e6', a: '#7c3aed' },
  { n: 'Menthe', g: ['#10b981', '#06b6d4'], p: '#10b981', s: '#ecfdf5', a: '#f59e0b' },
  { n: 'Nuit', g: ['#0f172a', '#7c3aed'], p: '#0f172a', s: '#e2e8f0', a: '#22d3ee' },
  { n: 'Rose & or', g: ['#be185d', '#f59e0b'], p: '#be185d', s: '#fff7ed', a: '#1e293b' },
];

// live behaviour of the palette picker (presets, swatches, gradient preview, on/off)
function bindPalette(form) {
  const f = (n) => form.elements[n];
  const sync = () => {
    form.querySelectorAll('.dot').forEach((d) => (d.querySelector('i').style.background = d.querySelector('input').value));
    form.querySelector('.gradbar').style.background = `linear-gradient(110deg,${f('gradFrom').value},${f('gradTo').value})`;
    form.querySelector('#colorbox').classList.toggle('off', !f('useColors').checked);
    form.querySelector('.gradrow').classList.toggle('dim', !f('useGradient').checked);
  };
  form.querySelector('#colorbox').addEventListener('input', sync);
  form.querySelectorAll('.preset').forEach((b) => (b.onclick = () => {
    const p = PRESETS[b.dataset.i];
    Object.entries({ primary: p.p, secondary: p.s, accent: p.a, gradFrom: p.g[0], gradTo: p.g[1] }).forEach(([k, v]) => (f(k).value = v));
    f('useColors').checked = true;
    f('useGradient').checked = true;
    sync();
  }));
  sync();
}

function profileForm(c = {}) {
  const col = c.colors || {};
  return `<form id="pf">
    <div class="grid2">
      <div><label>Nom de l’entreprise *</label><input type="text" name="name" required value="${esc(c.name || '')}"></div>
      <div><label>Secteur d’activité</label><input type="text" name="sector" value="${esc(c.sector || '')}" placeholder="ex. Boulangerie, Clinique, SaaS"></div>
      <div class="full"><label>Description (activité, valeurs, ce qui les distingue)</label><textarea name="description">${esc(c.description || '')}</textarea></div>
      <div><label>Audience cible</label><input type="text" name="audience" value="${esc(c.audience || '')}" placeholder="ex. familles à Casablanca"></div>
      <div><label>Site web (optionnel)</label><input type="text" name="website" value="${esc(c.website || '')}"></div>
      <div><label>Ton</label><select name="tone">${[['friendly', 'Amical'], ['professional', 'Professionnel'], ['playful', 'Ludique'], ['luxury', 'Luxe'], ['bold', 'Audacieux'], ['educational', 'Éducatif']].map(([v, n]) => `<option value="${v}" ${c.tone === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div><label>Langue des publications</label><input type="text" name="language" value="${esc(c.language || 'Français')}" placeholder="Français, English, العربية…"></div>
      <div class="full colorbox ${c.colors ? '' : 'off'}" id="colorbox">
        <label class="switch"><input type="checkbox" name="useColors" ${c.colors ? 'checked' : ''}><span class="knob"></span> Imposer les couleurs de la marque <small>(sinon l’IA choisit librement)</small></label>
        <div class="palette">
          <div class="presets">${PRESETS.map((p, i) => `<button type="button" class="preset" data-i="${i}" title="${p.n}" style="background:linear-gradient(135deg,${p.g[0]},${p.g[1]})"><span>${p.n}</span></button>`).join('')}</div>
          <div class="trio">${[['primary', 'Principale', '#6a25f6'], ['secondary', 'Secondaire', '#f3eaff'], ['accent', 'Accent', '#ff9f1c']].map(([k, n, d]) => `<label class="dot"><input type="color" name="${k}" value="${col[k] || d}"><i style="background:${col[k] || d}"></i><span>${n}</span></label>`).join('')}</div>
          <label class="switch small"><input type="checkbox" name="useGradient" ${col.gradient ? 'checked' : ''}><span class="knob"></span> Utiliser un dégradé de marque</label>
          <div class="gradrow"><label class="dot"><input type="color" name="gradFrom" value="${col.gradient?.from || '#6a25f6'}"><i style="background:${col.gradient?.from || '#6a25f6'}"></i><span>Début</span></label>
            <div class="gradbar" style="background:linear-gradient(110deg,${col.gradient?.from || '#6a25f6'},${col.gradient?.to || '#d52bee'})"></div>
            <label class="dot"><input type="color" name="gradTo" value="${col.gradient?.to || '#d52bee'}"><i style="background:${col.gradient?.to || '#d52bee'}"></i><span>Fin</span></label></div>
        </div>
      </div>
      <div><label>Logo ${c.logo ? '(importer pour remplacer)' : ''}</label><input type="file" name="logo" accept="image/png,image/jpeg,image/webp"></div>
    </div>
    <div class="modal-actions" style="justify-content:flex-start"><button class="primary" type="submit">Enregistrer</button>${c.id ? '<button class="secondary danger" type="button" id="del">Supprimer le client</button>' : ''}</div>
  </form>`;
}

function tabProfile(c, el) {
  el.innerHTML = profileForm(c);
  bindPalette($('#pf'));
  $('#pf').onsubmit = async (e) => {
    e.preventDefault();
    await api('/api/clients/' + c.id, { method: 'PUT', body: new FormData(e.target) });
    await refresh();
    toast('Profil enregistré ✓');
  };
  $('#del').onclick = async () => {
    if (!confirm('Supprimer ce client et toutes ses publications ?')) return;
    await api('/api/clients/' + c.id, { method: 'DELETE' });
    await refresh();
  };
}

function newClientModal() {
  openModal(`<h2>Ajouter un client</h2>${profileForm()}`, true);
  bindPalette($('#pf'));
  $('#pf .modal-actions').insertAdjacentHTML('beforeend', '<button class="secondary" type="button" id="cx">Annuler</button>');
  $('#cx').onclick = closeModal;
  $('#pf').onsubmit = async (e) => {
    e.preventDefault();
    const c = await api('/api/clients', { method: 'POST', body: new FormData(e.target) });
    closeModal();
    state.id = c.id;
    state.tab = 'products';
    await refresh();
    toast('Client ajouté — ajoutez maintenant ses produits et services');
  };
}

// ---------- events ----------
$('#main').addEventListener('click', (e) => {
  const t = e.target.closest('[data-act]');
  if (!t) return;
  const { act, id, tab, pid, day, d } = t.dataset;
  if (act === 'logout') { e.preventDefault(); fetch('/api/auth/logout', { method: 'POST' }).then(() => (location.href = '/')); }
  else if (act === 'select') { state.id = id; state.day = null; render(); }
  else if (act === 'tab') { state.tab = tab; state.day = null; renderCenter(); }
  else if (act === 'new-client') newClientModal();
  else if (act === 'gen') genModal();
  else if (act === 'post') postModal(pid);
  else if (act === 'day') { state.day = state.day === day ? null : day; state.tab = 'posts'; renderCenter(); renderRight(); }
  else if (act === 'month') { state.month = new Date(state.month.getFullYear(), state.month.getMonth() + +d, 1); renderRight(); }
});

$('#nav').addEventListener('click', (e) => {
  const b = e.target.closest('[data-nav]');
  if (!b) return;
  $('#nav').querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
  const n = b.dataset.nav;
  const wasSettings = state.view === 'settings';
  state.view = n === 'settings' ? 'settings' : 'dashboard';
  if (state.view === 'settings') return render();
  if (wasSettings) render();
  if (n === 'ai') return genModal();
  if (n === 'clients') return $('#search')?.focus();
  if (['posts', 'products', 'profile'].includes(n)) { state.tab = n; state.day = null; renderCenter(); }
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

refresh();
