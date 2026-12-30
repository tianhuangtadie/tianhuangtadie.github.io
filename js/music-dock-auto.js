/* Hover to expand & leave to collapse Liquid music dock, plus playing-state sync. */
(() => {
  'use strict';
  if (window.__musicDockAutoCollapse) return;
  window.__musicDockAutoCollapse = true;

  const LEAVE_COLLAPSE_DELAY = 80;

  function bind(dock) {
    if (!dock || dock.dataset.autoCollapseBound) return;
    dock.dataset.autoCollapseBound = 'true';

    let collapseTimer = null;
    let hovering = false;
    let pointerDownInside = false;
    let manualCollapsed = false;

    const clearCollapseTimer = () => {
      if (collapseTimer) {
        clearTimeout(collapseTimer);
        collapseTimer = null;
      }
    };

    const expandDock = () => {
      clearCollapseTimer();
      if (!dock.classList.contains('is-collapsed')) return;
      const launcher = dock.querySelector('.music-dock-launcher');
      if (launcher) launcher.click();
      else dock.classList.remove('is-collapsed');
    };

    const collapseDock = () => {
      if (hovering || pointerDownInside) return;
      if (dock.classList.contains('is-collapsed')) return;
      const collapseBtn = dock.querySelector('[data-action="collapse"]');
      if (collapseBtn) collapseBtn.click();
      else {
        dock.classList.remove('is-playlist-open');
        dock.classList.add('is-collapsed');
      }
    };

    const scheduleCollapse = () => {
      clearCollapseTimer();
      if (hovering || pointerDownInside || dock.classList.contains('is-collapsed')) return;
      collapseTimer = setTimeout(collapseDock, LEAVE_COLLAPSE_DELAY);
    };

    dock.addEventListener('pointerenter', (event) => {
      hovering = true;
      clearCollapseTimer();
      if (event.pointerType === 'mouse' && !manualCollapsed && dock.classList.contains('is-collapsed')) {
        expandDock();
      }
    });

    dock.addEventListener('pointerleave', () => {
      hovering = false;
      manualCollapsed = false;
      scheduleCollapse();
    });

    dock.addEventListener('click', (event) => {
      if (event.target.closest('[data-action="collapse"]') && event.isTrusted) {
        manualCollapsed = true;
      }
    });

    dock.addEventListener('pointerdown', () => {
      pointerDownInside = true;
      clearCollapseTimer();
    });

    window.addEventListener('pointerup', () => {
      if (!pointerDownInside) return;
      pointerDownInside = false;
      if (!hovering) scheduleCollapse();
    });

    // Mirror active track album cover into the collapsed launcher button
    const launcher = dock.querySelector('.music-dock-launcher');
    const sourceCover = dock.querySelector('[data-dock-cover]');
    if (launcher && sourceCover) {
      let launcherImg = launcher.querySelector('.music-dock-launcher-cover');
      if (!launcherImg) {
        launcherImg = document.createElement('img');
        launcherImg.className = 'music-dock-launcher-cover';
        launcherImg.alt = '';
        launcherImg.referrerPolicy = 'no-referrer';
        launcherImg.hidden = true;
        launcherImg.addEventListener('error', () => {
          launcherImg.hidden = true;
          launcher.classList.remove('has-cover');
        });
        launcher.appendChild(launcherImg);
      }

      const syncCover = () => {
        const src = sourceCover.getAttribute('src');
        const visible = Boolean(src) && !sourceCover.hidden;
        if (visible) {
          if (launcherImg.getAttribute('src') !== src) {
            launcherImg.src = src;
          }
          launcherImg.hidden = false;
          launcher.classList.add('has-cover');
        } else {
          launcherImg.hidden = true;
          launcher.classList.remove('has-cover');
        }
      };

      const coverObserver = new MutationObserver(syncCover);
      coverObserver.observe(sourceCover, { attributes: true, attributeFilter: ['src', 'hidden'] });
      syncCover();
    }

    // Sync playing class + try autoplay on entry (with first-gesture fallback)
    const audio = dock.querySelector('audio');
    if (audio) {
      const syncPlaying = () => {
        dock.classList.toggle('is-audio-playing', !audio.paused && !audio.ended);
      };
      ['play', 'playing', 'pause', 'ended', 'emptied'].forEach((evt) => {
        audio.addEventListener(evt, syncPlaying);
      });
      syncPlaying();

      let autoplayDone = false;
      let userPaused = false;
      let gestureBound = false;

      // Respect explicit manual pause so we never fight the visitor
      document.addEventListener('click', (event) => {
        const toggleBtn = event.target.closest('[data-action="toggle"], [data-music-action="toggle"], .music-playlist-play');
        if (toggleBtn && !audio.paused) {
          userPaused = true;
          autoplayDone = true;
        }
      }, true);

      const removeGestureListeners = () => {
        if (!gestureBound) return;
        gestureBound = false;
        ['pointerdown', 'keydown', 'touchstart'].forEach((evt) => {
          window.removeEventListener(evt, onFirstGesture, true);
        });
      };

      const tryAutoplay = () => {
        if (autoplayDone || userPaused || !audio.src || !audio.paused) return;
        const result = audio.play();
        if (result && typeof result.then === 'function') {
          result.then(() => {
            autoplayDone = true;
            removeGestureListeners();
          }).catch(() => {
            bindFirstGesture();
          });
        } else {
          autoplayDone = true;
          removeGestureListeners();
        }
      };

      function onFirstGesture(event) {
        if (autoplayDone || userPaused) {
          removeGestureListeners();
          return;
        }
        // If user clicked directly inside the music controls, let native click handle it
        if (event.target && event.target.closest && event.target.closest('#music-dock .music-dock-controls, [data-music-action="toggle"]')) {
          autoplayDone = true;
          removeGestureListeners();
          return;
        }
        tryAutoplay();
      }

      const bindFirstGesture = () => {
        if (gestureBound || autoplayDone || userPaused) return;
        gestureBound = true;
        ['pointerdown', 'keydown', 'touchstart'].forEach((evt) => {
          window.addEventListener(evt, onFirstGesture, { capture: true, passive: true });
        });
      };

      const srcObserver = new MutationObserver(() => {
        if (audio.src) tryAutoplay();
      });
      srcObserver.observe(audio, { attributes: true, attributeFilter: ['src'] });
      if (audio.src) tryAutoplay();
    }
  }

  function init() {
    const dock = document.getElementById('music-dock');
    if (dock) {
      bind(dock);
      return;
    }
    const bodyObserver = new MutationObserver(() => {
      const found = document.getElementById('music-dock');
      if (found) {
        bodyObserver.disconnect();
        bind(found);
      }
    });
    if (document.body) {
      bodyObserver.observe(document.body, { childList: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
