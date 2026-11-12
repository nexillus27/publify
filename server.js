import express from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = import.meta.dirname;
// Passenger (o2switch) lance server.js directement, sans `npm start` : on charge .env ici.
try { process.loadEnvFile(path.join(ROOT, '.env')); } catch {}
const DB_FILE = path.join(ROOT, 'data', 'db.json');
const UPLOADS = path.join(ROOT, 'uploads');
const PORT = process.env.PORT || 3000;
const SETTINGS_FILE = path.join(ROOT, 'data', 'settings.json');
// settings saved from the admin page win over .env values
const saved = () => (fs.existsSync(SETTINGS_FILE) ? JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')) : {});
const cfg = () => {
  const s = saved();
  return {
    apiKey: s.openaiKey || process.env.OPENAI_API_KEY || '',
    textModel: s.textModel || process.env.TEXT_MODEL || 'gpt-4o-mini',
    imageModel: s.imageModel || process.env.IMAGE_MODEL || 'gpt-image-2',
    imageQuality: s.imageQuality || process.env.IMAGE_QUALITY || 'medium',
    imageSize: s.imageSize || '1024x1024',
  };
};

fs.mkdirSync(UPLOADS, { recursive: true });
fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });

// ---------- tiny JSON "database" ----------
const load = () => (fs.existsSync(DB_FILE) ? JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) : { clients: [] });
const save = (db) => fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
const uid = () => crypto.randomBytes(5).toString('hex');
const find = (db, id) => db.clients.find((c) => c.id === id);

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOADS,
    filename: (_, f, cb) => cb(null, uid() + path.extname(f.originalname).toLowerCase()),
  }),
  limits: { fileSize: 8 * 1024 * 1024 },
});

// ---------- admin auth (single admin account, created on first visit) ----------
const ADMIN_FILE = path.join(ROOT, 'data', 'admin.json');
const SECRET_FILE = path.join(ROOT, 'data', 'secret.txt');
if (!fs.existsSync(SECRET_FILE)) fs.writeFileSync(SECRET_FILE, crypto.randomBytes(32).toString('hex'));
const SECRET = fs.readFileSync(SECRET_FILE, 'utf8');
const getAdmin = () => (fs.existsSync(ADMIN_FILE) ? JSON.parse(fs.readFileSync(ADMIN_FILE, 'utf8')) : null);
const pwHash = (pw, salt) => crypto.scryptSync(pw, salt, 64).toString('hex');
const sign = (v) => crypto.createHmac('sha256', SECRET).update(v).digest('hex');
const safeEq = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const cookieOf = (req, name) => (req.headers.cookie || '').split(';').map((s) => s.trim().split('=')).find(([k]) => k === name)?.[1];

function currentUser(req) {
  const [exp, sig] = (cookieOf(req, 'sid') || '').split('.');
  if (!exp || !sig || +exp < Date.now() || !safeEq(sig, sign(exp))) return null;
  return getAdmin();
}
function startSession(res) {
  const exp = String(Date.now() + 30 * 864e5);
  res.setHeader('Set-Cookie', `sid=${exp}.${sign(exp)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${30 * 86400}`);
}
const requireAuth = (req, res, next) => (currentUser(req) ? next() : res.status(401).json({ error: 'Non authentifié' }));

const attempts = new Map(); // ip -> [timestamps] of failed logins
const tooMany = (ip) => (attempts.get(ip) || []).filter((t) => t > Date.now() - 15 * 60e3).length >= 10;

const app = express();
app.use(express.json({ limit: '2mb' }));

