/**
 * SOLACE — Core Application Logic
 * Tier: Deluxe (Shared Wall + Interactions)
 * Features: Local-first persistence, Supabase-ready shared wall, PWA
 */

"use strict";

// ============ CONFIGURATION & STATE ============

// These will be replaced by the user during deployment
const BACKEND_URL = "";
const BACKEND_KEY = "";

const APP_STATE = {
  view: 'journal', // journal, wall, breathing, resources, about
  user: {
    pseudonym: localStorage.getItem('solace_pseudonym') || 'Anonymous Traveler',
    joinedAt: localStorage.getItem('solace_joined') || new Date().toISOString()
  },
  journal: JSON.parse(localStorage.getItem('solace_journal') || '[]'),
  likes: JSON.parse(localStorage.getItem('solace_likes') || '[]'),
  isBreathing: false,
  mood: null,
  activeTags: []
};

const CRISIS_RESOURCES = [
  { name: "US: Suicide & Crisis Lifeline", number: "988", text: "Text HOME to 741741" },
  { name: "UK: Samaritans", number: "116 123", text: "Text SHOUT to 85258" },
  { name: "Canada: Suicide Prevention", number: "1-833-456-4566", text: "Text HOME to 686868" },
  { name: "Australia: Lifeline", number: "13 11 14", text: "Text 0477 13 11 14" },
  { name: "Philippines: National Mental Health", number: "1553", text: "0917-899-8727" }
];

const MOODS = [
  { id: 'heavy', emoji: '🌑', color: 'var(--ink)' },
  { id: 'cloudy', emoji: '☁️', color: 'var(--slate)' },
  { id: 'soft', emoji: '🌸', color: 'var(--rose)' },
  { id: 'quiet', emoji: '✨', color: 'var(--lavender)' },
  { id: 'grounded', emoji: '🌿', color: 'var(--moss)' }
];

const TAGS = ["Exhaustion", "Loneliness", "Loss", "Hope", "Small Win", "Vent"];

// ============ INITIALIZATION ============

document.addEventListener('DOMContentLoaded', () => {
  setupNavigation();
  setupVenting();
  setupBreathing();
  setupSettings();
  renderJournal();
  renderResources();

  if (!localStorage.getItem('solace_joined')) {
    localStorage.setItem('solace_joined', new Date().toISOString());
  }

  // Check for PWA install
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    console.log('Solace is ready to be a companion on your home screen.');
  });
});

// ============ NAVIGATION ============

function setupNavigation() {
  const navBtns = document.querySelectorAll('.nav-btn[data-view]');
  navBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const view = btn.getAttribute('data-view');
      switchView(view);
    });
  });

  // Help button (floating/global)
  const helpBtn = document.getElementById('help-btn');
  if (helpBtn) helpBtn.onclick = () => switchView('resources');

  const aboutBtn = document.getElementById('about-btn');
  if (aboutBtn) aboutBtn.onclick = () => switchView('about');
}

function switchView(viewName) {
  APP_STATE.view = viewName;

  // Update nav UI
  document.querySelectorAll('.nav-btn[data-view]').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-view') === viewName);
  });

  // Show/Hide sections
  document.querySelectorAll('section[data-view]').forEach(sec => {
    sec.classList.toggle('hide', sec.getAttribute('data-view') !== viewName);
  });

  // Trigger specific view logic
  if (viewName === 'wall') fetchWallPosts();
  if (viewName === 'breathing') resetBreathing();

  window.scrollTo(0, 0);
}

// ============ VENTING / JOURNAL ============

function setupVenting() {
  const ventInput = document.getElementById('ventInput');
  const sendBtn = document.getElementById('sendVent');
  const moodChips = document.querySelectorAll('.mood-chip');
  const tagContainer = document.getElementById('tag-pill-container');

  // Tags
  TAGS.forEach(tag => {
    const pill = document.createElement('div');
    pill.className = 'tag-pill';
    pill.textContent = tag;
    pill.onclick = () => {
      pill.classList.toggle('selected');
      if (APP_STATE.activeTags.includes(tag)) {
        APP_STATE.activeTags = APP_STATE.activeTags.filter(t => t !== tag);
      } else {
        APP_STATE.activeTags.push(tag);
      }
    };
    tagContainer.appendChild(pill);
  });

  // Mood selection
  moodChips.forEach(chip => {
    chip.addEventListener('click', () => {
      moodChips.forEach(c => c.classList.remove('selected'));
      chip.classList.add('selected');
      APP_STATE.mood = chip.getAttribute('data-mood');
    });
  });

  ventInput.addEventListener('input', () => {
    sendBtn.disabled = ventInput.value.trim().length < 3;
  });

  sendBtn.addEventListener('click', () => {
    const text = ventInput.value.trim();
    if (text.length < 3) return;

    const entry = {
      id: Date.now().toString(),
      text: text,
      mood: APP_STATE.mood || 'quiet',
      tags: [...APP_STATE.activeTags],
      author: APP_STATE.user.pseudonym,
      timestamp: new Date().toISOString()
    };

    // Save locally
    APP_STATE.journal.unshift(entry);
    localStorage.setItem('solace_journal', JSON.stringify(APP_STATE.journal));

    // Cleanup UI
    ventInput.value = '';
    sendBtn.disabled = true;
    APP_STATE.activeTags = [];
    document.querySelectorAll('.tag-pill').forEach(p => p.classList.remove('selected'));

    showToast("Your words are held here safely.");
    renderJournal();

    // Auto-scroll to top of list
    document.getElementById('journal-list').scrollIntoView({ behavior: 'smooth' });
  });
}

