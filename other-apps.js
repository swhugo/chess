/* "Other apps": a small button that opens a list with links to all the other apps.
   The very same file is copied into every app, so each app can open every other app.
   To add a new app, add it to APPS below and copy this file into all the apps again. */
(function () {
    var APPS = [
        { id: 'mathe', online: '', name: 'Math trainer', folder: 'mathe', icon: '🧮', port: 3000, text: 'Maths, flags, planes and more' },
        { id: 'chess', online: '', name: 'Chess', folder: 'chess', icon: '♟️', port: 3001, text: 'Play with friends, bots and puzzles' },
        { id: 'flightsim', online: '', name: 'Flight simulator', folder: 'flightsim', icon: '✈️', port: 3002, text: 'Fly a 3D plane' },
        { id: 'norden', online: '', name: 'Norden', folder: 'norden', icon: '🦌', port: 3003, text: 'Learn Swedish, Norwegian, Danish and Finnish' },
        { id: 'geo', online: '', name: 'Geo Guess', folder: 'geo', icon: '🌍', port: 3004, text: 'Guess where in the world a picture was taken' }
    ];

    // The links point to the other apps on this computer or in your Wi-Fi (same address, other port).
    // A page opened straight from the folder (file://) counts as "on this computer".
    // Online (for example on Cloudflare) the apps live at other addresses: put them into "online" above.
    var script = document.currentScript;
    var fileMode = location.protocol === 'file:';
    var host = fileMode ? 'localhost' : location.hostname;
    var proto = fileMode ? 'http:' : location.protocol;
    var local = fileMode || host === 'localhost' || /^127\./.test(host) || /^192\.168\./.test(host) || /^10\./.test(host) ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host) || /\.local$/.test(host) || /^[^.]+$/.test(host);

    var me = script && script.dataset.app;
    var here = String(location.port || (proto === 'https:' ? 443 : 80));
    var pos = (script && script.dataset.pos) || 'bottom-left';

    var css = document.createElement('style');
    css.textContent =
        '.oa-btn{position:fixed;z-index:2147483000;' + (pos.indexOf('top') === 0 ? 'top' : 'bottom') + ':12px;' + (pos.indexOf('right') > -1 ? 'right' : 'left') + ':12px;' +
        'display:flex;align-items:center;gap:14px;padding:24px 40px;border:4px solid rgba(0,0,0,.22);border-bottom-width:8px;border-radius:28px;' +
        'background:#fff;color:#1f2a37;font:800 32px system-ui,"Segoe UI",sans-serif;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.28)}' +
        '.oa-btn:hover{background:#f1f6fd}.oa-btn .oa-ic{font-size:46px;line-height:1}' +
        '@media(max-width:600px){.oa-btn{padding:16px 24px;font-size:24px}.oa-btn .oa-ic{font-size:34px}}' +
        '.oa-back{position:fixed;inset:0;z-index:2147483001;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:16px}' +
        '.oa-back[hidden]{display:none}' +
        '.oa-panel{width:min(420px,100%);max-height:90vh;overflow:auto;background:#fff;color:#1f2a37;border-radius:20px;padding:18px;font-family:system-ui,"Segoe UI",sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.35)}' +
        '.oa-panel h2{margin:0 0 4px;font-size:20px}.oa-panel p{margin:0 0 12px;color:#6b7a8c;font-size:14px}' +
        '.oa-item{display:flex;align-items:center;gap:12px;padding:10px 12px;margin-bottom:8px;border:2px solid #dbe3ed;border-bottom-width:4px;border-radius:14px;color:inherit;text-decoration:none}' +
        'a.oa-item:hover{background:#eaf1fd;border-color:#2f6fdb}' +
        '.oa-item.here{background:#e6f6eb;border-color:#3aa65a}' +
        '.oa-item .oa-i{font-size:30px;width:38px;text-align:center}.oa-item b{display:block}.oa-item small{color:#6b7a8c}' +
        '.oa-item .oa-tag{margin-left:auto;font-size:12px;font-weight:700;color:#2a7d42}' +
        '.oa-item .oa-st{display:block;font-size:12px;font-weight:700;margin-top:2px}.oa-st.on{color:#2a7d42}.oa-st.off{color:#b3363a}.oa-st.wait{color:#6b7a8c}' +
        '.oa-item.off{background:#fdf1f1;border-color:#f0c2c4}' +
        '.oa-close{display:block;width:100%;margin-top:4px;padding:10px;border:2px solid #dbe3ed;border-bottom-width:4px;border-radius:14px;background:#fff;font:700 14px system-ui,sans-serif;cursor:pointer}' +
        '@media print{.oa-btn,.oa-back{display:none}}';
    document.head.appendChild(css);

    function el(tag, cls, text) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text) e.textContent = text;
        return e;
    }

    var btn = el('button', 'oa-btn');
    btn.innerHTML = '<span class="oa-ic">🧩</span> Other apps';
    btn.type = 'button';
    btn.setAttribute('aria-haspopup', 'dialog');

    var back = el('div', 'oa-back');
    back.hidden = true;
    var panel = el('div', 'oa-panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Other apps');
    panel.appendChild(el('h2', '', 'Other apps'));
    panel.appendChild(el('p', '', 'Open one of the other apps.'));
    var items = [];
    APPS.forEach(function (app) {
        var isHere = me ? app.id === me : (local && String(app.port) === here);
        var item = el(isHere ? 'div' : 'a', 'oa-item' + (isHere ? ' here' : ''));
        var url = local ? proto + '//' + host + ':' + app.port + '/' : app.online;
        if (!isHere && url) item.href = url;
        item.appendChild(el('span', 'oa-i', app.icon));
        var txt = el('span');
        txt.appendChild(el('b', '', app.name));
        txt.appendChild(el('small', '', app.text));
        item.appendChild(txt);
        if (isHere) item.appendChild(el('span', 'oa-tag', 'You are here'));
        else if (!url) { item.classList.add('off'); txt.appendChild(el('span', 'oa-st off', 'Not online yet. It works when the apps run on your computer.')); }
        else { var st = el('span', 'oa-st wait', local ? 'Checking …' : ''); txt.appendChild(st); if (local) items.push({ app: app, item: item, st: st }); }
        panel.appendChild(item);
    });
    var close = el('button', 'oa-close', 'Close');
    close.type = 'button';
    panel.appendChild(close);
    back.appendChild(panel);

    // Every app has its own server: a link only works while the server of the other app is running.
    function isRunning(port) {
        var ctl = window.AbortController ? new AbortController() : null;
        var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 1500);
        return fetch(proto + '//' + host + ':' + port + '/', { mode: 'no-cors', cache: 'no-store', signal: ctl ? ctl.signal : undefined })
            .then(function () { clearTimeout(timer); return true; }, function () { clearTimeout(timer); return false; });
    }
    function checkAll() {
        items.forEach(function (x) {
            x.st.className = 'oa-st wait'; x.st.textContent = 'Checking …'; x.item.classList.remove('off');
            isRunning(x.app.port).then(function (up) {
                x.st.className = 'oa-st ' + (up ? 'on' : 'off');
                x.st.textContent = up ? '● Running' : '● Not running. Start it: double-click start-all-apps.bat, or run npm start in the folder “' + x.app.folder + '”.';
                x.item.classList.toggle('off', !up);
            });
        });
    }
    function open() { checkAll(); back.hidden = false; btn.setAttribute('aria-expanded', 'true'); btn.blur(); }
    function shut() { back.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
    btn.addEventListener('click', open);
    close.addEventListener('click', shut);
    back.addEventListener('click', function (e) { if (e.target === back) shut(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !back.hidden) shut(); });

    function mount() { document.body.appendChild(btn); document.body.appendChild(back); }
    if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
})();