app.get('/api/auth/status', (req, res) => {
  const u = currentUser(req);
  res.json({ configured: !!getAdmin(), user: u ? { name: u.name, email: u.email } : null });
});
app.post('/api/auth/setup', (req, res) => {
  if (getAdmin()) return res.status(403).json({ error: 'Un administrateur existe déjà.' });
  const { name = '', email = '', password = '' } = req.body;
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'E-mail invalide.' });
  if (password.length < 8) return res.status(400).json({ error: 'Mot de passe : 8 caractères minimum.' });
  const salt = crypto.randomBytes(16).toString('hex');
  fs.writeFileSync(ADMIN_FILE, JSON.stringify({ name: name.trim() || 'Admin', email: email.trim().toLowerCase(), salt, hash: pwHash(password, salt) }));
  startSession(res);
  res.json({ ok: true });
});
app.post('/api/auth/login', (req, res) => {
  const a = getAdmin();
  const { email = '', password = '' } = req.body;
  if (tooMany(req.ip)) return res.status(429).json({ error: 'Trop de tentatives, réessayez dans 15 minutes.' });
  if (!a || email.trim().toLowerCase() !== a.email || !safeEq(pwHash(password, a.salt), a.hash)) {
    attempts.set(req.ip, [...(attempts.get(req.ip) || []), Date.now()]);
    return res.status(401).json({ error: 'E-mail ou mot de passe incorrect.' });
  }
  startSession(res);
  res.json({ ok: true });
});
app.post('/api/auth/logout', (req, res) => {
  res.setHeader('Set-Cookie', 'sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
  res.json({ ok: true });
});

app.use('/api', requireAuth);
app.use('/uploads', requireAuth, express.static(UPLOADS));
app.get('/app', (req, res) => (currentUser(req) ? res.sendFile(path.join(ROOT, 'public', 'app.html')) : res.redirect('/login')));
app.get('/login', (_, res) => res.sendFile(path.join(ROOT, 'public', 'login.html')));
app.get('/app.html', (_, res) => res.redirect('/app'));
app.use(express.static(path.join(ROOT, 'public')));

const wrap = (fn) => (req, res) => fn(req, res).catch((e) => {
  console.error(e);
  res.status(500).json({ error: e.message });
});

// ---------- admin settings (API key, models, account) ----------
const maskKey = (k) => (k ? k.slice(0, 3) + '…' + k.slice(-4) : '');
const sizes = ['1024x1024', '1024x1536', '1536x1024'];
const qualities = ['low', 'medium', 'high', 'auto'];

app.get('/api/settings', (req, res) => {
  const c = cfg();
  const a = getAdmin();
  res.json({
    hasKey: !!c.apiKey, keyHint: maskKey(c.apiKey), keySource: saved().openaiKey ? 'admin' : c.apiKey ? '.env' : '',
    textModel: c.textModel, imageModel: c.imageModel, imageQuality: c.imageQuality, imageSize: c.imageSize,
    admin: { name: a.name, email: a.email },
  });
});

app.put('/api/settings', wrap(async (req, res) => {
  const b = req.body;
  const s = saved();
  if (typeof b.openaiKey === 'string' && b.openaiKey.trim()) s.openaiKey = b.openaiKey.trim();
  if (b.clearKey) delete s.openaiKey;
  if (b.textModel?.trim()) s.textModel = b.textModel.trim();
  if (b.imageModel?.trim()) s.imageModel = b.imageModel.trim();
  if (qualities.includes(b.imageQuality)) s.imageQuality = b.imageQuality;
  if (sizes.includes(b.imageSize)) s.imageSize = b.imageSize;
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(s, null, 2));
  res.json({ ok: true });
}));

// checks a key (the typed one, or the saved one) and lists the models it can use
app.post('/api/settings/test', wrap(async (req, res) => {
  const key = req.body.openaiKey?.trim() || cfg().apiKey;
  if (!key) return res.status(400).json({ error: 'Aucune clé API.' });
  const r = await fetch('https://api.openai.com/v1/models', { headers: { Authorization: 'Bearer ' + key } });
  const j = await r.json();
  if (!r.ok) return res.status(400).json({ error: j.error?.message || 'Clé refusée par OpenAI.' });
  const ids = j.data.map((m) => m.id).sort();
  res.json({
    ok: true,
    imageModels: ids.filter((i) => /image|dall-e/.test(i)),
    textModels: ids.filter((i) => /^(gpt-|o\d|chatgpt)/.test(i) && !/image|audio|realtime|tts|transcribe|search|embedding|moderation|instruct/.test(i)),
  });
}));

