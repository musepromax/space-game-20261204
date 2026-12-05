// HUD, discovery log, toasts and the title / end overlays (DOM, over the canvas).

import { fmtTime } from './rng.js';

const $ = (id) => document.getElementById(id);

export function createUi() {
  const logList = $('log-list');
  let toastTimer = null;

  return {
    update(game) {
      const ship = game.ship;
      $('fuel-text').textContent = String(Math.round(ship.fuel));
      const fill = $('fuel-fill');
      fill.style.width = `${ship.fuel}%`;
      fill.classList.toggle('low', ship.fuel < 25);
      $('hull-text').textContent = String(Math.max(0, Math.round(ship.hull)));
      $('credits-text').textContent = String(game.credits);
      $('ore-text').textContent = String(game.ore);
      $('relics-text').textContent = `${game.relics} / 5`;
      $('survey-text').textContent = `${game.surveyed} / ${game.totalSurvey}`;
      const timer = $('timer');
      timer.textContent = fmtTime(game.timeLeft);
      timer.classList.toggle('warn', game.timeLeft < 60);
    },

    log(text, kind = 'info', elapsedSec = 0) {
      const li = document.createElement('li');
      li.className = kind;
      const stamp = document.createElement('span');
      stamp.className = 't';
      stamp.textContent = fmtTime(elapsedSec);
      li.appendChild(stamp);
      li.appendChild(document.createTextNode(text));
      logList.prepend(li);
      while (logList.children.length > 14) logList.removeChild(logList.lastChild);
    },

    clearLog() { logList.innerHTML = ''; },

    toast(text, ms = 2600) {
      const el = $('toast');
      el.textContent = text;
      el.style.display = 'block';
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { el.style.display = 'none'; }, ms);
    },

    dockPrompt(text) {
      const el = $('dock-prompt');
      if (text) { el.textContent = text; el.style.display = 'block'; }
      else el.style.display = 'none';
    },

    showTitle() {
      $('overlay').classList.remove('hidden');
      document.querySelector('#card h1').textContent = 'STELLAR DRIFT';
      document.querySelector('#card h2').textContent = 'Survey of the Aureline System';
      $('overlay-body').innerHTML = 'You are the survey pilot of the <b>SS Wayfarer</b>, alone in the Aureline system with one six-minute window. Chart seven worlds, dock at stations and planets, and bring home the five lost relics of the First Expedition — before your fuel or your time runs out.';
      $('end-stats').innerHTML = '';
      const btn = $('start-btn');
      btn.textContent = 'Launch Expedition';
      btn.style.display = '';
    },

    showEnd(win, statsHtml) {
      $('overlay').classList.remove('hidden');
      const title = document.querySelector('#card h1');
      const sub = document.querySelector('#card h2');
      if (win) {
        title.textContent = 'EXPEDITION COMPLETE';
        sub.textContent = 'All relics recovered · the Aureline system is charted';
      } else {
        title.textContent = 'EXPEDITION LOST';
        sub.textContent = 'The window has closed on the Aureline system';
      }
      $('overlay-body').textContent = win
        ? 'The Wayfarer comes home heavy with relics and charts. The First Expedition is found at last — and the Aureline system finally has a map.'
        : 'The Wayfarer drifts silent among the charts it never finished. The relics are still out there, waiting for the next window.';
      $('end-stats').innerHTML = statsHtml;
      const btn = $('start-btn');
      btn.textContent = 'Fly Again  (R)';
      btn.style.display = '';
    },

    hideOverlay() { $('overlay').classList.add('hidden'); },
    overlayVisible() { return !$('overlay').classList.contains('hidden'); },

    setStatus(text) { $('status').textContent = text; },
  };
}
