// Canva-style post layouts, all designed on a 1080x1080 canvas.
const esc = (s = '') => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const lum = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ink = (bg) => (lum(bg) > 0.45 ? '#16141f' : '#ffffff');

// 3 palette rotations so consecutive posts of one brand don't look identical
function palette(client, i) {
  const { primary: p, secondary: s, accent: a } = client.colors || { primary: '#4f46e5', secondary: '#eef2ff', accent: '#f59e0b' };
  const sets = [
    { bg: p, alt: s, ac: a },
    { bg: s, alt: p, ac: a },
    { bg: a, alt: p, ac: s },
  ];
  const c = sets[i % 3];
  return { ...c, fg: ink(c.bg), altfg: ink(c.alt), acfg: ink(c.ac) };
}

const TEMPLATE_CSS = `
.post{width:1080px;height:1080px;position:relative;overflow:hidden;background:var(--bg);color:var(--fg);font-family:var(--font),sans-serif;line-height:1.05}
.post *{box-sizing:border-box;margin:0}
.post .img{background-size:cover;background-position:center;background-color:var(--alt)}
.post .noimg{background:linear-gradient(135deg,var(--alt),var(--ac))}
.post .abs{position:absolute}
.post .logo{position:absolute;top:56px;left:60px;display:flex;align-items:center;gap:16px;z-index:5;font-weight:700;font-size:30px}
.post .logo i{width:84px;height:84px;border-radius:22px;background:#fff center/contain no-repeat;box-shadow:0 8px 24px #0003;display:block;border:8px solid #fff}
.post .logo.nolg i{display:none}
.post .h{font-weight:800;letter-spacing:-.02em}
.post .s{font-size:36px;font-weight:500;opacity:.88;line-height:1.25}
.post .cta{display:inline-block;padding:24px 46px;border-radius:99px;background:var(--ac);color:var(--acfg);font-weight:700;font-size:34px;box-shadow:0 10px 0 #0002}
.post .blob{position:absolute;border-radius:50%}
.post .dots{position:absolute;width:220px;height:220px;background-image:radial-gradient(currentColor 4px,transparent 5px);background-size:30px 30px;opacity:.35}
.post.flip .mirror{transform:scaleX(-1)}

/* poster */
.t-poster .img{position:absolute;inset:0}
.t-poster .shade{position:absolute;inset:0;background:linear-gradient(180deg,#0000 25%,#000d 100%)}
.t-poster .body{position:absolute;left:60px;right:60px;bottom:70px;color:#fff;display:flex;flex-direction:column;gap:26px;align-items:flex-start}
.t-poster .h{font-size:116px}
.t-poster .logo{color:#fff;text-shadow:0 2px 8px #0008}

/* split */
.t-split .img{position:absolute;top:0;left:0;right:0;height:560px;border-radius:0 0 120px 120px}
.t-split .body{position:absolute;left:70px;right:70px;top:610px;display:flex;flex-direction:column;gap:20px}
.t-split .h{font-size:84px}
.t-split .cta{position:absolute;right:0;top:-60px;font-size:30px;padding:20px 38px}
.t-split .logo{color:#fff;text-shadow:0 2px 8px #0008}

/* card */
.t-card{background:var(--bg)}
.t-card .img{position:absolute;right:-80px;top:-80px;width:620px;height:620px;border-radius:50%;border:16px solid var(--ac)}
.t-card .card{position:absolute;left:60px;right:60px;bottom:60px;background:var(--alt);color:var(--altfg);border-radius:60px;padding:62px;display:flex;flex-direction:column;gap:22px;box-shadow:0 24px 0 #0002}
.t-card .h{font-size:92px}
.t-card .row{display:flex;justify-content:space-between;align-items:center;gap:20px;margin-top:10px}
.t-card .logo{color:var(--fg);top:60px}

/* tips */
.t-tips .blob{width:600px;height:600px;right:-200px;top:-220px;background:var(--ac)}
.t-tips .img{position:absolute;right:50px;top:50px;width:230px;height:230px;border-radius:50%;border:12px solid #fff}
.t-tips .head{position:absolute;left:60px;top:200px;right:60px}
.t-tips .h{font-size:84px}
.t-tips .list{position:absolute;left:60px;right:60px;top:480px;display:flex;flex-direction:column;gap:22px}
.t-tips .li{display:flex;align-items:center;gap:26px;background:var(--alt);color:var(--altfg);padding:26px 34px;border-radius:36px;font-size:38px;font-weight:600;box-shadow:0 8px 0 #0002;line-height:1.15}
.t-tips .li b{flex:none;width:68px;height:68px;border-radius:50%;background:var(--ac);color:var(--acfg);display:grid;place-items:center;font-size:36px}
.t-tips .cta{position:absolute;left:60px;bottom:50px;font-size:28px;padding:18px 36px}

/* promo */
.t-promo{background:var(--ac);color:var(--acfg)}
.t-promo .img{position:absolute;left:0;right:0;bottom:0;height:540px;clip-path:polygon(0 22%,100% 0,100% 100%,0 100%)}
.t-promo .badge{position:absolute;right:60px;top:70px;width:300px;height:300px;border-radius:50%;background:var(--bg);color:var(--fg);display:grid;place-items:center;font-size:92px;font-weight:800;transform:rotate(12deg);box-shadow:0 14px 0 #0003;text-align:center;line-height:1}
.t-promo .head{position:absolute;left:60px;top:200px;width:660px}
.t-promo .h{font-size:100px}
.t-promo .s{margin-top:22px}
.t-promo .cta{position:absolute;left:60px;bottom:60px;background:var(--bg);color:var(--fg)}
.t-promo .logo{color:var(--acfg)}

/* burst */
.t-burst .star{position:absolute;left:50%;top:44%;width:760px;height:760px;margin:-380px 0 0 -380px;background:var(--ac);clip-path:polygon(50% 0,60% 12%,75% 7%,78% 22%,93% 25%,88% 40%,100% 50%,88% 60%,93% 75%,78% 78%,75% 93%,60% 88%,50% 100%,40% 88%,25% 93%,22% 78%,7% 75%,12% 60%,0 50%,12% 40%,7% 25%,22% 22%,25% 7%,40% 12%)}
.t-burst .mid{position:absolute;left:50%;top:44%;width:620px;transform:translate(-50%,-50%);text-align:center;color:var(--acfg)}
.t-burst .big{font-size:190px;font-weight:800;line-height:.9}
.t-burst .h{font-size:60px;margin-top:14px}
.t-burst .bot{position:absolute;left:60px;right:60px;bottom:60px;text-align:center;display:flex;flex-direction:column;gap:24px;align-items:center}
.t-burst .img{position:absolute;inset:0;opacity:.18}

/* product */
.t-product .circle{position:absolute;left:50%;top:130px;width:520px;height:520px;margin-left:-260px;border-radius:50%;border:18px solid var(--ac);background-color:var(--alt)}
.t-product .blob.a{width:260px;height:260px;left:-60px;bottom:140px;background:var(--ac)}
.t-product .blob.b{width:160px;height:160px;right:90px;top:140px;background:var(--alt)}
.t-product .name{position:absolute;left:50%;top:625px;transform:translateX(-50%);background:var(--alt);color:var(--altfg);font-weight:700;font-size:34px;padding:16px 38px;border-radius:99px;white-space:nowrap;max-width:900px;overflow:hidden;text-overflow:ellipsis;box-shadow:0 8px 0 #0003}
.t-product .body{position:absolute;left:60px;right:60px;bottom:50px;text-align:center;display:flex;flex-direction:column;gap:18px;align-items:center}
.t-product .h{font-size:66px}.t-product .s{font-size:30px}.t-product .cta{font-size:28px;padding:18px 40px}
.t-product .logo{top:50px}

/* quote */
.t-quote .q{position:absolute;left:60px;top:90px;font-family:'Playfair Display',serif;font-size:520px;line-height:.8;color:var(--ac);font-weight:800}
.t-quote .h{position:absolute;left:70px;right:70px;top:380px;font-size:96px;font-family:var(--font)}
.t-quote .s{position:absolute;left:70px;right:140px;top:790px;font-size:34px}
.t-quote .img{position:absolute;left:0;right:0;bottom:0;height:90px;background-color:var(--ac)}
.t-quote .logo{left:auto;right:60px}

/* bold */
.t-bold .h{position:absolute;left:60px;right:60px;top:170px;font-size:150px;text-transform:uppercase;line-height:.95}
.t-bold .h em{font-style:normal;color:var(--ac)}
.t-bold .pill{position:absolute;left:60px;right:60px;bottom:60px;height:340px;border-radius:200px;border:14px solid var(--ac)}
.t-bold .s{position:absolute;left:60px;right:60px;top:610px;font-size:36px;width:520px}
.t-bold .cta{position:absolute;left:60px;top:830px;font-size:28px}
.t-bold .sticker{position:absolute;right:90px;top:560px;width:200px;height:200px;border-radius:50%;background:var(--ac);color:var(--acfg);display:grid;place-items:center;font-weight:800;font-size:34px;text-align:center;transform:rotate(-14deg);z-index:3;padding:20px}

/* minimal */
.t-minimal .arch{position:absolute;right:60px;bottom:60px;width:470px;height:760px;border-radius:235px 235px 40px 40px}
.t-minimal .blob{width:520px;height:520px;left:-200px;bottom:-200px;background:var(--ac)}
.t-minimal .body{position:absolute;left:60px;top:230px;width:480px;display:flex;flex-direction:column;gap:26px}
.t-minimal .h{font-size:78px}.t-minimal .s{font-size:32px}
.t-minimal .cta{align-self:flex-start;font-size:28px;padding:20px 36px}
`;