app.post('/api/settings/account', wrap(async (req, res) => {
  const a = getAdmin();
  const { name, current = '', password = '' } = req.body;
  if (name?.trim()) a.name = name.trim();
  if (password) {
    if (!safeEq(pwHash(current, a.salt), a.hash)) return res.status(400).json({ error: 'Mot de passe actuel incorrect.' });
    if (password.length < 8) return res.status(400).json({ error: 'Nouveau mot de passe : 8 caractères minimum.' });
    a.salt = crypto.randomBytes(16).toString('hex');
    a.hash = pwHash(password, a.salt);
  }
  fs.writeFileSync(ADMIN_FILE, JSON.stringify(a));
  res.json({ ok: true, name: a.name });
}));

// ---------- clients ----------
const clientFields = (b) => ({
  name: b.name?.trim(),
  sector: b.sector?.trim() || '',
  description: b.description?.trim() || '',
  audience: b.audience?.trim() || '',
  tone: b.tone?.trim() || 'friendly',
  language: b.language?.trim() || 'English',
  website: b.website?.trim() || '',
  // colours are optional: when not set, GPT picks the palette itself
  colors: b.useColors === 'on'
    ? { primary: b.primary, secondary: b.secondary, accent: b.accent, gradient: b.useGradient === 'on' ? { from: b.gradFrom, to: b.gradTo } : null }
    : null,
});

app.get('/api/clients', (_, res) => res.json(load().clients));

app.post('/api/clients', upload.single('logo'), wrap(async (req, res) => {
  const db = load();
  const c = { id: uid(), ...clientFields(req.body), logo: req.file ? '/uploads/' + req.file.filename : '', products: [], posts: [] };
  if (!c.name) return res.status(400).json({ error: 'name required' });
  db.clients.push(c);
  save(db);
  res.json(c);
}));

app.put('/api/clients/:id', upload.single('logo'), wrap(async (req, res) => {
  const db = load();
  const c = find(db, req.params.id);
  if (!c) return res.sendStatus(404);
  Object.assign(c, clientFields(req.body));
  if (req.file) c.logo = '/uploads/' + req.file.filename;
  save(db);
  res.json(c);
}));

app.delete('/api/clients/:id', wrap(async (req, res) => {
  const db = load();
  db.clients = db.clients.filter((c) => c.id !== req.params.id);
  save(db);
  res.json({ ok: true });
}));

// ---------- products / services ----------
// a product/service can have several images (old data may only have `image`)
const prodImages = (p) => p?.images || (p?.image ? [p.image] : []);

app.post('/api/clients/:id/products', upload.array('images', 8), wrap(async (req, res) => {
  const db = load();
  const c = find(db, req.params.id);
  if (!c) return res.sendStatus(404);
  const p = {
    id: uid(),
    name: req.body.name?.trim(),
    description: req.body.description?.trim() || '',
    price: req.body.price?.trim() || '',
    images: (req.files || []).map((f) => '/uploads/' + f.filename),
  };
  if (!p.name) return res.status(400).json({ error: 'name required' });
  c.products.push(p);
  save(db);
  res.json(p);
}));

app.post('/api/clients/:id/products/:pid/images', upload.array('images', 8), wrap(async (req, res) => {
  const db = load();
  const p = find(db, req.params.id)?.products.find((x) => x.id === req.params.pid);
  if (!p) return res.sendStatus(404);
  p.images = [...prodImages(p), ...(req.files || []).map((f) => '/uploads/' + f.filename)];
  delete p.image;
  save(db);
  res.json(p);
}));

app.delete('/api/clients/:id/products/:pid/images', wrap(async (req, res) => {
  const db = load();
  const p = find(db, req.params.id)?.products.find((x) => x.id === req.params.pid);
  if (!p) return res.sendStatus(404);
  p.images = prodImages(p).filter((u) => u !== req.query.url);
  delete p.image;
  save(db);
  res.json(p);
}));

app.delete('/api/clients/:id/products/:pid', wrap(async (req, res) => {
  const db = load();
  const c = find(db, req.params.id);
  if (!c) return res.sendStatus(404);
  c.products = c.products.filter((p) => p.id !== req.params.pid);
  save(db);
  res.json({ ok: true });
}));

