// ==UserScript==
// @name         TV Pre-Trade Calc — Step 1 SAFE (+ realR_avg + Checklist)
// @namespace    tv-pretrade
// @version      0.5-step1-safe-ravg-checklist
// @description  Manual Entry/TP/SL → rawR, realR, realR_avg(WR), minWR, size and opens a checklist once the scenario is filled out
// @match        https://www.tradingview.com/*
// @match        https://ru.tradingview.com/*
// @match        https://*.tradingview.com/*
// @run-at       document-end
// @inject-into  content
// @grant        none
// ==/UserScript==

(function () {
  'use strict';
  console.log('[pretrade] step1-safe(+ravg+checklist) loaded at', location.href);

  const A = Element.prototype.appendChild; // "clean" reference

  const DEFAULTS = {
    maker: 0.0002,
    taker: 0.0005,
    riskPct: 0.01,
    balance: 1000,
    wrAssumed: 0.70
  };

  const CHECKLIST_DB_KEY = 'checklists_and_protocols';
  const CHECKLIST_GLOBAL_KEY = '__CHECKLISTS_AND_PROTOCOLS__';
  const CHECKLIST_FALLBACK = [
    'Проверить общий фон рынка и экономические события',
    'Убедиться в подтверждении сетапа на старших таймфреймах',
    'Сверить ключевые уровни и зоны ликвидности',
    'Проверить расстояние до стоп-лосса и тейк-профита',
    'Уточнить допустимый риск и размер позиции',
    'Проверить комиссии и ожидаемое соотношение риска/прибыли',
    'Убедиться в наличии плана выхода и альтернативных сценариев',
    'Проверить психологическое состояние и готовность следовать плану',
    'Убедиться в отсутствии новостей, влияющих на инструмент',
    'Поставить напоминания/алерты на ключевые уровни'
  ];

  function tonum(s) {
    if (s == null) return NaN;
    let x = String(s).trim().replace(/[^\d,.\- ]/g, '').replace(/ /g, '');
    if (x.includes(',') && x.includes('.')) x = x.replace(/,/g, '');
    else if (x.includes(',') && !x.includes('.')) x = x.replace(',', '.');
    const n = Number(x);
    return Number.isFinite(n) ? n : NaN;
  }

  const round = (n, p = 8) => Number(Math.round((n + Number.EPSILON) * 10 ** p) / 10 ** p);

  const el = (tag, props = {}, styles = {}) => {
    const node = document.createElement(tag);
    Object.assign(node, props);
    Object.assign(node.style, styles);
    return node;
  };
  const add = (parent, child) => A.call(parent, child);

  function safeJsonParse(raw) {
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch (err) {
      console.warn('[pretrade] checklist parse error', err);
      return null;
    }
  }

  function normalizeChecklist(data) {
    if (!data) return [];
    if (Array.isArray(data)) return data.map(String).filter(Boolean);
    if (typeof data === 'string') {
      return data.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    }
    if (typeof data === 'object') {
      const firstList = Object.values(data).find(v => Array.isArray(v) || typeof v === 'string');
      if (Array.isArray(firstList)) return firstList.map(String).filter(Boolean);
      if (typeof firstList === 'string') {
        return firstList.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
      }
    }
    return [];
  }

  function loadChecklistFromStorage() {
    const raw = localStorage.getItem(CHECKLIST_DB_KEY);
    const parsed = safeJsonParse(raw) || raw;
    return normalizeChecklist(parsed);
  }

  function loadChecklistFromGlobal() {
    if (!(CHECKLIST_GLOBAL_KEY in window)) return [];
    const data = window[CHECKLIST_GLOBAL_KEY];
    return normalizeChecklist(data);
  }

  const checklistItems = (() => {
    const fromStorage = loadChecklistFromStorage();
    if (fromStorage.length) return fromStorage;
    const fromGlobal = loadChecklistFromGlobal();
    if (fromGlobal.length) return fromGlobal;
    return CHECKLIST_FALLBACK;
  })();

  const box = el('div', { id: 'tv-pretrade-overlay' }, {
    position: 'fixed', right: '12px', bottom: '12px', zIndex: 2147483646,
    font: '12px/1.35 system-ui,-apple-system,Segoe UI,Roboto,Ubuntu,Cantarell,Noto Sans,Arial',
    background: 'rgba(20,20,25,.92)', color: '#eaeaea',
    border: '1px solid rgba(255,255,255,.08)', borderRadius: '14px',
    padding: '10px 12px', width: '360px',
    boxShadow: '0 12px 24px rgba(0,0,0,.35)', backdropFilter: 'blur(6px)'
  });

  const drag = el('div', { textContent: '☰ Pre-Trade Calculator — Step 1 (Manual SAFE)' }, {
    cursor: 'move', userSelect: 'none', marginBottom: '6px', opacity: '.85'
  });
  add(box, drag);

  const row = () => el('div', {}, { display: 'flex', gap: '8px', margin: '0 0 4px 0' });
  const field = (labelText, inputEl) => {
    const wrap = el('div', {}, { flex: '1' });
    const label = el('div', { textContent: labelText }, { fontSize: '11px', opacity: '.85', margin: '0 0 2px 0' });
    add(wrap, label);
    add(wrap, inputEl);
    return wrap;
  };
  const inp = (id, step = '0.01', placeholder = '') => {
    return el('input', { id, type: 'number', step, placeholder }, {
      width: '100%', background: '#11131a', color: '#eaeaea', border: '1px solid #2a2d3a',
      borderRadius: '10px', padding: '6px 8px', outline: 'none'
    });
  };
  const sel = (id, opts) => {
    const s = el('select', { id }, {
      width: '100%', background: '#11131a', color: '#eaeaea', border: '1px solid #2a2d3a',
      borderRadius: '10px', padding: '6px 8px', outline: 'none'
    });
    opts.forEach(([val, txt, selected]) => {
      const o = el('option', { value: val, textContent: txt });
      if (selected) o.selected = true;
      add(s, o);
    });
    return s;
  };

  const r1 = row();
  const iEntry = inp('pt-entry', '0.01', '3421.5');
  const iTP = inp('pt-tp', '0.01', '3495');
  const iSL = inp('pt-sl', '0.01', '3392');
  add(r1, field('Entry', iEntry));
  add(r1, field('TP', iTP));
  add(r1, field('SL', iSL));
  add(box, r1);

  const r2 = row();
  const iMaker = inp('pt-maker', '0.000001'); iMaker.value = DEFAULTS.maker;
  const iTaker = inp('pt-taker', '0.000001'); iTaker.value = DEFAULTS.taker;
  add(r2, field('Maker fee', iMaker));
  add(r2, field('Taker fee', iTaker));
  add(box, r2);

  const r3 = row();
  const iRisk = inp('pt-riskpct', '0.0001'); iRisk.value = DEFAULTS.riskPct;
  const iBal = inp('pt-balance', '0.01'); iBal.value = DEFAULTS.balance;
  add(r3, field('Risk %', iRisk));
  add(r3, field('Balance ($)', iBal));
  add(box, r3);

  const r4 = row();
  const iWR = inp('pt-wr', '0.01'); iWR.value = DEFAULTS.wrAssumed;
  const iSide = sel('pt-side', [['LONG', 'LONG', true], ['SHORT', 'SHORT', false]]);
  add(r4, field('WR (assumed)', iWR));
  add(r4, field('Side', iSide));
  add(box, r4);

  const kline = (label) => {
    const wrap = el('div', {}, { display: 'grid', gridTemplateColumns: '1fr auto', gap: '4px 8px', margin: '2px 0' });
    const l = el('div', { textContent: label });
    const v = el('div', { textContent: '—' });
    add(wrap, l);
    add(wrap, v);
    return [wrap, v];
  };

  const kpiWrap = el('div');
  const [k1, vRawR] = kline('rawR');
  const [k2, vRealR] = kline('realR');
  const [k3, vRealRAvg] = kline('realR (avg, WR)');
  const [k4, vMinWR] = kline('minWR (BE)');
  const [k5, vSize] = kline('Size (units)');
  const [k6, vRisk$] = kline('Risk $');
  const [k7, vFee] = kline('Avg fee rate (WR)');
  const [k8, vD2SL] = kline('Dist to SL %');
  [k1, k2, k3, k4, k5, k6, k7, k8].forEach(k => add(kpiWrap, k));
  add(box, kpiWrap);

  const checklistModal = el('div', { id: 'tv-pretrade-checklist-modal' }, {
    position: 'fixed', inset: '0', display: 'none', alignItems: 'center', justifyContent: 'center',
    background: 'rgba(5, 6, 8, 0.78)', zIndex: 2147483647,
    backdropFilter: 'blur(2px)'
  });

  const checklistCard = el('div', {}, {
    maxWidth: '520px', width: '90%', background: '#13141d', color: '#f3f4f9',
    borderRadius: '16px', padding: '20px 24px', boxShadow: '0 18px 40px rgba(0,0,0,.55)',
    border: '1px solid rgba(255,255,255,.08)', font: '14px/1.45 system-ui,-apple-system,Segoe UI,Roboto,Ubuntu,Cantarell,Noto Sans,Arial'
  });

  const checklistHeader = el('div', {}, { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' });
  const checklistTitle = el('div', { textContent: 'Pre-Trade Checklist' }, { fontWeight: '600', fontSize: '16px' });
  const checklistClose = el('button', { type: 'button', textContent: '×' }, {
    background: 'transparent', border: 'none', color: '#f3f4f9', fontSize: '24px', cursor: 'pointer',
    lineHeight: '1', padding: '0 4px'
  });

  const checklistInfo = el('div', { textContent: 'Отметьте каждый пункт перед входом в сделку.' }, {
    fontSize: '12px', opacity: '0.75', marginBottom: '12px'
  });

  const checklistList = el('ol', {}, {
    margin: '0', padding: '0 0 0 20px', maxHeight: '320px', overflowY: 'auto'
  });

  const checklistFooter = el('div', {}, {
    marginTop: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px'
  });

  const checklistReset = el('button', { type: 'button', textContent: 'Сбросить отметки' }, {
    background: '#202333', color: '#f3f4f9', border: '1px solid rgba(255,255,255,.15)',
    borderRadius: '10px', padding: '6px 12px', cursor: 'pointer'
  });

  const checklistStatus = el('div', { textContent: '' }, { fontSize: '12px', opacity: '0.75', flex: '1', textAlign: 'right' });

  add(checklistHeader, checklistTitle);
  add(checklistHeader, checklistClose);
  add(checklistCard, checklistHeader);
  add(checklistCard, checklistInfo);
  add(checklistCard, checklistList);
  add(checklistFooter, checklistReset);
  add(checklistFooter, checklistStatus);
  add(checklistCard, checklistFooter);
  add(checklistModal, checklistCard);

  const mount = () => {
    if (!document.body) { requestAnimationFrame(mount); return; }
    try {
      A.call(document.body, box);
      A.call(document.body, checklistModal);
      console.log('[pretrade] overlay and checklist mounted');
    } catch (e) {
      console.error('[pretrade] mount error:', e);
    }
  };
  mount();

  (() => {
    let sx = 0, sy = 0, sl = 0, st = 0, dragging = false;
    drag.addEventListener('mousedown', (e) => {
      dragging = true; sx = e.clientX; sy = e.clientY;
      const r = box.getBoundingClientRect(); sl = r.left; st = r.top;
      const move = (ev) => {
        if (!dragging) return;
        box.style.right = 'unset'; box.style.bottom = 'unset';
        box.style.left = (sl + ev.clientX - sx) + 'px';
        box.style.top = (st + ev.clientY - sy) + 'px';
      };
      const up = () => {
        dragging = false;
        document.removeEventListener('mousemove', move);
        document.removeEventListener('mouseup', up);
      };
      document.addEventListener('mousemove', move);
      document.addEventListener('mouseup', up);
    });
  })();

  document.addEventListener('keydown', e => {
    if (e.altKey && e.key.toLowerCase() === 'p') {
      box.style.display = (box.style.display === 'none' ? '' : 'none');
    }
  });

  function compute({ side, entry, tp, sl, maker, taker, riskPct, balance, wr }) {
    if (![entry, tp, sl].every(Number.isFinite)) return null;

    const e = entry, t = tp, s = sl;
    const G = (side === 'LONG') ? (t - e) : (e - t);
    const L = (side === 'LONG') ? (e - s) : (s - e);
    if (G <= 0 || L <= 0) return null;

    const fE = maker * e;
    const fTP = maker * t;
    const fSL = taker * s;

    const G_net = G - (fE + fTP);
    const L_net = L + (fE + fSL);
    if (G_net <= 0 || L_net <= 0) return null;

    const rawR = G / L;
    const realR = G_net / L_net;
    const minWR = L_net / (G_net + L_net);

    const riskUsd = balance * riskPct;
    const size = riskUsd / L_net;

    const aggFeePerUnit = fE + wr * fTP + (1 - wr) * fSL;
    const aggFeeRate = aggFeePerUnit / e;

    const d2slPct = (side === 'LONG')
      ? Math.abs((e - s) / e) * 100
      : Math.abs((s - e) / e) * 100;

    return {
      rawR: round(rawR, 4),
      realR: round(realR, 4),
      minWR: round(minWR, 4),
      size: round(size, 6),
      riskUsd: round(riskUsd, 2),
      aggFeeRate: round(aggFeeRate, 6),
      d2slPct: round(d2slPct, 3)
    };
  }

  const UI = { iEntry, iTP, iSL, iMaker, iTaker, iRisk, iBal, iWR, iSide, vRawR, vRealR, vRealRAvg, vMinWR, vSize, vRisk$, vFee, vD2SL };

  let lastScenarioKey = null;
  let checklistState = new Map();

  function getScenarioKey(params) {
    return [params.side, params.entry, params.tp, params.sl, params.maker, params.taker, params.riskPct, params.balance, params.wr]
      .map(v => Number.isFinite(v) ? v.toPrecision(8) : String(v))
      .join('|');
  }

  function persistState(key) {
    const raw = localStorage.getItem('tv_pretrade_checklist_progress');
    let store = {};
    if (raw) {
      try { store = JSON.parse(raw); } catch (e) { store = {}; }
    }
    store[key] = Array.from(checklistState.entries()).reduce((acc, [idx, checked]) => {
      acc[idx] = checked;
      return acc;
    }, {});
    localStorage.setItem('tv_pretrade_checklist_progress', JSON.stringify(store));
  }

  function loadState(key) {
    const raw = localStorage.getItem('tv_pretrade_checklist_progress');
    if (!raw) return new Map();
    try {
      const store = JSON.parse(raw);
      const scenarioState = store && store[key];
      if (!scenarioState) return new Map();
      return new Map(Object.entries(scenarioState).map(([idx, checked]) => [Number(idx), Boolean(checked)]));
    } catch (e) {
      console.warn('[pretrade] failed to parse checklist state', e);
      return new Map();
    }
  }

  function renderChecklist(key) {
    checklistList.innerHTML = '';
    checklistState = loadState(key);
    checklistItems.forEach((item, index) => {
      const li = el('li', {}, { marginBottom: '8px', listStyle: 'decimal', paddingLeft: '4px' });
      const label = el('label', {}, { display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' });
      const checkbox = el('input', { type: 'checkbox', checked: checklistState.get(index) || false }, { width: '16px', height: '16px' });
      const span = el('span', { textContent: item }, { flex: '1' });

      checkbox.addEventListener('change', () => {
        checklistState.set(index, checkbox.checked);
        persistState(key);
        updateChecklistStatus();
      });

      add(label, checkbox);
      add(label, span);
      add(li, label);
      add(checklistList, li);
    });
    updateChecklistStatus();
  }

  function updateChecklistStatus() {
    const total = checklistItems.length;
    const completed = Array.from(checklistState.values()).filter(Boolean).length;
    checklistStatus.textContent = `${completed} / ${total} пунктов выполнено`;
  }

  function resetChecklist(key) {
    checklistState = new Map();
    persistState(key);
    renderChecklist(key);
  }

  function showChecklist(key) {
    renderChecklist(key);
    checklistModal.style.display = 'flex';
  }

  function hideChecklist() {
    checklistModal.style.display = 'none';
  }

  checklistClose.addEventListener('click', hideChecklist);
  checklistModal.addEventListener('click', (event) => {
    if (event.target === checklistModal) hideChecklist();
  });
  checklistReset.addEventListener('click', () => {
    if (!lastScenarioKey) return;
    resetChecklist(lastScenarioKey);
  });

  function update() {
    const side = UI.iSide.value;
    const entry = tonum(UI.iEntry.value);
    const tp = tonum(UI.iTP.value);
    const sl = tonum(UI.iSL.value);
    const maker = tonum(UI.iMaker.value) || DEFAULTS.maker;
    const taker = tonum(UI.iTaker.value) || DEFAULTS.taker;
    const riskPct = tonum(UI.iRisk.value) || DEFAULTS.riskPct;
    const balance = tonum(UI.iBal.value) || DEFAULTS.balance;
    const wr = Math.min(1, Math.max(0, tonum(UI.iWR.value) || DEFAULTS.wrAssumed));

    const params = { side, entry, tp, sl, maker, taker, riskPct, balance, wr };
    const m = compute(params);

    if (!m) {
      UI.vRawR.textContent = UI.vRealR.textContent = UI.vRealRAvg.textContent =
        UI.vMinWR.textContent = UI.vSize.textContent = UI.vRisk$.textContent =
        UI.vFee.textContent = UI.vD2SL.textContent = '—';
      lastScenarioKey = null;
      hideChecklist();
      return;
    }

    const e = entry, t = tp, s = sl;
    const G = (side === 'LONG') ? (t - e) : (e - t);
    const L = (side === 'LONG') ? (e - s) : (s - e);
    const fE = maker * e;
    const fTP = maker * t;
    const fSL = taker * s;
    const f_exit_avg = wr * fTP + (1 - wr) * fSL;
    const F_avg = fE + f_exit_avg;
    const G_eff = G - F_avg;
    const L_eff = L + F_avg;
    const realR_avg = (G_eff > 0 && L_eff > 0) ? (G_eff / L_eff) : NaN;

    UI.vRawR.textContent = String(m.rawR);
    UI.vRealR.textContent = String(m.realR);
    UI.vRealRAvg.textContent = Number.isFinite(realR_avg) ? realR_avg.toFixed(4) : '—';
    UI.vMinWR.textContent = (m.minWR * 100).toFixed(2) + '%';
    UI.vSize.textContent = String(m.size);
    UI.vRisk$.textContent = '$' + String(m.riskUsd);
    UI.vFee.textContent = (m.aggFeeRate * 100).toFixed(4) + '%';
    UI.vD2SL.textContent = String(m.d2slPct) + '%';

    const key = getScenarioKey(params);
    if (key !== lastScenarioKey) {
      lastScenarioKey = key;
      showChecklist(key);
    }
  }

  ['input', 'change'].forEach(evt => {
    [iEntry, iTP, iSL, iMaker, iTaker, iRisk, iBal, iWR, iSide].forEach(el => el.addEventListener(evt, update));
  });
  update();
})();