function renderJournal() {
  const list = document.getElementById('journal-list');
  const empty = document.getElementById('journal-empty');

  if (APP_STATE.journal.length === 0) {
    empty.classList.remove('hide');
    list.innerHTML = '';
    return;
  }

  empty.classList.add('hide');
  list.innerHTML = APP_STATE.journal.map(entry => {
    const moodObj = MOODS.find(m => m.id === entry.mood) || MOODS[3];
    return `
      <div class="vent-entry">
        <div class="vent-meta">
          <span class="vent-pseudonym">
            <span class="vent-mood" style="background-color: ${moodObj.color}"></span>
            ${entry.author}
          </span>
          <span>${formatTime(entry.timestamp)}</span>
        </div>
        <div class="vent-text">${escapeHtml(entry.text)}</div>
        <div class="small">${entry.tags.join(' • ')}</div>
      </div>
    `;
  }).join('');
}

// ============ BREATHING ============

function setupBreathing() {
  const display = document.getElementById('breath-display');
  const ring = document.getElementById('breath-ring');
  const label = document.getElementById('breath-label');
  const count = document.getElementById('breath-countdown');
  let timer = null;

  function cycle() {
    if (!APP_STATE.isBreathing) return;

    // Inhale
    setBreath('inhale', 'Inhale...', 4);
    setTimeout(() => {
      if (!APP_STATE.isBreathing) return;
      // Hold
      setBreath('hold', 'Hold...', 4);
      setTimeout(() => {
        if (!APP_STATE.isBreathing) return;
        // Exhale
        setBreath('exhale', 'Exhale...', 4);
        setTimeout(cycle, 4000);
      }, 4000);
    }, 4000);
  }

  function setBreath(state, txt, seconds) {
    display.className = `breath-display ${state}`;
    ring.className = `breath-ring ${state}`;
    label.textContent = txt;

    let s = seconds;
    count.textContent = s;
    clearInterval(timer);
    timer = setInterval(() => {
      s--;
      if (s >= 0) count.textContent = s;
      if (s === 0) clearInterval(timer);
    }, 1000);
  }

  // The CSS animation is 8s, we'll just let it run and sync label
  APP_STATE.isBreathing = true;
  cycle();
}

function resetBreathing() {
  APP_STATE.isBreathing = true;
}

// ============ RESOURCES ============

function renderResources() {
  const grid = document.getElementById('resources-grid');
  grid.innerHTML = CRISIS_RESOURCES.map(r => `
    <div class="resource-card">
      <div class="name">${r.name}</div>
      <div class="number">${r.number}</div>
      <div class="small">${r.text}</div>
    </div>
  `).join('');
}

// ============ SETTINGS & UTILS ============

function setupSettings() {
  const pseudoInput = document.getElementById('pseudonym-input');
  if (pseudoInput) {
    pseudoInput.value = APP_STATE.user.pseudonym;
    pseudoInput.onchange = () => {
      APP_STATE.user.pseudonym = pseudoInput.value || 'Anonymous Traveler';
      localStorage.setItem('solace_pseudonym', APP_STATE.user.pseudonym);
      showToast("Identity updated.");
    };
  }

  window.exportSolaceData = () => {
    const data = JSON.stringify(APP_STATE.journal, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `solace_journal_${new Date().toISOString().slice(0,10)}.json`;
    a.click();
  };

  window.deleteSolaceData = () => {
    if (confirm("This will erase your private journal forever. Are you sure?")) {
      localStorage.clear();
      location.reload();
    }
  };
}

function formatTime(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' at ' +
         d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 3000);
}

// ============ SHARED WALL (PROTOTYPE) ============

/**
 * Note to Psyche: This uses a mock fetch for now.
 * Once you create a Supabase project, I can give you the 2-minute
 * code to make this live for everyone globally.
 */
function fetchWallPosts() {
  const container = document.getElementById('wall-content');
  container.innerHTML = `<div class="center small">Listening for shared light...</div>`;

  // Mock data for demo
  setTimeout(() => {
    const mockPosts = [
      { id: '1', author: 'MidnightMoon', text: "Just realized I made it through a whole week. It gets easier, slowly.", time: new Date(Date.now() - 3600000).toISOString(), likes: 12, comments: 2 },
      { id: '2', author: 'QuietStarlight', text: "If you're reading this, please take a deep breath. You're doing okay.", time: new Date(Date.now() - 7200000).toISOString(), likes: 45, comments: 5 }
    ];

    container.innerHTML = mockPosts.map(p => `
      <div class="post-card">
        <div class="post-header">
          <span class="post-author">@${p.author}</span>
          <span class="post-time">${formatTime(p.time)}</span>
        </div>
        <div class="post-body">${p.text}</div>
        <div class="post-actions">
          <button class="action-btn" onclick="this.classList.toggle('liked'); this.classList.add('pop')">❤️ ${p.likes}</button>
          <button class="action-btn">💬 ${p.comments} Comments</button>
        </div>
      </div>
    `).join('');
  }, 800);
}