// ---------- OpenAI ----------
function needKey() {
  if (!cfg().apiKey) throw new Error('Clé API OpenAI manquante. Ajoutez-la dans Paramètres.');
}

async function openai(endpoint, body) {
  needKey();
  const r = await fetch('https://api.openai.com/v1/' + endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg().apiKey },
    body: JSON.stringify(body),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || 'OpenAI error ' + r.status);
  return j;
}

// Weekly editorial rhythm: each day has a different purpose, so a week never feels repetitive.
const WEEK = [
  { type: 'advice', brief: 'A practical expert tip or piece of advice for the audience (3 short bullet tips).' },
  { type: 'showcase', brief: 'Showcase one specific product/service of the business and its benefit.' },
  { type: 'recommendation', brief: 'A recommendation (what to choose / how to pick / best practice), positioned as expert guidance.' },
  { type: 'promo', brief: 'A promotion or special offer with urgency (invent a plausible offer only if none is given; keep it generic like "-20%" or "Free consultation").' },
  { type: 'engagement', brief: 'An engaging question, myth-vs-fact or poll-style post that triggers comments.' },
  { type: 'inspiration', brief: 'A short inspiring or brand-values quote/statement related to the sector.' },
  { type: 'story', brief: 'A behind-the-scenes, customer-result or "why we do it" mini-story.' },
];

// Which visual layouts suit which post type (the renderer lives in public/app.js)
const TEMPLATES = {
  advice: ['tips', 'split', 'card'],
  showcase: ['product', 'poster', 'split'],
  recommendation: ['card', 'minimal', 'tips'],
  promo: ['promo', 'burst', 'product'],
  engagement: ['bold', 'card', 'minimal'],
  inspiration: ['quote', 'poster', 'bold'],
  story: ['poster', 'split', 'minimal'],
};
const FONTS = ['Poppins', 'Montserrat', 'Playfair Display', 'DM Sans', 'Space Grotesk', 'Fraunces'];
const pick = (arr, avoid = []) => {
  const pool = arr.filter((x) => !avoid.includes(x));
  const src = pool.length ? pool : arr;
  return src[Math.floor(Math.random() * src.length)];
};

async function planPosts(c, days, theme) {
  const past = c.posts.slice(-30).map((p) => p.headline).filter(Boolean);
  const products = c.products.map((p) => `- id:${p.id} | ${p.name}${p.price ? ' (' + p.price + ')' : ''}: ${p.description}`).join('\n') || '(none listed)';
  const system = `You are a senior social media strategist and copywriter. Reply with JSON only.`;
  const user = `Create ${days.length} Instagram/Facebook/LinkedIn-ready posts for ONE week for this business.

BUSINESS
Name: ${c.name}
Sector: ${c.sector}
About: ${c.description}
Target audience: ${c.audience || 'general'}
Tone: ${c.tone}
Language of all copy: ${c.language}
Products/services:
${products}
${theme ? 'Weekly theme requested by the account manager: ' + theme : ''}

POSTS (in this exact order, one per entry):
${days.map((d, i) => `${i + 1}. type="${d.type}": ${d.brief}${d.product ? ` MUST feature this product/service: id:${d.product.id} (${d.product.name}).` : ''}`).join('\n')}

RULES
- Every post must be clearly different in angle, hook and wording from the others and from these past headlines: ${past.join(' | ') || 'none'}.
- headline: max 7 words, punchy, goes on the image. subheadline: max 14 words.
- bullets: only for "advice"/"recommendation" (exactly 3, max 8 words each), otherwise [].
- badge: only for "promo" (e.g. "-20%", "OFFER", "FREE"), otherwise "".
- cta: max 3 words (e.g. "Book now").
- caption: 2-4 sentences, human, with a hook in the first line and 1-3 emojis.
- hashtags: 5 relevant hashtags without the # sign.
- product_id: the id of the featured product when relevant (showcase/promo), else null.
- image_prompt: ENGLISH description of the visual scene/illustration/photo idea of the post (what is pictured, mood, props), suited to the sector. Do not include the post text itself, it is added separately.

Return {"posts":[{"type","headline","subheadline","bullets":[],"badge","cta","caption","hashtags":[],"product_id","image_prompt"}]}`;
  const j = await openai('chat/completions', {
    model: cfg().textModel,
    response_format: { type: 'json_object' },
    temperature: 1,
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
  });
  const data = JSON.parse(j.choices[0].message.content);
  return days.map((d, i) => ({ ...(data.posts?.[i] || {}), type: d.type }));
}

