// Real weather for the fishing points (sky clear|cloud|rain|snow, wind m/s, wave m, water °C), refreshed every hour on the server
// by the weather-sync edge function. The game reads window.MULBIT_WEATHER[pointId].
(function () {
  var cfg = window.MULBIT_CONFIG;
  if (!cfg) return;
  function load() {
    fetch(cfg.supabaseUrl + '/rest/v1/point_weather?select=point_id,wind,wave,sst,sky,observed_at', {
      headers: { apikey: cfg.supabaseKey }
    }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
      var map = {};
      (rows || []).forEach(function (w) { map[w.point_id] = w; });
      window.MULBIT_WEATHER = map;
      window.dispatchEvent(new Event('mulbit:weather'));
    }).catch(function () {});
  }
  load();
  setInterval(load, 10 * 60 * 1000);
})();
