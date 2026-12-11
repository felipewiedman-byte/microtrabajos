'use strict';
// Correo con diseño de marca (logo, color, botón) a partir del mismo texto plano de siempre.
// El texto sigue yendo como alternativa. Todo lo que viene de usuarios se escapa.
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const link = (s) => esc(s).replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, '<a href="$1" style="color:#246bfd">$1</a>');
const safeColor = (c) => (/^#[0-9a-fA-F]{6}$/.test(c || '') ? c : '#246bfd');
const absUrl = (u, site) => { u = String(u || '').trim(); if (/^https:\/\//i.test(u)) return u; if (u.startsWith('/') && site) return site + u; return ''; };

// Un título es una línea corta sin puntuación final, al inicio de un bloque con más líneas.
const isHeading = (l, rest) => rest > 0 && l.length <= 40 && !/[.,:;!?]$/.test(l) && !/^[•\-—]/.test(l);

function render({ brand, text, logoUrl = '', color = '', siteUrl = '', cta = null, footer = '' }) {
  const c = safeColor(color), site = String(siteUrl || '').replace(/\/+$/, '');
  const logo = absUrl(logoUrl, site);
  const blocks = String(text || '').replace(/\r/g, '').split(/\n{2,}/).map((b) => b.split('\n').map((x) => x.trimEnd()).filter((x) => x !== ''));
  const body = [];
  blocks.forEach((lines, i) => {
    if (!lines.length) return;
    if (/^—\s/.test(lines[0]) && i === blocks.length - 1) return; // firma: el encabezado ya lleva la marca
    let k = 0;
    if (isHeading(lines[0], lines.length - 1)) { body.push(`<h2 style="margin:22px 0 6px;font-size:15px;line-height:1.3;color:#0b1f4d">${esc(lines[0])}</h2>`); k = 1; }
    const rest = lines.slice(k), bullets = rest.filter((x) => /^•\s?/.test(x)), plain = rest.filter((x) => !/^•\s?/.test(x));
    if (plain.length) body.push(`<p style="margin:0 0 12px;font-size:15px;line-height:1.55;color:#243049">${plain.map(link).join('<br>')}</p>`);
    if (bullets.length) body.push(`<ul style="margin:0 0 14px;padding:0 0 0 20px;font-size:15px;line-height:1.55;color:#243049">${bullets.map((x) => `<li style="margin:0 0 6px">${link(x.replace(/^•\s?/, ''))}</li>`).join('')}</ul>`);
  });
  const url = cta && site ? site + (cta.path || '') : '';
  const button = url ? `<p style="margin:22px 0 4px"><a href="${esc(url)}" style="display:inline-block;background:${c};color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:12px 22px;border-radius:6px">${esc(cta.label || 'Abrir ' + brand)}</a></p>` : '';
  const head = logo
    ? `<img src="${esc(logo)}" alt="${esc(brand)}" height="30" style="display:block;height:30px;width:auto;border:0">`
    : `<span style="font-size:20px;font-weight:800;color:#ffffff;letter-spacing:.2px">${esc(brand)}</span>`;
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(brand)}</title></head>
<body style="margin:0;padding:0;background:#eef1f7;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f7"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:8px;overflow:hidden">
<tr><td style="background:#0b1f4d;padding:18px 24px;border-bottom:3px solid ${c}">${head}</td></tr>
<tr><td style="padding:24px 24px 20px">${body.join('')}${button}</td></tr>
<tr><td style="padding:14px 24px 20px;background:#f6f8fc;font-size:12px;line-height:1.5;color:#6b7690">${esc(footer || `Recibes este correo porque tienes una cuenta en ${brand}.`)}${site ? ` <a href="${esc(site)}/avisos" style="color:#6b7690">Cambiar mis avisos</a>` : ''}</td></tr>
</table></td></tr></table></body></html>`;
}

module.exports = { render, esc };