function ensureCss() {
  if (document.getElementById('tpl-css')) return;
  const s = document.createElement('style');
  s.id = 'tpl-css';
  s.textContent = TEMPLATE_CSS;
  document.head.append(s);
}

// Highlights the last word of the headline with the accent colour (bold template)
const lastWordAccent = (h) => {
  const w = esc(h).split(' ');
  if (w.length < 2) return esc(h);
  const last = w.pop();
  return w.join(' ') + ' <em>' + last + '</em>';
};

function renderPost(p, client) {
  ensureCss();
  const c = palette(client, p.palette || 0);
  const pic = (cls, style = '') => {
    const url = p.productImage || p.background;
    return url
      ? `<div class="img ${cls}" style="background-image:url('${url}');${style}"></div>`
      : `<div class="img noimg ${cls}" style="${style}"></div>`;
  };
  const bgPic = (cls) =>
    p.background ? `<div class="img ${cls}" style="background-image:url('${p.background}')"></div>` : `<div class="img noimg ${cls}"></div>`;
  const logo = `<div class="logo ${client.logo ? '' : 'nolg'}"><i style="background-image:url('${client.logo || ''}')"></i><span>${client.logo ? '' : esc(client.name)}</span></div>`;
  const H = `<div class="h">${esc(p.headline)}</div>`;
  const S = p.subheadline ? `<div class="s">${esc(p.subheadline)}</div>` : '';
  const CTA = p.cta ? `<div class="cta">${esc(p.cta)}</div>` : '';
  const tpl = p.template;
  let inner = '';
  switch (tpl) {
    case 'poster':
      inner = `${bgPic('')}<div class="shade"></div>${logo}<div class="body">${H}${S}${CTA}</div>`;
      break;
    case 'split':
      inner = `${bgPic('')}${logo}<div class="body">${H}${S}${CTA}</div>`;
      break;
    case 'card':
      inner = `<div class="dots" style="left:60px;top:560px;color:var(--fg)"></div>${bgPic('')}${logo}<div class="card">${H}${S}<div class="row">${CTA}</div></div>`;
      break;
    case 'tips':
      inner = `<div class="blob"></div>${bgPic('')}${logo}<div class="head">${H}</div><div class="list">${(p.bullets?.length ? p.bullets : [p.subheadline]).map((b, i) => `<div class="li"><b>${i + 1}</b><span>${esc(b)}</span></div>`).join('')}</div>${CTA}`;
      break;
    case 'promo':
      inner = `${logo}<div class="badge">${esc(p.badge || 'OFFER')}</div><div class="head">${H}${S}</div>${bgPic('')}${CTA}`;
      break;
    case 'burst':
      inner = `${bgPic('')}${logo}<div class="star"></div><div class="mid"><div class="big">${esc(p.badge || '★')}</div>${H}</div><div class="bot">${S}${CTA}</div>`;
      break;
    case 'product':
      inner = `<div class="blob a"></div><div class="blob b"></div>${logo}${pic('circle')}${p.productName ? `<div class="name">${esc(p.productName)}</div>` : ''}<div class="body">${H}${S}${CTA}</div>`;
      break;
    case 'quote':
      inner = `${logo}<div class="q">“</div>${H}${S}${bgPic('')}`;
      break;
    case 'bold':
      inner = `${logo}<div class="h">${lastWordAccent(p.headline)}</div><div class="pill"></div>${S}${CTA}<div class="sticker">${esc(p.cta || p.type)}</div>${bgPic('arch')}`.replace('class="img arch"', 'class="img" style="position:absolute;right:60px;bottom:60px;width:470px;height:340px;border-radius:200px"');
      break;
    case 'minimal':
      inner = `<div class="blob"></div>${logo}<div class="body">${H}${S}${CTA}</div>${bgPic('arch')}`;
      break;
    default:
      inner = `${bgPic('')}${logo}<div class="body">${H}${S}${CTA}</div>`;
  }
  return `<div class="post t-${tpl} ${p.flip ? '' : ''}" style="--bg:${c.bg};--alt:${c.alt};--ac:${c.ac};--fg:${c.fg};--altfg:${c.altfg};--acfg:${c.acfg};--font:'${p.font || 'Poppins'}'">${inner}</div>`;
}