const STYLES = [
  'bold flat color blocks with a big sticker-style badge and chunky rounded shapes',
  'editorial minimal layout with a large hero photo and elegant typography',
  'soft gradient background with a floating frosted-glass card holding the text',
  'playful 3D-style illustrations and confetti shapes around the text',
  'split-screen composition, one half photo, one half solid brand colour',
  'polaroid / collage style with tape, torn paper and hand-drawn highlights',
  'geometric Memphis-style pattern with high-contrast oversized typography',
  'clean corporate infographic look with icons, numbered points and thin lines',
];

const SUPPORTED = ['.png', '.jpg', '.jpeg', '.webp'];
const refFile = (url) => {
  if (!url) return null;
  const f = path.join(UPLOADS, path.basename(url));
  return SUPPORTED.includes(path.extname(f).toLowerCase()) && fs.existsSync(f) ? f : null;
};

// The GPT image model designs the WHOLE post (layout, text, logo placement) from the brief + reference images.
async function makeFinal(c, p, product) {
  needKey();
  const logoF = refFile(c.logo);
  const prodFs = prodImages(product).map(refFile).filter(Boolean).slice(0, 4);
  const refs = [logoF, ...prodFs];
  const col = c.colors;
  const textLines = [
    `Headline: "${p.headline}"`,
    p.subheadline && `Subheadline: "${p.subheadline}"`,
    p.bullets?.length && `Numbered points: ${p.bullets.map((b, i) => `${i + 1}) "${b}"`).join(' ')}`,
    p.badge && `Badge / sticker: "${p.badge}"`,
    p.cta && `Call-to-action button: "${p.cta}"`,
  ].filter(Boolean).join('\n');
  const prompt = `Design a finished, ready-to-publish square (1:1) social media post in the style of a modern Canva template, for the brand "${c.name}" (${c.sector}).
${logoF ? 'The first attached image is the brand logo: place it small and clean in a corner exactly as it is (do not redraw or alter it).' : ''}
${prodFs.length ? `The ${logoF ? 'other' : ''} attached image(s) (${prodFs.length}) are real photos/screens of "${product.name}": ${product.description || ''}. Feature them prominently (you may combine several in a collage or mockup) and keep them faithful to the originals.` : product ? `The post is about "${product.name}": ${product.description || ''}.` : ''}
${col ? `The client requires these brand colours: primary ${col.primary}, secondary ${col.secondary}, accent ${col.accent}.${col.gradient ? ` Signature brand gradient: ${col.gradient.from} to ${col.gradient.to} — use it for backgrounds, shapes, buttons and highlights.` : ''}` : 'No colours are imposed: choose the palette yourself, whatever fits the brand/logo and sector best.'}
Business: ${c.description || c.sector}. Audience: ${c.audience || 'general'}. Tone: ${c.tone}.
Post type: ${p.type}. Creative direction: ${p.image_prompt}
Suggested visual style (you are free to improve on it): ${p.style}.
You have full creative freedom: invent mockups (phone/desktop screens, dashboards, CRM/ERP/app interfaces, product shots, icons, 3D elements) whenever relevant to the sector.
Main text to include, in ${c.language}, spelled perfectly:
${textLines}
You may add short supporting elements (icon labels, small tags) if they make the design richer, in the same language. Strong hierarchy, readable headline, professional designer quality. No watermarks.`;
  const { imageModel, imageQuality, imageSize: size } = cfg();
  let j;
  if (refs.length) {
    const fd = new FormData();
    fd.append('model', imageModel);
    fd.append('prompt', prompt);
    fd.append('size', size);
    fd.append('quality', imageQuality);
    for (const f of refs) {
      const ext = path.extname(f).slice(1).replace('jpg', 'jpeg');
      fd.append('image[]', new Blob([fs.readFileSync(f)], { type: 'image/' + ext }), path.basename(f));
    }
    const r = await fetch('https://api.openai.com/v1/images/edits', { method: 'POST', headers: { Authorization: 'Bearer ' + cfg().apiKey }, body: fd });
    j = await r.json();
    if (!r.ok) throw new Error(j.error?.message || 'OpenAI image error ' + r.status);
  } else {
    j = await openai('images/generations', { model: imageModel, prompt, size, quality: imageQuality, n: 1 });
  }
  const file = uid() + '.png';
  fs.writeFileSync(path.join(UPLOADS, file), Buffer.from(j.data[0].b64_json, 'base64'));
  return '/uploads/' + file;
}

