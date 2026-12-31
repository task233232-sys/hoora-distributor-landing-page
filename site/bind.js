'use strict';

// The published page always reads its own content except inside the local editor's draft iframe.
const pageQuery = new URLSearchParams(location.search);
const previewRequested = pageQuery.get('preview') === '1';
function pageContent() {
  if (previewRequested && window !== window.parent) {
    try {
      if (window.parent.HOORA_PREVIEW) return structuredClone(window.parent.HOORA_PREVIEW);
    } catch { /* A cross-origin frame cannot provide a local draft. */ }
  }
  return window.HOORA;
}
const content = pageContent();
const catalogue = content.products
  .filter(p => p.active && /^[a-zA-Z0-9_-]+$/.test(p.id))
  .map(p => ({ ...p, price:Number(p.price), mrp:Number(p.mrp), min:Number(p.min),
    margin:Math.round((1 - p.price / p.mrp) * 100) }));
const warehousePhotos = content.warehouse.photos;
const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const money = value => '₹' + Number(value).toLocaleString('en-IN');
const escapeText = value => String(value).replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[c]);
function asset(path) {
  if (!/^assets\/(?:[\w-]+\/)*[\w-]+\.(?:png|jpe?g|webp)$/i.test(path)) return '';
  return window.HOORA_FILES?.[path] || path;
}
function externalLink(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch { /* An optional link may be absent. */ }
  return '';
}
function icon(id) {
  const path = Object.hasOwn(iconPaths,id) ? iconPaths[id] : iconPaths.check;
  return `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
}
function putText(selector, text) {
  $(selector).textContent = text;
}
function actionLabel(element, text, arrow) {
  element.innerHTML = escapeText(text) + ' ' + icon(arrow);
}

function applyAccent(accent) {
  if (!/^#[\da-f]{6}$/i.test(accent)) return;
  const style = document.documentElement.style;
  const [r,g,b] = accent.slice(1).match(/../g).map(pair => {
    const v = parseInt(pair,16) / 255;
    return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
  });
  const luminance = .2126*r + .7152*g + .0722*b;
  style.setProperty('--gold', accent);
  // Keep the chosen colour on controls. Lift dark colours for text over black photos.
  if (luminance < .24) style.setProperty('--highlight', 'color-mix(in srgb,' + accent + ',white 62%)');
  if (luminance < .21) style.setProperty('--on-accent', luminance < .18 ? 'white' : 'black');
}

function bindBrand(brand) {
  document.title = brand.title;
  $('meta[name="description"]').content = brand.description;
  applyAccent(brand.accent);
  const logo = asset(brand.logo);
  $('.inverted').style.setProperty('--brand-logo','url("'+logo+'")');
  $$('.brand img').forEach(img => {img.src = logo});
  $('.inverted').classList.toggle('custom-logo', brand.logo !== 'assets/brand/logo.png');
  $$('#main-nav a').forEach(link => {
    const key = link.hash.slice(1);
    link.textContent = brand.nav[key];
    link.hidden = document.getElementById(key).hidden;
  });
  function contact(id, label, href) {
    const link = $('#' + id);
    link.hidden = !label;
    link.append(document.createTextNode(label));
    if (href) link.href = href;
  }
  contact('support-email',brand.email,'mailto:' + brand.email);
  contact('support-phone',brand.phone,'tel:' + brand.phone.replace(/[^+\d]/g,''));
  contact('support-address',brand.address,externalLink(brand.addressUrl));
  putText('.footer-bottom span',brand.copyright);
  for (const key of ['privacyUrl','termsUrl']) {
    const link = $('#' + key);
    const href = externalLink(brand[key]);
    link.hidden = !href;
    if (href) link.href = href;
  }
}

function bindHero(hero) {
  $('.retail-offer').classList.toggle('still', !hero.animate);
  $('.retail-offer').innerHTML = `<span>${escapeText(hero.highlight)}</span> ${escapeText(hero.audience)}`;
  $('#hero-title').innerHTML = `${escapeText(hero.lead)}
    <em><strong>${Number(hero.margin)}%</strong> ${escapeText(hero.marginLabel)}</em>
    ${escapeText(hero.subtitle)}`;
  putText('.starting-investment .label',hero.investmentLabel);
  putText('.starting-investment strong',money(hero.investment));
  $('.hero-points').innerHTML = hero.benefits.map(point =>
    `<li>${icon(point.icon)}<span><strong>${escapeText(point.accent)}</strong> ${escapeText(point.text)}</span></li>`
  ).join('');
  actionLabel($('.hero-links .btn'),hero.button,'down');
  $('.hero-links .how').innerHTML = icon('help') + ' ' + escapeText(hero.howLabel);
  $('.hero-links .how').hidden = !hero.steps.length || !hero.howLabel;
  const image = $('.hero-visual img');
  image.alt = hero.alt;
  image.src = asset(hero.image);
}

function bindForm(settings) {
  putText('#partner-title',settings.title);
  putText('.form-heading',settings.heading);
  for (const button of $$('#header-enquire,#enquiry-bar a')) actionLabel(button,settings.headerButton,'right');
  for (const field of settings.fields) {
    const input = $('#business').elements.namedItem(field.key);
    const label = input.closest('label');
    label.firstChild.textContent = field.label;
    input.placeholder = field.placeholder;
    input.required = field.visible && field.required;
    input.disabled = label.hidden = !field.visible;
  }
  const fields = $('.fields');
  fields.style.setProperty('--field-count', settings.fields.filter(field => field.visible).length);
}

function bindMedia(items) {
  const logos = $('.media-logos');
  for (const {name,center,image,url} of items) {
    const item = document.createElement('li');
    const title = document.createElement('span');
    title.textContent = name;
    if (image || center) title.className = 'sr-only';
    item.append(title);
    if (image) {
      const img = document.createElement('img');
      img.src = asset(image);
      img.alt = '';
      img.loading = 'lazy';
      item.append(img);
    } else if (center) {
      item.className = 'sprite';
      item.style.setProperty('--center', Number(center));
    }
    const href = externalLink(url);
    if (href) {
      const a = document.createElement('a');
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.setAttribute('aria-label', name);
      item.append(a);
    }
    logos.append(item);
  }
}

function bindLandingPage() {
  const {sections,hero,trust,warehouse,media,faq,form,catalogue:settings} = content;
  $('.hero').hidden = !sections.hero;
  $('#trust').hidden = !sections.trust;
  $('#warehouse').hidden = !sections.warehouse || !warehouse.photos.length;
  $('.showcase').hidden = !sections.range || !catalogue.length;
  $('#media').hidden = !sections.media || !media.items.length;
  $('#faq').hidden = !sections.faq || !faq.items.length;
  bindBrand(content.brand);
  if (sections.hero) bindHero(hero);
  $$('.trust-row li span').forEach((el, i) => {
    el.innerHTML = escapeText(trust[i].label) + ' <strong>' + escapeText(trust[i].value) + '</strong>';
  });
  putText('.warehouse-head .eyebrow',warehouse.label);
  putText('#warehouse-title',warehouse.title);
  putText('#range-title',settings.rangeTitle);
  putText('#catalogue-title',settings.title);
  document.body.classList.toggle('still-margin', !settings.animateMargin);
  bindForm(form);
  if (!$('#media').hidden) bindMedia(media.items);
  putText('.faq .eyebrow',faq.label);
  putText('#faq-title',faq.title);
  $('.answers').innerHTML = faq.items.map(({question,answer}) =>
    `<details><summary>${escapeText(question)}</summary><p>${escapeText(answer)}</p></details>`
  ).join('');
  $$('[data-icon]').forEach(el => el.outerHTML = icon(el.dataset.icon));
}
bindLandingPage();
