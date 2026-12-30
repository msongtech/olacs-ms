/* Start-up animation: stays until the login screen or the dashboard is ready. Shown once per page load. */
(function () {
  const splash = document.getElementById('splash');
  const logo = document.getElementById('splashLogo');
  const show = url => { if (url) { logo.style.backgroundImage = `url("${url}")`; logo.style.backgroundColor = 'transparent'; logo.textContent = ''; } };
  try { show(localStorage.getItem('schoolLogo')); } catch (e) { /* storage blocked */ }
  let done = false;
  window.hideSplash = function () {
    if (done) return;
    done = true;
    splash.style.display = 'none';
  };
  // Called when start-up has finished; the dashboard may still be drawing.
  window.splashReady = function () {
    let tries = 0;
    const wait = setInterval(() => {
      const url = typeof DB !== 'undefined' && DB.store && DB.store.settings && DB.store.settings.logoDataUrl;
      if (url) { show(url); try { localStorage.setItem('schoolLogo', url); } catch (e) { /* storage full */ } }
      const main = document.getElementById('mainArea');
      const login = document.getElementById('loginScreen');
      if ((login && getComputedStyle(login).display !== 'none') || (main && main.children.length) || ++tries > 100) {
        clearInterval(wait);
        window.hideSplash();
      }
    }, 150);
  };
  setTimeout(window.hideSplash, 60000); // never trap the user behind the animation
})();