app.post('/api/clients/:id/generate', wrap(async (req, res) => {
  needKey();
  const db = load();
  const c = find(db, req.params.id);
  if (!c) return res.sendStatus(404);
  const count = Math.min(14, Math.max(1, +req.body.count || 7));
  const withImages = req.body.images !== false;
  // post types chosen by the user (default: full weekly mix), cycled to fill `count`
  const types = WEEK.filter((w) => !req.body.types?.length || req.body.types.includes(w.type));
  const chosen = c.products.filter((p) => req.body.productIds?.includes(p.id));
  const days = Array.from({ length: count }, (_, i) => ({
    ...types[i % types.length],
    product: chosen.length ? chosen[i % chosen.length] : null,
  }));
  const planned = await planPosts(c, days, req.body.theme);
  planned.forEach((p, i) => { if (days[i].product) p.product_id = days[i].product.id; });
  const week = new Date().toISOString().slice(0, 10);
  const recentTemplates = c.posts.slice(-7).map((p) => p.template);
  const used = [];
  const posts = await Promise.all(planned.map(async (p) => {
    const template = pick(TEMPLATES[p.type] || ['card'], [...used, ...recentTemplates.slice(-2)]);
    used.push(template);
    const product = c.products.find((x) => x.id === p.product_id);
    const style = pick(STYLES, c.posts.slice(-7).map((x) => x.style));
    const post = {
      id: uid(), week, template, font: pick(FONTS), flip: Math.random() > 0.5,
      palette: pick([0, 1, 2]), // rotates which brand colour is dominant
      type: p.type, headline: p.headline || '', subheadline: p.subheadline || '',
      bullets: p.bullets || [], badge: p.badge || '', cta: p.cta || '',
      caption: p.caption || '', hashtags: p.hashtags || [],
      image_prompt: p.image_prompt || '', style, product_id: product?.id || '', final: '', error: '', background: '',
      productImage: prodImages(product)[0] || '', productName: product?.name || '',
    };
    if (withImages) {
      try { post.final = await makeFinal(c, post, product); } catch (e) { console.error('image failed:', e.message); post.error = e.message; }
    }
    return post;
  }));
  c.posts.push(...posts);
  save(db);
  res.json(posts);
}));

app.post('/api/clients/:id/posts/:pid/image', wrap(async (req, res) => {
  const db = load();
  const c = find(db, req.params.id);
  const p = c?.posts.find((x) => x.id === req.params.pid);
  if (!p) return res.sendStatus(404);
  if (req.body.prompt) p.image_prompt = req.body.prompt;
  p.style = pick(STYLES, [p.style]);
  p.final = await makeFinal(c, p, c.products.find((x) => x.id === p.product_id));
  p.error = '';
  save(db);
  res.json(p);
}));

app.patch('/api/clients/:id/posts/:pid', wrap(async (req, res) => {
  const db = load();
  const c = find(db, req.params.id);
  const p = c?.posts.find((x) => x.id === req.params.pid);
  if (!p) return res.sendStatus(404);
  Object.assign(p, req.body, { id: p.id });
  save(db);
  res.json(p);
}));

app.delete('/api/clients/:id/posts/:pid', wrap(async (req, res) => {
  const db = load();
  const c = find(db, req.params.id);
  if (!c) return res.sendStatus(404);
  c.posts = c.posts.filter((p) => p.id !== req.params.pid);
  save(db);
  res.json({ ok: true });
}));

app.listen(PORT, () => console.log(`Publify running on http://localhost:${PORT}`));